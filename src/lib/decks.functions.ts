import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { trackServer } from '@/lib/analytics.server';
import { requireUser } from '@/lib/auth.server';
import {
  askConnectedAgent,
  deleteChat,
  finishUpload,
} from '@/lib/capabilities.server';
import { reserveDesignCredits } from '@/lib/design-plans.server';
import { listEditImages } from '@/lib/design-edit-images.server';
import { deleteDesignSchemeRow } from '@/lib/design-schemes.server';
import {
  designChatId,
  designPageId,
  shortProjectName,
} from '@/lib/design-studio';
import { PublicError } from '@/lib/public-error';
import {
  deckConversation,
  deckCost,
  deckRevisionCost,
  deckStart,
  draftInput,
  outlineRow,
  lookForTheme,
  newSlideId,
  outlineSchema,
  slideSchema,
  themeId,
  type DeckDraft,
  type DeckMessage,
  type DraftInput,
  type Slide,
} from './deck';
import { deckDocument, readDeck } from './deck-document';
import { compositions, planCompositions } from './deck-compositions';
import {
  cleanSlideHtml,
  deckSystem,
  escapeDeck,
  sectionProposal,
  sourceNumbers,
  starterSlide,
} from './deck-html';
import {
  advanceDeckRun,
  deckGenerationView,
  htmlInstructions,
  reserveDeckGeneration,
  stopDeckRun,
} from './deck-generation.server';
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
  updateDeckVersionHtml,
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
        projectImages: outline.projectImages,
      },
      revision: row.outlineRevision,
      generation: deckGenerationView(row.deckGeneration),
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
      title: shortProjectName(
        data.brief || filename.replace(/\.[^.]+$/, '') || source?.title || '',
        'Presentation'
      ),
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
      [
        {
          id: newSlideId(),
          title,
          points: [],
          layout: 'title',
          notes: '',
          ...starterSlide(title, 'title', []),
        },
      ],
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
          'Write only a slide outline in this JSON shape: {"title":"deck title","slides":[{"title":"slide title","points":["point"],"layout":"title","composition":"photo-cover","visual":"describe a specific visual subject or meaningful icons"}]}. Do not generate slides, images or files, use other tools, or ask a question. Read the attached document as source material when available.',
          `Use ${count}. Give the presentation a short, descriptive title of 2–4 words, not the source prompt. Slide title <= 120, 1–3 points each <= 160 characters. Layout must be title, list, cards, numbers, image, timeline, quote or closing. Preserve the language of the brief. Do not invent facts, numbers or quotes.`,
          'Build an arc specific to the subject, the audience and what they should understand or decide. Use concrete, informative headlines instead of generic labels such as Overview or Key Takeaways. Choose layouts by meaning: numbers only for supplied figures, timeline for a real sequence, quote only for a supplied quote, image for an idea that benefits from a subject-specific visual.',
          `Compositions: ${compositions.map(([id, title]) => `${id} (${title})`).join('; ')}. No adjacent repeats and distinct cover and closing. At least five distinct compositions in eight slides and at least four in six. When images are enabled, assign a different photo subject to at least half the slides, up to 8 images per deck. Use wide establishing shots, portrait panels and square details. Text budget outside tables: Brief 15, Medium 25, Detailed 45 words. Notes will carry the rest.`,
          JSON.stringify({
            brief: draft.brief,
            sourceText: draft.context,
            density: draft.text,
            images: draft.images,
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
    const slides = planCompositions(
      result.data.slides,
      draft.images === 'AI images' ||
        (draft.images === 'Project images' && draft.projectImages.length > 0)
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
      title: !draft.slides.length
        ? result.data.title.trim().split(/\s+/).length > 1 &&
          result.data.title.trim().split(/\s+/).length <= 4
          ? result.data.title.trim()
          : shortProjectName(result.data.title, 'Presentation')
        : draft.title,
      slides,
      conversation,
    });
    await trackServer(userId, 'deck_outline_written', {
      slide_count: result.data.slides.length,
    });
    return {
      ...result.data,
      slides,
      conversation,
      revision,
      lookName: draft.look.name,
    };
  });

