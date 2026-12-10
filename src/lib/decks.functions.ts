import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  askConnectedAgent,
  deleteChat,
  finishUpload,
  openChat,
} from '@/lib/capabilities.server';
import { designImageUrls } from '@/lib/design-image';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { deleteDesignSchemeRow } from '@/lib/design-schemes.server';
import { designChatId, designPageId } from '@/lib/design-studio';
import { creditCosts } from '@/lib/pricing-plans';
import { PublicError } from '@/lib/public-error';
import {
  deckCost,
  deckStart,
  draftInput,
  generatedRow,
  layoutSchema,
  lookForTheme,
  newSlideId,
  outlineSchema,
  slideSchema,
  themeId,
  type DeckDraft,
  type DraftInput,
} from './deck';
import { readDeck } from './deck-document';
import {
  appendDeckVersion,
  deckSource,
  newDeck,
  outdated,
  renameDeckTitle,
  requireDeck,
  resolveDeckLook,
  sourceDesigns,
  updateOutline,
} from './decks.server';

const agent = 'conversational_agent@14';
const chatSchema = z.string().refine((chat) => Boolean(designPageId(chat)));
const project = z.object({ chat: chatSchema });
const draftChange = project.extend({
  revision: z.number().int().nonnegative(),
  draft: draftInput,
});
const draftGuard = (draft: DeckDraft | null) => {
  if (!draft) throw new PublicError('This project has no saved outline.');
  return draft;
};
const getJSON = (reply: string) => {
  try {
    const body = reply.trim().replace(/^\[chat_title:[^\n]*\]\s*/i, '');
    return JSON.parse(
      /```(?:json)?\s*([\s\S]+?)```/i.exec(body)?.[1] ?? body
    ) as unknown;
  } catch {
    return null;
  }
};
const agentAvailable = (
  answer: Awaited<ReturnType<typeof askConnectedAgent>>
) => {
  if (answer.connect || answer.approval)
    throw new PublicError(
      'This request needs an external account. Try using only the material in the presentation.'
    );
  return answer.reply;
};
async function draftWithLook(
  user: string,
  previous: DeckDraft,
  next: DraftInput
) {
  return {
    ...previous,
    ...next,
    look:
      previous.lookChoice === next.lookChoice
        ? previous.look
        : await resolveDeckLook(user, next.lookChoice),
  };
}

export const listDeckSources = createServerFn({ method: 'GET' }).handler(
  async () => sourceDesigns((await requireUser()).id)
);
export const deckSourcesQuery = (user: string) =>
  queryOptions({
    queryKey: ['deck-sources', user],
    queryFn: () => listDeckSources(),
  });

export const getDeckWorkspace = createServerFn({ method: 'GET' })
  .validator(project)
  .handler(async ({ data }) => {
    const { project: row, versions } = await requireDeck(
      (await requireUser()).id,
      data.chat
    );
    const outline = row.outline;
    return {
      title: row.title,
      outline: outline && {
        title: outline.title,
        slides: outline.slides,
        text: outline.text,
        images: outline.images,
        lookChoice: outline.lookChoice,
        lookName: outline.look.name,
        brief: outline.brief,
        conversation: outline.conversation,
        imageCount: outline.projectImages.length,
      },
      revision: row.outlineRevision,
      versions: versions.map(({ id, scheme, manualSummary }) => ({
        id,
        scheme,
        summary: manualSummary,
      })),
      latest: versions.at(-1)?.manualHtml ?? null,
    };
  });
export const deckWorkspaceQuery = (user: string, chat: string) =>
  queryOptions({
    queryKey: ['deck-workspace', user, chat],
    queryFn: () => getDeckWorkspace({ data: { chat } }),
  });

