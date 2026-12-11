import { waitUntil } from 'cloudflare:workers';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  designCreditUsage,
  designProjects,
  designSchemeVersions,
} from '@/db/schema';
import { trackServer } from '@/lib/analytics.server';
import {
  askConnectedAgent,
  capabilityJob,
  deleteChat,
  startCapability,
} from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { designPlanFor } from '@/lib/design-plans.server';
import { pricingPlans } from '@/lib/pricing-plans';
import {
  deckArtDirection,
  deckConversation,
  directedDeckLook,
  newSlideId,
  type DeckDraft,
  type DeckGeneration,
  type DeckLook,
  type Slide,
} from './deck';
import {
  compositionInfo,
  compositions,
  planCompositions,
} from './deck-compositions';
import { deckFontPairs } from './deck-fonts';
import {
  deckIconNames,
  deckSystem,
  sectionProposal,
  slideClasses,
  sourceNumbers,
} from './deck-html';
import { appendDeckVersion, outdated } from './decks.server';
import { PublicError } from './public-error';
import { designImageUrls } from './design-image';

const p = designProjects;
const credits = designCreditUsage;
const owned = (user: string, chat: string) =>
  and(eq(p.userId, user), eq(p.chatId, chat), eq(p.kind, 'deck'));
const field = (key: keyof DeckGeneration) =>
  sql`${p.deckGeneration}->>(${key}::text)`;
const leaseMs = 95_000;
const agent = 'conversational_agent@14';
type Key = { user: string; chat: string; revision: number };
type Art = z.infer<typeof deckArtDirection>;