export const generateDeck = createServerFn({ method: 'POST' })
  .validator(draftChange.extend({ quoted: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { project: row, versions } = await requireDeck(user, data.chat);
    if (
      versions.length ||
      row.outlineRevision !== data.revision ||
      row.deckGeneration
    )
      throw outdated();
    const draft = await draftWithLook(
      user,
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
    return reserveDeckGeneration(
      { user, chat: data.chat, revision: data.revision },
      draft,
      cost
    );
  });

const generationChange = project.extend({
  revision: z.number().int().nonnegative(),
});
export const continueDeckGeneration = createServerFn({ method: 'POST' })
  .validator(generationChange)
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    await advanceDeckRun({ user, ...data });
  });
export const stopDeckGeneration = createServerFn({ method: 'POST' })
  .validator(generationChange)
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    await stopDeckRun({ user, ...data });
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
  if (latest?.id !== base || !deck || workspace.project.deckGeneration)
    throw outdated();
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

export const saveDeckFit = createServerFn({ method: 'POST' })
  .validator(
    versionChange.extend({
      adjustments: z
        .array(
          z.object({
            id: slideSchema.shape.id,
            fit: z.union([z.literal(0.95), z.literal(0.9), z.literal(0.85)]),
          })
        )
        .max(20),
    })
  )
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { project: row, versions } = await requireDeck(user, data.chat);
    const previous = versions.find(({ id }) => id === data.base)?.manualHtml;
    const deck = previous && readDeck(previous);
    if (!deck || !previous) throw outdated();
    const adjustments = new Map(
      data.adjustments.map(({ id, fit }) => [id, fit])
    );
    const slides = deck.slides.map((slide) => {
      const fit = adjustments.get(slide.id);
      return slide.html && fit && fit < (slide.fit ?? 1)
        ? { ...slide, fit }
        : slide;
    });
    if (slides.every((slide, index) => slide === deck.slides[index]))
      return null;
    return updateDeckVersionHtml(
      user,
      data.chat,
      data.base,
      previous,
      deckDocument(row.title, deck.look, slides)
    );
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
      ...(await listEditImages(user, data.chat)).map(
        ({ url }) => url ?? undefined
      ),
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
      data.slides.map((slide) => {
        if (slide.html === undefined) return slide;
        const original = deck.slides.find(({ id }) => id === slide.id);
        const chartSource =
          original?.chartSource ??
          sourceNumbers(
            `${workspace.project.outline?.brief ?? ''}\n${workspace.project.outline?.context ?? ''}`
          );
        return {
          ...slide,
          chartSource,
          html: cleanSlideHtml(slide.html, { slide: { chartSource } }).html,
        };
      }),
      'deck-manual',
      data.summary
    );
  });