export const startDeckOutline = createServerFn({ method: 'POST' })
  .validator(deckStart)
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    let filename = '';
    if (data.source === 'File') {
      if (!data.file)
        throw new PublicError('Choose a PDF, Word or PowerPoint file.');
      const file = await finishUpload(data.file, { userId: user });
      if (
        file.size > 10 * 1024 * 1024 ||
        !/\.(pdf|docx?|pptx?)$/i.test(file.name)
      )
        throw new PublicError(
          'Choose a PDF, Word or PowerPoint file up to 10 MB.'
        );
      filename = file.name;
    } else if (data.source !== 'A design' && !data.brief) {
      throw new PublicError('Describe what you want to present.');
    }
    const source =
      data.source === 'A design' && data.sourceDesign
        ? await deckSource(user, data.sourceDesign)
        : null;
    if (data.source === 'A design' && !source)
      throw new PublicError('Choose a finished design.');
    const look = await resolveDeckLook(user, data.look, source);
    const lookSource =
      !source && data.look.startsWith('design:')
        ? await deckSource(user, data.look.slice(7))
        : null;
    const chat = designChatId(crypto.randomUUID())!;
    await newDeck(user, chat, {
      title: 'Untitled presentation',
      brief: data.brief || filename || 'Turn my design into a presentation.',
      context: source?.text ?? '',
      projectImages: source?.images ?? lookSource?.images ?? [],
      count: data.count,
      slides: [],
      text: 'Medium',
      images: source?.images.length ? 'Project images' : 'None',
      lookChoice: data.look,
      look,
      conversation: [],
      ...(data.source === 'File' && data.file ? { file: data.file } : {}),
    });
    return { id: designPageId(chat)! };
  });

export const blankDeck = createServerFn({ method: 'POST' })
  .validator(z.object({ look: z.string().max(120) }))
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const chat = designChatId(crypto.randomUUID())!;
    const title = 'Untitled presentation';
    const look = await resolveDeckLook(user, data.look);
    await newDeck(user, chat, {
      title,
      slides: [],
      text: 'Medium',
      images: 'None',
      lookChoice: data.look,
      look,
      brief: '',
      count: 'Auto',
      context: '',
      projectImages: [],
      conversation: [],
    });
    await appendDeckVersion(
      user,
      chat,
      null,
      title,
      look,
      [{ id: newSlideId(), title, points: [], layout: 'title', notes: '' }],
      'deck-start',
      'Blank presentation'
    );
    return { id: designPageId(chat)! };
  });

export const saveDeckOutline = createServerFn({ method: 'POST' })
  .validator(draftChange)
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { project: row, versions } = await requireDeck(user, data.chat);
    if (versions.length || row.outlineRevision !== data.revision)
      throw outdated();
    const next = await draftWithLook(user, draftGuard(row.outline), data.draft);
    return {
      revision: await updateOutline(user, data.chat, data.revision, next),
      lookName: next.look.name,
    };
  });

export const writeDeckOutline = createServerFn({ method: 'POST' })
  .validator(
    draftChange.extend({
      request: z.string().trim().max(2200),
    })
  )
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const { project: row, versions } = await requireDeck(userId, data.chat);
    if (versions.length || row.outlineRevision !== data.revision)
      throw outdated();
    const draft = await draftWithLook(
      userId,
      draftGuard(row.outline),
      data.draft
    );
    const initial = !draft.slides.length || !data.request;
    const count = initial
      ? draft.count === 'Auto'
        ? '5 to 12 slides'
        : `exactly ${draft.count} slides`
      : '3 to 20 slides, honoring the requested count';
    const session = `deck_outline_${designPageId(data.chat)}`;
    const reply = agentAvailable(
      await askConnectedAgent(
        agent,
        [
          'Write only a slide outline in this JSON shape: {"title":"deck title","slides":[{"title":"slide title","points":["point"],"layout":"title"}]}. Do not generate slides, images or files, use other tools, or ask a question. Read the attached document as source material when available.',
          `Use ${count}. Title <= 80 characters, slide title <= 120, 1–3 points each <= 160 characters. Layout must be title, list, cards, numbers, image, timeline, quote or closing. Preserve the language of the brief. Do not invent facts, numbers or quotes.`,
          JSON.stringify({
            brief: draft.brief,
            sourceText: draft.context,
            density: draft.text,
            currentOutline: initial ? undefined : draft.slides,
            change: data.request,
          }),
        ].join('\n\n'),
        { userId, session, ...(draft.file ? { files: [draft.file] } : {}) }
      )
    );
    const result = outlineSchema.safeParse(getJSON(reply));
    if (
      !result.success ||
      (initial &&
        (draft.count === 'Auto'
          ? result.data.slides.length < 5 || result.data.slides.length > 12
          : result.data.slides.length !== Number(draft.count)))
    )
      throw new PublicError(
        'The outline didn’t come back in the requested format. Try writing it again.'
      );
    const conversation = [
      ...draft.conversation,
      {
        request:
          data.request ||
          (draft.conversation.length
            ? 'Redo outline'
            : draft.brief.slice(0, 2200)),
        response: `Outline updated to ${result.data.slides.length} slides. You can edit every row before generating.`,
      },
    ].slice(-30);
    const revision = await updateOutline(userId, data.chat, data.revision, {
      ...draft,
      ...result.data,
      conversation,
    });
    await trackServer(userId, 'deck_outline_written', {
      slide_count: result.data.slides.length,
    });
    return {
      ...result.data,
      conversation,
      revision,
      lookName: draft.look.name,
    };
  });

