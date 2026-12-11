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
import { PublicError } from '@/lib/public-error';
import {
  deckArtDirection,
  deckConversation,
  deckCost,
  deckImageCount,
  deckImagePlan,
  deckRevisionCost,
  deckStart,
  directedDeckLook,
  draftInput,
  generatedRow,
  lookForTheme,
  newSlideId,
  outlineSchema,
  slideSchema,
  themeId,
  type DeckDraft,
  type DeckImagePlan,
  type DeckLook,
  type DeckMessage,
  type DraftInput,
  type Slide,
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
const outlineMessage = (
  role: DeckMessage['role'],
  text: string
): DeckMessage => ({
  role,
  text,
  scope: 'outline',
  slideId: null,
  version: null,
  credits: 0,
});
const recentDeckContext = (draft: DeckDraft) =>
  deckConversation(draft.conversation)
    .slice(-20)
    .map(({ role, text, scope, slideId }) => ({
      role,
      text: text.slice(0, 900),
      scope,
      slideId,
    }));
const getJSON = (reply: string) => {
  try {
    const body = reply.trim().replace(/^\[chat_title:[^\n]*\]\s*/i, '');
    const fenced = /```(?:json)?\s*([\s\S]+?)```/i.exec(body)?.[1];
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    return JSON.parse(
      fenced ?? (start >= 0 && end > start ? body.slice(start, end + 1) : body)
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
        conversation: deckConversation(outline.conversation),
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
    const lookChoice =
      data.look === 'auto' && source && data.sourceDesign
        ? `design:${data.sourceDesign}`
        : data.look;
    const look = await resolveDeckLook(user, lookChoice, source);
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
      images:
        source?.images.length || lookSource?.images.length
          ? 'Project images'
          : 'AI images',
      lookChoice,
      look,
      conversation: [
        outlineMessage(
          'user',
          data.brief || filename || 'Turn my design into a presentation.'
        ),
      ],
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
          'Build an arc specific to the subject, the audience and what they should understand or decide. Use concrete, informative headlines instead of generic labels such as Overview or Key Takeaways. Choose layouts by meaning: numbers only for supplied figures, timeline for a real sequence, quote only for a supplied quote, image for an idea that benefits from a subject-specific visual.',
          JSON.stringify({
            brief: draft.brief,
            sourceText: draft.context,
            density: draft.text,
            currentOutline: initial ? undefined : draft.slides,
            recentConversation: recentDeckContext(draft),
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
    const prior = deckConversation(draft.conversation);
    const conversation = deckConversation([
      ...prior,
      ...(data.request || prior.some(({ role }) => role === 'assistant')
        ? [outlineMessage('user', data.request || 'Redo outline')]
        : prior.length
          ? []
          : [outlineMessage('user', draft.brief)]),
      outlineMessage(
        'assistant',
        `${prior.some(({ role }) => role === 'assistant') ? 'I updated the plan to' : 'I planned'} ${result.data.slides.length} slides. You can edit the titles, points and layouts before generating.`
      ),
    ]);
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

async function illustrateDeckSlide(
  userId: string,
  session: string,
  plan: DeckImagePlan,
  style: string,
  look: DeckLook
) {
  const imageChat = `conversational_agent:${session}`;
  try {
    const reply = agentAvailable(
      await askConnectedAgent(
        agent,
        [
          'Use the built-in image generation tool now to create exactly one original raster illustration for an Unfold slide. Do not just describe the image. Do not use any other tool or make a document.',
          `Subject: ${plan.subject}\nArt direction: ${style}\nDeck palette reference: ${look.bg}, ${look.ink}, ${look.accent}.`,
          'Make a single cohesive image, not a collage, slide mockup, chart or infographic. No text, signs, logos or watermark. Use a single clear focal area with breathing room for a center crop. Use natural proportions and crop-safe framing. Do not imply that a generated scene is an actual named company, product or customer.',
          plan.placement === 'bleed'
            ? 'Frame vertically, around 4:5, for a full-height side panel.'
            : 'Frame near-square for a large editorial photo panel.',
          'After generating, return the actual image tool URL.',
        ].join('\n\n'),
        { userId, session: imageChat }
      )
    );
    const images = designImageUrls(
      (await openChat(imageChat, { userId })).messages.flatMap(
        ({ files }) => files ?? []
      )
    );
    return images.find((url) => reply.includes(url)) ?? images[0];
  } finally {
    await deleteChat(imageChat, { userId }).catch(() => {});
  }
}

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
      const imageCount =
        draft.images === 'AI images' ? deckImageCount(draft.slides.length) : 0;
      const prompt = [
        'Art-direct and write an Unfold 1920×1080 presentation. Return JSON only: {"direction":{"name":"specific style name","bg":"background hex","ink":"text hex","accent":"accent hex","edition":"editorial","imageStyle":"shared lighting, medium and colour direction"},"slides":[{"title":"…","points":["…"],"layout":"title","notes":"…"}],"images":[{"slide":1,"subject":"precise drawable scene","alt":"short visual description","placement":"bleed"}]}. No tool calls.',
        'Build a coherent visual identity from the topic, audience, brand cues and desired tone. Choose editorial for a tactile or narrative style, precision for an analytical document, immersive for a bold campaign or story. Give it a high-contrast deck-wide palette of three six-digit hex values; avoid a stock blue SaaS look unless the brief calls for it. Give the imagery a shared visual language but vary subjects and distance; no repeat shots or generic stock.',
        'Match the approved count, order and layouts. Preserve the language of the brief, and keep the author’s ideas and factual claims. Do not invent performance data, benchmarks, customer quotes or business facts; distinguish proposed actions and hypotheses from facts. Use takeaway headlines and concrete specific language. One idea per slide: 0–4 short points, titles max 120 characters and points max 160 characters. Put details in private notes, not on the canvas. Honor text density while keeping covers, closing slides and photos concise. For supplied data, lead a numbers point with the real value followed by its label; do not invent values to populate a numbers slide.',
        imageCount
          ? `Plan exactly ${imageCount} original images on ${imageCount} different slides, using 1-based slide numbers. Prefer an opening image and story moments across the middle or later sections. Leave analytical, detailed and decision-focused slides without a photo where practical. Each subject must directly support that slide's message, with concrete details, not an abstract business concept. On image slides aim for at most 3 short lines of supporting ideas. Use placement "bleed" for a full-height title or section photo, "inset" for a right-hand photo or "left" for a left-hand photo. Do not put any URLs in slides.`
          : draft.images === 'Project images'
            ? 'Return an empty images array. You may add an image and alt field to a suitable slide using an exact supplied project URL; use each at most once and only where it strengthens the story.'
            : 'Return an empty images array and no image fields on slides.',
        JSON.stringify({
          title: draft.title,
          brief: draft.brief,
          sourceText: draft.context,
          outline: draft.slides,
          chosenLook: draft.lookChoice === 'auto' ? undefined : draft.look,
          textAmount: draft.text,
          ...(draft.images === 'Project images'
            ? { projectImages: draft.projectImages }
            : {}),
        }),
      ].join('\n\n');
      const schema = z
        .object({
          direction: deckArtDirection,
          slides: z
            .array(
              generatedRow.omit({ layout: true }).extend({
                notes: generatedRow.shape.notes
                  .nullish()
                  .transform((notes) => notes ?? ''),
                image: generatedRow.shape.image
                  .nullish()
                  .transform((image) => image ?? undefined),
                alt: generatedRow.shape.alt
                  .nullish()
                  .transform((alt) => alt ?? undefined),
              })
            )
            .length(draft.slides.length),
          images: (imageCount
            ? z.array(deckImagePlan)
            : z.array(deckImagePlan).default([])
          ).refine(
            (items) =>
              items.length === imageCount &&
              new Set(items.map(({ slide }) => slide)).size === imageCount &&
              items.every(({ slide }) => slide <= draft.slides.length),
            'Supply exactly the requested number of distinct, valid image placements.'
          ),
        })
        .refine(
          ({ slides }) => slides.every(({ title }) => Boolean(title.trim())),
          'Every slide needs a nonempty title.'
        );
      const ask = async (message: string) =>
        schema.safeParse(
          getJSON(
            agentAvailable(
              await askConnectedAgent(agent, message, {
                userId,
                session: agentChat,
              })
            )
          )
        );
      let result = await ask(prompt);
      if (!result.success) {
        const issues = result.error.issues
          .map(({ path, message }) => `${path.join('.') || 'root'}: ${message}`)
          .slice(0, 12);
        result = await ask(
          `The response could not be validated. Rewrite the entire plan as one valid JSON object, with no text before or after it. Fix these issues: ${issues.join('; ')}.\n\n${prompt}`
        );
      }
      if (!result.success)
        throw new PublicError(
          'The slides didn’t come back in the requested format. No credits were spent.'
        );
      const { direction, images: plans } = result.data;
      const look = directedDeckLook(
        draft.look,
        direction,
        draft.lookChoice === 'auto'
      );
      const plannedImages = await Promise.allSettled(
        plans.map((plan) =>
          illustrateDeckSlide(
            userId,
            `deck_illustrate_${session}_${plan.slide}`,
            plan,
            direction.imageStyle,
            look
          )
        )
      );
      const pictures = new Map<number, DeckImagePlan & { url: string }>();
      const generated = new Set<string>();
      plans.forEach((plan, index) => {
        const finished = plannedImages[index];
        const url =
          finished?.status === 'fulfilled' ? finished.value : undefined;
        if (url && url.length <= 600 && !generated.has(url)) {
          pictures.set(plan.slide, { ...plan, url });
          generated.add(url);
        }
      });
      if (pictures.size !== imageCount)
        throw new PublicError(
          'Not all slide images could be made. Try again or choose None. No credits were spent.'
        );
      const approved = new Set(
        draft.images === 'Project images' ? draft.projectImages : []
      );
      const used = new Set<string>();
      const slides = result.data.slides.map((slide, index) => {
        const picture = pictures.get(index + 1);
        const image =
          picture?.url ??
          (slide.image && approved.has(slide.image) && !used.has(slide.image)
            ? slide.image
            : undefined);
        if (image) used.add(image);
        return {
          ...slide,
          id: newSlideId(),
          layout: draft.slides[index]!.layout,
          image,
          alt: image ? (picture?.alt ?? slide.alt) : undefined,
          imagePlacement: picture?.placement,
        };
      });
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
        look,
        slides,
        'deck-generated',
        'Generated from outline',
        {
          revision: data.revision,
          outline: {
            ...draft,
            conversation: deckConversation([
              ...draft.conversation,
              {
                role: 'assistant',
                text: `Your ${slides.length}-slide deck is ready.`,
                scope: 'generate',
                slideId: slides[0]!.id,
                version: 1,
                credits: cost,
                slideNumber: 1,
                preview: slidePreview(slides[0]!),
              },
            ]),
          },
        }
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
    const look = { ...lookForTheme(data.theme), edition: deck.look.edition };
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

function slidePreview(slide: Slide): Omit<Slide, 'notes'> {
  return {
    id: slide.id,
    title: slide.title,
    layout: slide.layout,
    points: slide.points,
    ...(slide.image ? { image: slide.image } : {}),
    ...(slide.alt ? { alt: slide.alt } : {}),
    ...(slide.imagePlacement ? { imagePlacement: slide.imagePlacement } : {}),
  };
}

export const reviseDeck = createServerFn({ method: 'POST' })
  .validator(
    versionChange.extend({
      slide: z.string().max(14),
      mode: z.enum(['slide', 'whole', 'add']),
      request: z.string().trim().min(1).max(2200),
      quoted: z.number().int().positive(),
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
    const outline: DeckDraft = workspace.project.outline ?? {
      title: workspace.project.title,
      slides: [],
      brief: '',
      count: 'Auto',
      text: 'Medium',
      images: 'None',
      lookChoice: 'auto',
      look: deck.look,
      context: '',
      projectImages: [],
      conversation: [],
    };
    const cost = deckRevisionCost(data.mode, deck.slides.length);
    if (data.quoted !== cost)
      throw new PublicError(
        'The credit total changed. Review it and try again.'
      );
    const release = await reserveDesignCredits(userId, cost);
    const session = `deck_revision_${crypto.randomUUID().replaceAll('-', '')}`;
    let saved = false;
    try {
      const reply = agentAvailable(
        await askConnectedAgent(
          agent,
          [
            'Revise slide content for Unfold. Return only JSON {"summary":"one short sentence describing the actual change","slides":[{"title":"…","points":["…"],"layout":"list","notes":"…"}]}. No tools, external assets, links, or invented claims. Allowed layouts: title, list, cards, numbers, image, timeline, quote, closing.',
            data.mode === 'whole'
              ? `Return ${deck.slides.length} slides in the same order unless asked to shorten the deck by removing slides. When removing slides return at least one and give each kept slide its original 1-based position as sourceIndex, in ascending order.`
              : 'Return exactly one slide.',
            'Each slide has about 40 visible words, title <= 120, 0–4 points each <= 160, notes <= 6000 characters. Set notesChanged to true only if the user requested a change to speaker notes. If asked only to change the notes, keep visible content and layout unchanged. If the request requires an unsupported feature like a new image or a real chart and cannot be fulfilled, return {"unsupported":true} instead of inventing a result.',
            JSON.stringify({
              operation: data.mode,
              request: data.request,
              recentConversation: recentDeckContext(outline),
              current: (data.mode === 'whole' ? deck.slides : [current]).map(
                ({ id, title, points, layout, notes }) => ({
                  id,
                  title,
                  points,
                  layout,
                  notes,
                })
              ),
            }),
          ].join('\n\n'),
          { userId, session }
        )
      );
      const count = data.mode === 'whole' ? deck.slides.length : 1;
      const value = getJSON(reply);
      if (z.object({ unsupported: z.literal(true) }).safeParse(value).success)
        throw new PublicError(
          'This request needs a slide tool that isn’t part of this editor. No credits were spent.'
        );
      const result = z
        .object({
          summary: z.string().trim().min(1).max(240).optional(),
          slides: z
            .array(
              generatedRow.extend({
                title: z.string().trim().min(1).max(120),
                sourceIndex: z.number().int().min(1).max(count).optional(),
                notesChanged: z.boolean().optional(),
              })
            )
            .min(1)
            .max(count),
        })
        .safeParse(value);
      if (!result.success || !result.data.slides[0])
        throw new PublicError(
          'The revision couldn’t be applied. No credits were spent.'
        );
      const slide = result.data.slides[0];
      const apply = (prev: typeof current, next: typeof slide) => ({
        ...prev,
        title: next.title,
        points: next.points,
        layout: next.layout,
        notes: next.notesChanged ? next.notes : prev.notes,
      });
      let slides = [...deck.slides];
      let active = current.id;
      if (data.mode === 'whole') {
        let last = -1;
        slides = result.data.slides.map((next, index) => {
          const from =
            result.data.slides.length === count
              ? index
              : (next.sourceIndex ?? 0) - 1;
          if (from <= last || !deck.slides[from])
            throw new PublicError(
              'The shortened deck couldn’t be applied. No credits were spent.'
            );
          last = from;
          return apply(deck.slides[from], next);
        });
        active =
          slides.find((next) => {
            const original = deck.slides.find(({ id }) => id === next.id);
            return JSON.stringify(original) !== JSON.stringify(next);
          })?.id ??
          (slides.some(({ id }) => id === current.id)
            ? current.id
            : slides[0]!.id);
      } else if (data.mode === 'add') {
        active = newSlideId();
        slides.splice(selected + 1, 0, {
          title: slide.title,
          points: slide.points,
          layout: slide.layout,
          notes: slide.notes,
          id: active,
        });
      } else slides[selected] = apply(current, slide);
      if (
        slides.every(
          (item, index) =>
            JSON.stringify(item) === JSON.stringify(deck.slides[index])
        ) &&
        slides.length === deck.slides.length
      )
        throw new PublicError(
          'That request didn’t change the deck. No credits were spent.'
        );
      const slideNumber = slides.findIndex(({ id }) => id === active) + 1;
      const message = {
        scope: data.mode,
        slideId: data.mode === 'whole' ? null : current.id,
        version: workspace.versions.length + 1,
        credits: cost,
      };
      const text =
        result.data.summary ??
        (data.mode === 'whole'
          ? `Revised the deck to ${slides.length} slides.`
          : data.mode === 'add'
            ? `Added slide ${slideNumber}: ${slide.title}.`
            : `Updated slide ${slideNumber}: ${slide.title}.`);
      await appendDeckVersion(
        userId,
        data.chat,
        data.base,
        workspace.project.title,
        deck.look,
        slides,
        'deck-revised',
        'AI revision',
        {
          revision: workspace.project.outlineRevision,
          outline: {
            ...outline,
            title: workspace.project.title,
            conversation: deckConversation([
              ...outline.conversation,
              { ...message, role: 'user', text: data.request },
              {
                ...message,
                role: 'assistant',
                text,
                slideId: active,
                slideNumber,
                preview: slidePreview(slides[slideNumber - 1]!),
              },
            ]),
          },
        }
      );
      saved = true;
      await trackServer(userId, 'deck_revised', { scope: data.mode });
      return active;
    } catch (error) {
      if (!saved) await release().catch(console.error);
      throw error;
    } finally {
      await deleteChat(`conversational_agent:${session}`, { userId }).catch(
        () => {}
      );
    }
  });