export const themeDeck = createServerFn({ method: 'POST' })
  .validator(versionChange.extend({ theme: themeId }))
  .handler(async ({ data }) => {
    const { id: user } = await requireUser();
    const { workspace, deck } = await editableHead(user, data.chat, data.base);
    const look = {
      ...lookForTheme(data.theme),
      edition: deck.look.edition,
      radius: deck.look.radius,
      space: deck.look.space,
      pair: deck.slides.some(({ html }) => html !== undefined)
        ? ((
            {
              cobalt: 'grotesk',
              paper: 'editorial',
              midnight: 'technical',
            } as const
          )[data.theme as 'cobalt' | 'paper' | 'midnight'] ??
          ('humanist' as const))
        : undefined,
    };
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
    ...(slide.html !== undefined
      ? {
          html: slide.html,
          composition: slide.composition,
          fit: slide.fit,
          chartSource: slide.chartSource,
        }
      : {}),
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
            htmlInstructions,
            'Revise the slide HTML. Return only JSON {"summary":"one sentence about the actual change","slides":[{"section":"<section data-title=\\"…\\">…</section>","composition":"statement","notes":"…","sourceIndex":1}]}. For unchanged slides use {"sourceIndex":1}, without section or notes. Omit notes unless asked to change them or adding a new slide.',
            data.mode === 'whole'
              ? `Return ${deck.slides.length} slides in the same order unless asked to shorten the deck by removing slides. When removing slides return at least one and give each kept slide its original 1-based position as sourceIndex, in ascending order.`
              : 'Return exactly one slide.',
            'Keep slides at most 45 visible words outside tables. Keep any existing photo using <img class="photo" data-slot="1">, or omit the slot only if asked to remove it. No new image URLs. If asked for new imagery, make layout changes only when helpful and explain that the image can be made with Swap image. For a notes-only request omit section.',
            JSON.stringify({
              operation: data.mode,
              request: data.request,
              recentConversation: recentDeckContext(outline),
              designSystem: deckSystem(deck.look),
              source: `${outline.brief}\n${outline.context}`.slice(0, 20_000),
              current: (data.mode === 'whole' ? deck.slides : [current]).map(
                ({
                  id,
                  title,
                  points,
                  layout,
                  notes,
                  html,
                  composition,
                  image,
                }) => ({
                  id,
                  title,
                  points,
                  layout,
                  notes,
                  composition,
                  imageSlot: Boolean(image),
                  html:
                    html ??
                    `<h1 class="display">${escapeDeck(title)}</h1>${points.map((point) => `<p>${escapeDeck(point)}</p>`).join('')}`,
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
              z.object({
                section: z.string().max(40_000).optional(),
                composition: outlineRow.shape.composition,
                sourceIndex: z.number().int().min(1).max(count).optional(),
                notes: z.string().max(6000).optional(),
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
      const source = sourceNumbers(
        `${outline.brief}\n${outline.context}\n${data.request}`
      );
      function apply(prev: Slide, next: typeof slide) {
        const notes = next.notes ?? prev.notes;
        if (!next.section) return { ...prev, notes };
        const hasImage =
          Boolean(prev.image) && cleanSlideHtml(next.section).slots > 0;
        const proposal = sectionProposal(next.section, source, 45, hasImage);
        if (!proposal)
          throw new PublicError(
            'The revised slide couldn’t be fitted or validated. No credits were spent.'
          );
        if (
          proposal.html === prev.html &&
          proposal.title === prev.title &&
          (!next.composition || next.composition === prev.composition)
        )
          return { ...prev, notes };
        return {
          ...prev,
          ...proposal,
          notes,
          points: [],
          fit: undefined,
          chartSource: source,
          image: hasImage ? prev.image : undefined,
          composition:
            next.composition ?? prev.composition ?? ('statement' as const),
        };
      }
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
        if (!slide.section)
          throw new PublicError(
            'The new slide didn’t come back in the requested format. No credits were spent.'
          );
        slides.splice(
          selected + 1,
          0,
          apply(
            { id: active, title: '', points: [], notes: '', layout: 'list' },
            slide
          )
        );
      } else slides[selected] = apply(current, slide);
      const spent =
        data.mode === 'whole'
          ? deck.slides.filter(
              (prior) =>
                JSON.stringify(prior) !==
                JSON.stringify(slides.find(({ id }) => id === prior.id))
            ).length
          : 1;
      if (
        !spent ||
        (data.mode === 'slide' &&
          JSON.stringify(slides[selected]) === JSON.stringify(current))
      )
        throw new PublicError(
          'That request didn’t change the deck. No credits were spent.'
        );
      const slideNumber = slides.findIndex(({ id }) => id === active) + 1;
      const message = {
        scope: data.mode,
        slideId: data.mode === 'whole' ? null : current.id,
        version: workspace.versions.length + 1,
        credits: spent,
      };
      const text =
        result.data.summary ??
        (data.mode === 'whole'
          ? `Revised the deck to ${slides.length} slides.`
          : data.mode === 'add'
            ? `Added slide ${slideNumber}: ${slides[slideNumber - 1]?.title}.`
            : `Updated slide ${slideNumber}: ${slides[slideNumber - 1]?.title}.`);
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
                previewLook: deck.look,
              },
            ]),
          },
        }
      );
      saved = true;
      if (cost > spent) await release(cost - spent).catch(console.error);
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