export const generateDeck = createServerFn({ method: 'POST' })
  .validator(
    draftChange.extend({
      quoted: z.number().int().positive(),
    })
  )
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const { project: row, versions } = await requireDeck(userId, data.chat);
    if (versions.length || row.outlineRevision !== data.revision)
      throw outdated();
    const draft = await draftWithLook(
      userId,
      draftGuard(row.outline),
      data.draft
    );
    if (
      !outlineSchema.safeParse(draft).success ||
      draft.slides.some(({ title }) => !title.trim())
    )
      throw new PublicError(
        'Add titles for all slides. A generated deck needs 3 to 20 slides.'
      );
    const cost = deckCost(draft.slides.length, draft.images);
    if (data.quoted !== cost)
      throw new PublicError(
        'The credit total changed. Review it and try again.'
      );
    const release = await reserveDesignCredits(userId, cost);
    const session = `deck_generate_${crypto.randomUUID().replaceAll('-', '')}`;
    const agentChat = `conversational_agent:${session}`;
    let saved = false;
    try {
      const reply = agentAvailable(
        await askConnectedAgent(
          agent,
          [
            'Write content only for an Unfold 1920×1080 static slideshow. Return JSON only, exactly {"slides":[{"title":"…","points":["…"],"layout":"title","notes":"…","image":"optional approved URL","alt":"optional image description"}]}.',
            'Match the exact count, order and layout of the approved outline. Preserve all factual claims as supplied. Keep one idea and about 40 visible words per slide; titles max 120 characters, each point max 160 characters, 0–4 points. Put additional detail in private speaker notes. Do not create a PowerPoint or call connected accounts.',
            draft.images === 'AI images'
              ? 'Use the built-in image tool to make at least one and at most three unique raster images for slides with layout "image" if possible (otherwise choose slides where they fit). Request landscape visuals with no lettering. Reference the exact tool output URLs in image fields. Do not use any other tools.'
              : draft.images === 'Project images'
                ? 'Do not generate images or use tools. You may use a supplied project image URL on a suitable slide, with alt text. Never invent a URL.'
                : 'No images or tools. Treat image layouts as type-only.',
            JSON.stringify({
              title: draft.title,
              outline: draft.slides,
              look: draft.look,
              textAmount: draft.text,
              ...(draft.images === 'Project images'
                ? { projectImages: draft.projectImages }
                : {}),
            }),
          ].join('\n\n'),
          { userId, session: agentChat }
        )
      );
      const result = z
        .object({ slides: z.array(generatedRow).length(draft.slides.length) })
        .safeParse(getJSON(reply));
      if (
        !result.success ||
        result.data.slides.some(({ title }) => !title.trim())
      )
        throw new PublicError(
          'The slides didn’t come back in the requested format. No credits were spent.'
        );
      const toolImages =
        draft.images === 'AI images'
          ? designImageUrls(
              (await openChat(agentChat, { userId })).messages.flatMap(
                ({ files }) => files ?? []
              )
            ).slice(0, 3)
          : draft.images === 'Project images'
            ? draft.projectImages
            : [];
      const approved = new Set(toolImages);
      const used = new Set<string>();
      const slides = result.data.slides.map((slide, index) => {
        const image =
          slide.image && approved.has(slide.image) && !used.has(slide.image)
            ? slide.image
            : undefined;
        if (image) used.add(image);
        return {
          ...slide,
          id: newSlideId(),
          layout: draft.slides[index]!.layout,
          image,
        };
      });
      if (draft.images !== 'None') {
        if (draft.images === 'AI images' && !toolImages.length)
          throw new PublicError(
            'No usable images came back. Try again or choose None. No credits were spent.'
          );
        const openSlots = slides.filter(
          ({ image, layout }) => !image && layout === 'image'
        );
        if (
          draft.images === 'AI images' &&
          !used.size &&
          !openSlots.length &&
          slides[0]
        )
          openSlots.push(slides[0]);
        for (const slide of openSlots) {
          const url = toolImages.find((candidate) => !used.has(candidate));
          if (!url) break;
          slide.image = url;
          used.add(url);
        }
      }
      const current = await requireDeck(userId, data.chat);
      if (
        current.project.outlineRevision !== data.revision ||
        current.versions.length
      )
        throw outdated();
      await appendDeckVersion(
        userId,
        data.chat,
        null,
        draft.title,
        draft.look,
        slides,
        'deck-generated',
        'Generated from outline'
      );
      saved = true;
      await trackServer(userId, 'deck_generated', {
        slide_count: slides.length,
        credits: cost,
        image_count: used.size,
      });
      return { slideCount: slides.length };
    } catch (error) {
      if (!saved) await release().catch(console.error);
      throw error;
    } finally {
      await deleteChat(agentChat, { userId }).catch(() => {});
    }
  });