export function parseDeckReply(reply: string): unknown {
  try {
    const start = reply.indexOf('{');
    const end = reply.lastIndexOf('}');
    return JSON.parse(reply.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function answer(reply: Awaited<ReturnType<typeof askConnectedAgent>>) {
  if (reply.connect || reply.approval)
    throw new PublicError(
      'Use material from the presentation rather than an external account.'
    );
  return reply.reply;
}

async function deckDirection(userId: string, draft: DeckDraft) {
  const session = `conversational_agent:deck_direction_${crypto.randomUUID()}`;
  try {
    const response = answer(
      await askConnectedAgent(
        agent,
        [
          'Create the visual direction for an Unfold premium, 1920 × 1080 presentation. Return one JSON object only. No tools.',
          `Keys: name, bg, ink, accent (three six-digit hex colors with strong contrast), edition (editorial, precision or immersive), pair (one of ${deckFontPairs}), radius (integer 0–64), space (integer 24–60), imageStyle (medium, color, lighting, lens, and visual mood in 350 characters or less).`,
          'Make the direction specific to the audience and brand. Art-direct a series of original shots with shared lighting and editing, but no repeated subjects, points of view or crops.',
          JSON.stringify({
            brief: draft.brief,
            context: draft.context.slice(0, 4500),
            title: draft.title,
            outline: draft.slides,
            chosenLook: draft.lookChoice === 'auto' ? null : draft.look,
          }),
        ].join('\n\n'),
        { userId, session }
      )
    );
    return deckArtDirection.parse(parseDeckReply(response));
  } finally {
    await deleteChat(session, { userId }).catch(() => {});
  }
}

export const htmlInstructions = `Design 1920×1080 static marketing/editorial slides, not web pages. Output free semantic HTML. Use only these classes: ${slideClasses}. No inline styles, no URLs, no script, no markdown in HTML. Use one <section data-title="…"> with a headline, generous 96px margins (built into stage), a single focal point, crisp hierarchy, and notes outside the section JSON value. No generic labels, repeated headlines or bullet lists. Use <i data-icon="clock"></i> with a meaningful bundled icon from: ${deckIconNames}. For real charts only use <figure data-chart='{"type":"bar","labels":["A","B"],"values":[1,2],"unit":"%"}'></figure> with source-provided values; if unavailable set data-chart="" for a placeholder, never make up figures. Do not manufacture quotations, logos, business facts or performance numbers. Use [X] for unsupported numerical claims. Available compositions: ${compositions.map(([id, label]) => `${id} (${label})`).join('; ')}.`;

const generatedSections = z.object({
  slides: z
    .array(
      z.object({
        n: z.number().int(),
        section: z.string().max(40_000),
        notes: z.string().max(6000).optional(),
      })
    )
    .max(20),
});

function outlineSlots(draft: DeckDraft) {
  const rows = planCompositions(
    draft.slides,
    draft.images === 'AI images' ||
      (draft.images === 'Project images' && draft.projectImages.length > 0)
  );
  let count = 0;
  return rows.map((row, index) => {
    const shape = compositionInfo(row.composition)?.[2];
    const photo =
      shape && draft.images === 'Project images'
        ? draft.projectImages[count++]
        : undefined;
    return {
      ...row,
      n: index + 1,
      shape: shape && (draft.images === 'AI images' || photo) ? shape : null,
      photo,
    };
  });
}

async function writeDeckSections(
  userId: string,
  state: DeckGeneration,
  look: DeckLook,
  rows: ReturnType<typeof outlineSlots>,
  batch: ReturnType<typeof outlineSlots>,
  save: (number: number, slide: Slide) => Promise<unknown>
) {
  const draft = state.draft;
  const limit =
    draft.text === 'Brief' ? 15 : draft.text === 'Detailed' ? 45 : 25;
  const source = sourceNumbers(`${draft.brief}\n${draft.context}`);
  let missing = batch;
  const session = `conversational_agent:deck_sections_${crypto.randomUUID()}`;
  try {
    for (let attempt = 0; attempt < 2 && missing.length; attempt++) {
      try {
        const response = answer(
          await askConnectedAgent(
            agent,
            [
              htmlInstructions,
              `Return JSON only: {"slides":[{"n":1,"section":"<section data-title='…'>…</section>","notes":"private speaking notes"}]}. Write ONLY these slide numbers: ${missing.map(({ n }) => n).join(', ')}. Keep visible words outside tables at ${limit} or less including the title. Follow each approved composition exactly. Supply exactly one <img class="photo" data-slot="1"> for each image row and none otherwise. For a cover use class "photo photo-bleed" followed by a div.bg-image containing the title and optional lead. For side photos place the slot in the split grid. The notes hold detail and may be in the brief's language. ${attempt ? 'Rewrite only the missing rows. Validate the word limit, title, allowed classes and picture slot.' : ''}`,
              JSON.stringify({
                brief: draft.brief,
                sourceText: draft.context,
                allowedChartNumbers: source,
                look: deckSystem(look),
                sequence: rows.map(({ title, composition }) => ({
                  title,
                  composition,
                })),
                batch: missing.map(
                  ({ n, title, points, composition, visual, shape }) => ({
                    n,
                    title,
                    points,
                    composition,
                    visual,
                    imageSlot: shape,
                  })
                ),
              }),
            ].join('\n\n'),
            { userId, session, ...(draft.file ? { files: [draft.file] } : {}) }
          )
        );
        const parsed = generatedSections.safeParse(parseDeckReply(response));
        if (!parsed.success) continue;
        const rejected = [];
        for (const row of missing) {
          const item = parsed.data.slides.find(({ n }) => n === row.n);
          const proposal =
            item &&
            sectionProposal(item.section, source, limit, Boolean(row.shape));
          if (!proposal) {
            rejected.push(row);
            continue;
          }
          await save(row.n, {
            ...proposal,
            id: newSlideId(),
            layout: row.layout,
            composition: row.composition,
            points: [],
            notes: item.notes ?? '',
            chartSource: source,
            image: row.photo,
            alt: row.visual || row.title,
          });
        }
        missing = rejected;
      } catch (error) {
        console.error('Presentation section batch:', error);
      }
    }
  } finally {
    await deleteChat(session, { userId }).catch(() => {});
  }
  for (const row of missing) {
    const { n, title, layout, points, photo, visual, shape } = row;
    let budget = Math.max(0, limit - title.trim().split(/\s+/).length);
    const shortened = points.flatMap((point) => {
      const words = point.trim().split(/\s+/);
      if (words.length > budget || !point.trim()) return [];
      budget -= words.length;
      return [point];
    });
    await save(n, {
      id: newSlideId(),
      title,
      layout,
      points: shortened,
      image: photo,
      alt: visual || title,
      imagePlacement: shape === 'cover' ? 'bleed' : 'inset',
      notes: points.join('\n'),
    });
  }
}

export async function illustrateDeckSlide(
  userId: string,
  row: ReturnType<typeof outlineSlots>[number],
  style: string,
  look: DeckLook
) {
  const job = await startCapability(
    'text_to_image@2',
    {
      prompt: [
        `Create one original, premium presentation photograph for "${row.title}".`,
        `Scene: ${row.visual || row.points.join('; ').slice(0, 400) || row.title}.`,
        `Art direction: ${style}. Palette reference: ${look.bg}, ${look.ink}, ${look.accent}.`,
        row.shape === 'cover'
          ? 'A wide establishing shot, keep the left half quiet for overlaid type.'
          : row.shape === 'square'
            ? 'A square editorial detail or close-up, clear focal subject.'
            : 'A portrait-oriented editorial panel, compose within a center-cropped 4:5 safe area.',
        'Use a single composed real-world scene, not a collage, diagram or slide mockup. No text, logos or watermark. Do not present invented products, customers or places as real.',
      ].join('\n'),
      image_size:
        row.shape === 'cover'
          ? 'landscape_16_9'
          : row.shape === 'square'
            ? 'square_hd'
            : 'portrait_4_3',
      output_format: 'jpeg',
    },
    { userId }
  );
  return job.job_id;
}

export async function reserveDeckGeneration(
  key: Key,
  draft: DeckDraft,
  cost: number
) {
  const { user, chat, revision } = key;
  const { plan, seats, poolId } = await designPlanFor(user);
  const limit = pricingPlans[plan].credits * seats - cost;
  const usageError = () =>
    new PublicError(
      'You don’t have enough design credits this month. Check My plan for your allowance and options.'
    );
  if (limit < 0) throw usageError();
  const generation: DeckGeneration = {
    id: crypto.randomUUID(),
    worker: '',
    sequence: 0,
    lease: 0,
    stopped: false,
    reserved: cost,
    draft,
    pool: poolId,
    month: new Date().toISOString().slice(0, 7),
    slides: {},
    pictures: {},
  };
  const v = designSchemeVersions;
  const result = await db().execute<{
    eligible: boolean;
    started: boolean;
  }>(sql`
    with eligible as (
      select 1 from ${p} where ${owned(user, chat)} and ${p.outlineRevision} = ${revision} and ${p.deckGeneration} is null
        and not exists (select 1 from ${v} where ${v.userId} = ${user} and ${v.chatId} = ${chat})
      for update
    ), reserved as (
      insert into ${credits} (user_id, month, spent) select ${poolId}::uuid, ${generation.month}, ${cost}::int from eligible
      on conflict (user_id, month) do update set spent = ${credits.spent} + excluded.spent
      where ${credits.spent} <= ${limit}
      returning 1
    ), started as (
      update ${p} set deck_generation = ${JSON.stringify(generation)}::jsonb
      where ${owned(user, chat)} and exists (select 1 from reserved)
      returning 1
    )
    select exists(select 1 from eligible) as eligible, exists(select 1 from started) as started
  `);
  if (!result.rows[0]?.eligible) throw outdated();
  if (!result.rows[0].started) throw usageError();
  followDeckGeneration(key);
  return { generationId: generation.id };
}

function value(input: unknown) {
  return sql`${JSON.stringify(input)}::jsonb`;
}
const withSequence = (extra: unknown) =>
  sql`jsonb_build_object('sequence', (${field('sequence')})::int + 1) || ${value(extra)}`;

async function readGeneration({ user, chat }: Key) {
  const [row] = await db()
    .select({ generation: p.deckGeneration })
    .from(p)
    .where(owned(user, chat));
  return row?.generation;
}

async function checkpoint(
  key: Key,
  worker: string,
  patch: Partial<DeckGeneration>,
  entry?: { kind: 'slides' | 'pictures'; index: number; data: unknown }
) {
  const current = entry
    ? sql`jsonb_set(${p.deckGeneration}, array[${entry.kind}::text, ${String(entry.index)}::text], ${value(entry.data)})`
    : sql`${p.deckGeneration}`;
  const [saved] = await db()
    .update(p)
    .set({
      deckGeneration: sql`${current} || (${withSequence(patch)})`,
    })
    .where(
      and(
        owned(key.user, key.chat),
        sql`${field('worker')} = ${worker} and ${field('stopped')} = 'false'`
      )
    )
    .returning({ data: p.deckGeneration });
  return saved?.data;
}

function completedSlides(state: DeckGeneration) {
  const used = new Set<string>();
  return Object.entries(state.slides)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([index, slide]) => {
      const url = state.pictures[index]?.url;
      const image = url && !used.has(url) ? url : slide.image;
      if (image) used.add(image);
      return { ...slide, image };
    });
}

async function finalizeGeneration(key: Key, state: DeckGeneration) {
  const { user, chat, revision } = key;
  const slides = completedSlides(state);
  const count = slides.length;
  const images = slides.filter((slide) => slide.image).length;
  const cost =
    (count === state.draft.slides.length && !state.stopped
      ? Math.max(4, count)
      : count) + (state.draft.images === 'AI images' ? images : 0);
  const refund = state.reserved - cost;
  if (!count) {
    await db().execute(sql`
      with cleared as (
        update ${p} set deck_generation = null where ${owned(user, chat)}
        and ${field('id')} = ${state.id} and ${field('sequence')} = ${String(state.sequence)}
        returning 1
      ) update ${credits} set spent = spent - ${refund}
      where user_id = ${state.pool} and month = ${state.month} and exists(select 1 from cleared)
    `);
    return;
  }
  const first = slides[0]!;
  const preview = {
    id: first.id,
    title: first.title,
    layout: first.layout,
    points: first.points,
    composition: first.composition,
    image: first.image,
    alt: first.alt,
    imagePlacement: first.imagePlacement,
    html: first.html,
    chartSource: first.chartSource,
  };
  await appendDeckVersion(
    user,
    chat,
    null,
    state.draft.title,
    state.look ?? state.draft.look,
    slides,
    'deck-generated',
    state.stopped ? 'Kept finished slides' : 'Generated from outline',
    {
      revision,
      completion: {
        id: state.id,
        sequence: state.sequence,
        pool: state.pool,
        month: state.month,
        refund,
      },
      outline: {
        ...state.draft,
        conversation: deckConversation([
          ...state.draft.conversation,
          {
            role: 'assistant',
            scope: 'generate',
            slideId: preview.id,
            slideNumber: 1,
            version: 1,
            credits: cost,
            preview,
            previewLook: state.look ?? state.draft.look,
            text: state.stopped
              ? `Stopped generation and kept ${count} finished ${count === 1 ? 'slide' : 'slides'}.`
              : `Your ${count}-slide deck is ready.${state.draft.images === 'AI images' && images < state.reserved - Math.max(4, count) ? ' Some images couldn’t be made; you weren’t charged for them.' : ''}`,
          },
        ]),
      },
    }
  );
  await trackServer(user, 'deck_generated', {
    slide_count: count,
    credits: cost,
    image_count: images,
  });
}

export async function stopDeckRun(key: Key) {
  const [row] = await db()
    .update(p)
    .set({
      deckGeneration: sql`${p.deckGeneration} || (${withSequence({ stopped: true })})`,
    })
    .where(
      and(
        owned(key.user, key.chat),
        eq(p.outlineRevision, key.revision),
        sql`${p.deckGeneration} is not null and ${field('stopped')} = 'false'`
      )
    )
    .returning({ generation: p.deckGeneration });
  if (row?.generation) await finalizeGeneration(key, row.generation);
}

export function followDeckGeneration(key: Key) {
  waitUntil(
    advanceDeckRun(key).catch((error: unknown) =>
      console.error('Presentation generation:', error)
    )
  );
}

export async function advanceDeckRun(key: Key) {
  const worker = crypto.randomUUID();
  const now = Date.now();
  const prior = await readGeneration(key);
  if (prior?.stopped) {
    await finalizeGeneration(key, prior);
    return;
  }
  const [row] = await db()
    .update(p)
    .set({
      deckGeneration: sql`${p.deckGeneration} || (${withSequence({ lease: now + leaseMs, worker })})`,
    })
    .where(
      and(
        owned(key.user, key.chat),
        eq(p.outlineRevision, key.revision),
        sql`(${field('lease')})::bigint <= ${now} and ${field('stopped')} = 'false'`
      )
    )
    .returning({ generation: p.deckGeneration });
  const state = row?.generation;
  if (!state) return;
  try {
    let look = state.look;
    let style = state.imageStyle;
    if (!look || !style) {
      const fallback: Art = {
        ...state.draft.look,
        edition: 'editorial',
        imageStyle:
          'Premium editorial photography with matched color grading, natural light, and believable textures.',
      };
      const direction = await deckDirection(key.user, state.draft).catch(
        () => fallback
      );
      look = directedDeckLook(
        state.draft.look,
        direction,
        state.draft.lookChoice === 'auto'
      );
      style = direction.imageStyle;
      if (!(await checkpoint(key, worker, { look, imageStyle: style }))) return;
    }
    const approvedLook = look;
    const imageStyle = style;
    const rows = outlineSlots(state.draft);
    const remaining = rows.filter(({ n }) => !state.slides[n]);
    const batches = Array.from(
      { length: Math.ceil(remaining.length / 3) },
      (_, i) => remaining.slice(i * 3, (i + 1) * 3)
    );
    const imageRows =
      state.draft.images === 'AI images'
        ? rows.filter(({ shape }) => shape)
        : [];
    const transferPicture = async (index: number, id: string) => {
      const job = await capabilityJob(id, { userId: key.user });
      if (job.status === 'pending') return;
      const url = String(job.outputs?.image_url ?? job.url ?? '');
      const valid =
        job.status === 'done' &&
        url.length <= 600 &&
        designImageUrls([{ url, kind: 'image', title: '' }]).length > 0;
      await checkpoint(
        key,
        worker,
        {},
        {
          kind: 'pictures',
          index,
          data: valid ? { id, url } : { id, failed: true },
        }
      );
    };
    await Promise.allSettled([
      ...batches.map((batch) =>
        writeDeckSections(
          key.user,
          state,
          approvedLook,
          rows,
          batch,
          (n, slide) =>
            checkpoint(
              key,
              worker,
              {},
              { kind: 'slides', index: n, data: slide }
            )
        )
      ),
      ...imageRows.map(async (row) => {
        const previous = state.pictures[row.n];
        if (previous?.url || previous?.failed) return;
        if (!previous?.id) {
          let id: string;
          try {
            id = await illustrateDeckSlide(
              key.user,
              row,
              imageStyle,
              approvedLook
            );
          } catch {
            await checkpoint(
              key,
              worker,
              {},
              { kind: 'pictures', index: row.n, data: { failed: true } }
            );
            return;
          }
          await checkpoint(
            key,
            worker,
            {},
            { kind: 'pictures', index: row.n, data: { id } }
          );
          return;
        }
        await transferPicture(row.n, previous.id);
      }),
    ]);
    let updated = await readGeneration(key);
    if (updated?.worker === worker && !updated.stopped && batches.length) {
      const staged = updated.pictures;
      await Promise.allSettled(
        imageRows.flatMap(({ n }) => {
          const picture = staged[n];
          return picture?.id &&
            !picture.url &&
            !picture.failed &&
            !state.pictures[n]?.id
            ? [transferPicture(n, picture.id)]
            : [];
        })
      );
      updated = await readGeneration(key);
    }
    if (
      updated?.worker === worker &&
      !updated.stopped &&
      Object.keys(updated.slides).length === rows.length &&
      imageRows.every(
        ({ n }) => updated.pictures[n]?.url || updated.pictures[n]?.failed
      )
    )
      await finalizeGeneration(key, updated);
  } finally {
    await checkpoint(key, worker, { lease: Date.now() + 1800, worker: '' });
  }
}

export function deckGenerationView(run: DeckGeneration | null) {
  if (!run) return null;
  return {
    id: run.id,
    reserved: run.reserved,
    stopped: run.stopped,
    canAdvance: run.lease <= Date.now(),
    look: run.look ?? run.draft.look,
    pickedLook: run.look?.name,
    plan: outlineSlots(run.draft).map(({ n, title, shape }) => ({
      n,
      title,
      image: Boolean(shape),
      pendingImage:
        Boolean(shape) &&
        run.draft.images === 'AI images' &&
        !run.pictures[n]?.url &&
        !run.pictures[n]?.failed,
      slide: run.slides[n]
        ? {
            ...run.slides[n],
            notes: '',
            image: run.pictures[n]?.url ?? run.slides[n].image,
          }
        : null,
    })),
  };
}