const versionChange = project.extend({ base: z.number().int().positive() });
export const renameDeck = createServerFn({ method: 'POST' })
  .validator(
    project.extend({
      title: z.string().trim().min(1).max(80),
    })
  )
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    return renameDeckTitle(user, data.chat, data.title);
  });

async function editableHead(user: string, chat: string, base: number) {
  const workspace = await requireDeck(user, chat);
  const latest = workspace.versions.at(-1);
  const deck = latest?.manualHtml && readDeck(latest.manualHtml);
  if (latest?.id !== base || !deck) throw outdated();
  return { workspace, deck };
}

export const getDeckVersion = createServerFn({ method: 'GET' })
  .validator(versionChange)
  .handler(async ({ data }) => {
    const deck = await requireDeck((await requireUser()).id, data.chat);
    const html = deck.versions.find(({ id }) => id === data.base)?.manualHtml;
    if (!html) throw outdated();
    return html;
  });

export const saveDeckEdit = createServerFn({ method: 'POST' })
  .validator(
    versionChange.extend({
      slides: z.array(slideSchema).min(1).max(20),
      summary: z.enum([
        'Edited slide',
        'Added slide',
        'Duplicated slide',
        'Deleted slide',
        'Reordered slides',
        'Edited speaker notes',
        'Replaced image',
      ]),
      upload: z
        .string()
        .regex(/^file_[A-Za-z0-9_-]{22}$/)
        .optional(),
    })
  )
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { workspace, deck } = await editableHead(user, data.chat, data.base);
    const allowed = new Set([
      ...deck.slides.map(({ image }) => image),
      ...(workspace.project.outline?.projectImages ?? []),
    ]);
    if (data.upload) {
      const file = await finishUpload(data.upload, { userId: user });
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.contentType) ||
        file.size > 8 * 1024 * 1024 ||
        URL.parse(file.url)?.protocol !== 'https:'
      )
        throw new PublicError('Choose a JPEG, PNG or WebP image up to 8 MB.');
      allowed.add(file.url);
    }
    if (
      new Set(data.slides.map(({ id }) => id)).size !== data.slides.length ||
      data.slides.some(({ image }) => image && !allowed.has(image))
    )
      throw new PublicError('Some slides or images couldn’t be saved.');
    return appendDeckVersion(
      user,
      data.chat,
      data.base,
      workspace.project.title,
      deck.look,
      data.slides,
      'deck-manual',
      data.summary
    );
  });

export const themeDeck = createServerFn({ method: 'POST' })
  .validator(versionChange.extend({ theme: themeId }))
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { workspace, deck } = await editableHead(user, data.chat, data.base);
    const look = lookForTheme(data.theme);
    return appendDeckVersion(
      user,
      data.chat,
      data.base,
      workspace.project.title,
      look,
      deck.slides,
      'deck-theme',
      `${look.name} theme`
    );
  });

export const restoreDeck = createServerFn({ method: 'POST' })
  .validator(
    versionChange.extend({
      version: z.number().int().positive(),
    })
  )
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { workspace } = await editableHead(user, data.chat, data.base);
    const html = workspace.versions.find(
      ({ id }) => id === data.version
    )?.manualHtml;
    const restored = html && readDeck(html);
    if (!restored) throw outdated();
    return appendDeckVersion(
      user,
      data.chat,
      data.base,
      workspace.project.title,
      restored.look,
      restored.slides,
      'deck-restore',
      'Restored version'
    );
  });

export const undoDeck = createServerFn({ method: 'POST' })
  .validator(versionChange)
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { workspace } = await editableHead(user, data.chat, data.base);
    if (
      workspace.versions.length < 2 ||
      workspace.versions.at(-1)?.scheme !== 'deck-manual' ||
      !(await deleteDesignSchemeRow(user, data.chat, data.base))
    )
      throw outdated();
    return true;
  });

export const reviseDeck = createServerFn({ method: 'POST' })
  .validator(
    versionChange.extend({
      slide: z.string().max(14),
      mode: z.enum(['slide', 'whole', 'add', 'layout', 'notes']),
      request: z.string().trim().min(1).max(2200),
      layout: layoutSchema.optional(),
    })
  )
  .handler(async ({ data }) => {
    const { id: userId } = await requireUser();
    const { workspace, deck } = await editableHead(
      userId,
      data.chat,
      data.base
    );
    const selected = deck.slides.findIndex(({ id }) => id === data.slide);
    const current = deck.slides[selected];
    if (!current || (data.mode === 'add' && deck.slides.length >= 20))
      throw new PublicError(
        'Select a slide first. Decks can contain up to 20 slides.'
      );
    const release = await reserveDesignCredits(userId, creditCosts.revision);
    const session = `${data.mode === 'whole' ? 'deck_revision' : 'design_section'}_${crypto.randomUUID().replaceAll('-', '')}`;
    try {
      const reply = agentAvailable(
        await askConnectedAgent(
          agent,
          [
            'Revise slide content for Unfold. Return only JSON {"slides":[{"title":"…","points":["…"],"layout":"list","notes":"…"}]}. No tools, external assets, links, or invented claims. Allowed layouts: title, list, cards, numbers, image, timeline, quote, closing.',
            data.mode === 'whole'
              ? `Return exactly ${deck.slides.length} slides in the same order.`
              : 'Return exactly one slide.',
            'Each slide has about 40 visible words, title <= 120, 0–4 points each <= 160, notes <= 6000 characters. For changes to layout, keep text unchanged. For changes to speaker notes, expand only notes.',
            JSON.stringify({
              operation: data.mode,
              request: data.request,
              layout: data.layout,
              current:
                data.mode === 'whole'
                  ? deck.slides.map(({ title, points, layout }) => ({
                      title,
                      points,
                      layout,
                    }))
                  : data.mode === 'notes'
                    ? {
                        title: current.title,
                        points: current.points,
                        notes: current.notes,
                      }
                    : {
                        title: current.title,
                        points: current.points,
                        layout: current.layout,
                      },
            }),
          ].join('\n\n'),
          { userId, session }
        )
      );
      const count = data.mode === 'whole' ? deck.slides.length : 1;
      const result = z
        .object({ slides: z.array(generatedRow).length(count) })
        .safeParse(getJSON(reply));
      if (!result.success || !result.data.slides[0])
        throw new PublicError(
          'The revision couldn’t be applied. No credits were spent.'
        );
      const slide = result.data.slides[0];
      const slides = [...deck.slides];
      let active = current.id;
      if (data.mode === 'whole')
        result.data.slides.forEach((next, index) => {
          const prev = slides[index]!;
          slides[index] = {
            ...prev,
            title: next.title,
            points: next.points,
            layout: next.layout,
            notes: prev.notes,
          };
        });
      else if (data.mode === 'add') {
        active = newSlideId();
        slides.splice(selected + 1, 0, {
          ...slide,
          id: active,
          image: undefined,
        });
      } else if (data.mode === 'notes')
        slides[selected] = { ...current, notes: slide.notes };
      else if (data.mode === 'layout')
        slides[selected] = { ...current, layout: data.layout ?? slide.layout };
      else
        slides[selected] = {
          ...current,
          title: slide.title,
          points: slide.points,
          layout: slide.layout,
        };
      await appendDeckVersion(
        userId,
        data.chat,
        data.base,
        workspace.project.title,
        deck.look,
        slides,
        'deck-revised',
        'AI revision'
      );
      await trackServer(userId, 'deck_revised', { scope: data.mode });
      return active;
    } catch (error) {
      await release().catch(console.error);
      throw error;
    } finally {
      await deleteChat(`conversational_agent:${session}`, { userId }).catch(
        () => {}
      );
    }
  });
