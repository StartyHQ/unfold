import { waitUntil } from 'cloudflare:workers';
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import {
  campaignIdeaMedia as media,
  campaignIdeas,
  designCreditUsage as credits,
  websiteCampaigns,
} from '@/db/schema';
import { trackServer } from './analytics.server';
import { ideaCampaign, ownerCampaign } from './campaign-ideas.server';
import {
  campaignIdeaCosts,
  formats,
  platformMediaFormat,
  styledPrompt,
  type IdeaFormat,
  type Platform,
} from './campaign-ideas';
import { campaignMediaAttempts } from './campaign-media';
import { capabilityJob, startCapability } from './capabilities.server';
import { db } from './db.server';
import { designPlanFor } from './design-plans.server';
import { pricingPlans } from './pricing-plans';
import { PublicError } from './public-error';

const startingDeadline = () => new Date(Date.now() - 120_000);
const active = inArray(media.status, ['starting', 'running']);

async function refund(guard: ReturnType<typeof and>) {
  await db().execute(sql`
    with released as (
      update ${media} set status = 'failed' where ${guard} and ${active}
      returning pool_id, month, cost
    ), amounts as (
      select pool_id, month, sum(cost)::int as cost from released group by pool_id, month
    )
    update ${credits} set spent = greatest(0, spent - amounts.cost)
    from amounts where ${credits.userId} = amounts.pool_id and ${credits.month} = amounts.month
  `);
}

export async function campaignArtwork(user: string, id: string) {
  const join = and(
    eq(campaignIdeas.id, media.ideaId),
    eq(campaignIdeas.campaignId, id)
  );
  const guard = and(
    eq(media.userId, user),
    sql`${media.ideaId} in (select id from ${campaignIdeas} where ${campaignIdeas.campaignId} = ${id})`
  );
  await refund(
    and(
      guard,
      eq(media.status, 'starting'),
      lt(media.createdAt, startingDeadline())
    )
  );
  return db()
    .select({
      id: media.id,
      ideaId: media.ideaId,
      kind: media.kind,
      status: media.status,
      jobId: media.jobId,
      url: media.url,
      width: media.width,
      height: media.height,
      artwork: media.artwork,
    })
    .from(media)
    .innerJoin(campaignIdeas, join)
    .where(eq(media.userId, user))
    .orderBy(asc(media.createdAt), asc(media.id));
}

export async function startIdeaMedia(
  user: string,
  id: string,
  ideaId: string,
  quotedFormat: IdeaFormat,
  platform?: Platform
) {
  const site = await ideaCampaign(user, id);
  if (!site?.ideaBoard?.evidence)
    throw new PublicError('This campaign doesn’t have verified evidence.');
  if (site.ideaBoard.step === 'writing')
    throw new PublicError('Wait for the idea writer to finish.');
  const [row] = await db()
    .select()
    .from(campaignIdeas)
    .where(
      and(
        eq(campaignIdeas.id, ideaId),
        eq(campaignIdeas.campaignId, id),
        eq(campaignIdeas.dismissed, false)
      )
    );
  if (!row) throw new PublicError('Couldn’t find that idea.');
  if (
    platform &&
    (site.ideaBoard.version !== 2 ||
      !site.ideaBoard.platforms.includes(platform))
  )
    throw new PublicError('Choose a platform in this campaign.');
  const format = platform
    ? platformMediaFormat(row.idea, platform)
    : row.idea.format;
  if (format !== quotedFormat)
    throw new PublicError(
      'This idea’s format changed. Refresh the card and check the new credit cost.'
    );
  const { kit } = site.ideaBoard;
  const { kind } = formats[format];
  const cost = campaignIdeaCosts[kind];
  const { poolId, plan, seats } = await designPlanFor(user);
  const limit = pricingPlans[plan].credits * seats - cost;
  const insufficient = () =>
    new PublicError(
      `You need ${cost} ${cost === 1 ? 'credit' : 'credits'} to generate this ${kind}. Check My plan for your allowance.`
    );
  if (limit < 0) throw insufficient();
  const month = new Date().toISOString().slice(0, 7);
  const runId = crypto.randomUUID();
  const prompt = styledPrompt(row.idea.basePrompt, kit);
  const artwork = {
    format,
    kit,
    slides: format === row.idea.format ? row.idea.slides : undefined,
    cleanImage: Boolean(platform) && kind === 'image',
  };
  await reconcileIdeaMedia(user);
  let started = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const reserved = await db().execute<{
        eligible: boolean;
        available: boolean;
        started: boolean;
      }>(sql`
        with eligible as (
          select 1 from ${campaignIdeas} where ${campaignIdeas.id} = ${ideaId} and ${campaignIdeas.campaignId} = ${id}
            and not ${campaignIdeas.dismissed} and ${campaignIdeas.idea} = ${JSON.stringify(row.idea)}::jsonb
            and (select count(*) from ${media} where ${media.ideaId} = ${ideaId} and (${!platform} or ${media.kind} = ${kind})) < ${campaignMediaAttempts}
            and not exists (select 1 from ${media} where ${media.ideaId} = ${ideaId} and ${active})
          for update
        ), free_slot as (
          select slots.slot from generate_series(1, ${kind === 'image' ? 3 : 1}) as slots(slot)
          where exists (select 1 from eligible)
            and not exists (select 1 from ${media} where ${media.userId} = ${user} and ${media.kind} = ${kind}
              and ${active} and ${media.slot} = slots.slot)
          order by slots.slot limit 1
        ), current_board as (
          update ${websiteCampaigns} set updated_at = clock_timestamp()
          where ${ownerCampaign(user, id)} and ${websiteCampaigns.ideaBoard} = ${JSON.stringify(site.ideaBoard)}::jsonb
            and exists (select 1 from free_slot)
          returning 1
        ), charged as (
          insert into ${credits} (user_id, month, spent)
          select ${poolId}::uuid, ${month}, ${cost}::int from current_board
          on conflict (user_id, month) do update set spent = ${credits.spent} + excluded.spent
          where ${credits.spent} <= ${limit}
          returning 1
        ), started as (
          insert into ${media} (id, idea_id, user_id, pool_id, month, cost, kind, slot, prompt, status, artwork)
          select ${runId}::uuid, ${ideaId}::uuid, ${user}::uuid, ${poolId}::uuid, ${month}, ${cost}::int, ${kind}, slot, ${prompt}, 'starting', ${JSON.stringify(artwork)}::jsonb
          from free_slot where exists (select 1 from charged)
          returning 1
        )
        select exists(select 1 from eligible) and (not exists(select 1 from free_slot) or exists(select 1 from current_board)) as eligible,
          exists(select 1 from free_slot) as available, exists(select 1 from started) as started
      `);
      const result = reserved.rows[0];
      if (!result?.eligible)
        throw new PublicError(
          'This idea has changed, is already generating, or has used its three attempts.'
        );
      if (!result.available)
        throw new PublicError(
          kind === 'image'
            ? 'Three images are already generating. Wait for one to finish.'
            : 'A video is already generating. Wait for it to finish.'
        );
      if (!result.started) throw insufficient();
      started = true;
      break;
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      if (
        !cause ||
        typeof cause !== 'object' ||
        !('code' in cause) ||
        cause.code !== '23505'
      )
        throw error;
    }
  }
  if (!started)
    throw new PublicError(
      'Another generation just started. Try again in a moment.'
    );
  waitUntil(submitIdeaMedia(user, runId, format, prompt));
}

async function submitIdeaMedia(
  user: string,
  runId: string,
  format: keyof typeof formats,
  prompt: string
) {
  const selection = formats[format];
  const guard = and(
    eq(media.id, runId),
    eq(media.userId, user),
    eq(media.status, 'starting')
  );
  const direction = [
    `Create one ${selection.kind === 'image' ? 'editorial social image' : `short silent social clip, target ${selection.seconds} seconds`} framed for ${selection.aspect}.`,
    'Use the creative direction below for composition, not for assertions of fact. Make an original visual concept; do not depict invented real product packaging, logos, premises, endorsements, or claims. Do not add watermarks or text.',
    prompt,
  ].join('\n\n');
  try {
    const job =
      selection.kind === 'image'
        ? await startCapability(
            'text_to_image@2',
            {
              prompt: direction,
              image_size: selection.size,
              output_format: 'jpeg',
            },
            { userId: user }
          )
        : await startCapability(
            'text_to_video@2',
            { prompt: direction },
            { userId: user }
          );
    await db()
      .update(media)
      .set({ status: 'running', jobId: job.job_id })
      .where(guard);
  } catch {
    await refund(guard);
  }
}

const dimension = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 16384 ? n : null;
};

export async function settleIdeaMedia(user: string, runId: string) {
  const guard = and(
    eq(media.id, runId),
    eq(media.userId, user),
    eq(media.status, 'running')
  );
  const [row] = await db().select().from(media).where(guard);
  if (!row?.jobId) return;
  const job = await capabilityJob(row.jobId, { userId: user });
  if (job.status === 'pending') return;
  const value =
    row.kind === 'image'
      ? (job.outputs?.image_url ?? job.url)
      : (job.outputs?.url ?? job.url);
  const url =
    job.status === 'done' &&
    typeof value === 'string' &&
    URL.canParse(value) &&
    new URL(value).protocol === 'https:'
      ? value
      : null;
  if (!url) {
    await refund(guard);
    return;
  }
  const [saved] = await db()
    .update(media)
    .set({
      status: 'done',
      url,
      width: dimension(job.outputs?.width),
      height: dimension(job.outputs?.height),
    })
    .where(guard)
    .returning({ kind: media.kind });
  if (saved)
    await trackServer(user, 'campaign_media_generated', { kind: saved.kind });
}

export async function deleteIdeaCampaign(user: string, id: string) {
  // Don't cascade away a pending job's reservation before it can settle.
  const owned = ownerCampaign(user, id);
  const [current] = await db()
    .select({ revision: sql<string>`${websiteCampaigns.updatedAt}::text` })
    .from(websiteCampaigns)
    .where(owned);
  if (!current) throw new PublicError('Couldn’t find that campaign.');
  const [row] = await db()
    .delete(websiteCampaigns)
    .where(
      and(
        owned,
        sql`${websiteCampaigns.updatedAt} = ${current.revision}::timestamptz`,
        sql`not exists (select 1 from ${media} join ${campaignIdeas} on ${campaignIdeas.id} = ${media.ideaId} where ${campaignIdeas.campaignId} = ${id} and ${active})`,
        sql`${websiteCampaigns.ideaBoard}->>'step' not in ('reading', 'searching', 'writing') or ${websiteCampaigns.updatedAt} < now() - interval '3 minutes'`
      )
    )
    .returning({ id: websiteCampaigns.id });
  if (!row)
    throw new PublicError(
      'Wait for the campaign’s ideas and media to finish before deleting it.'
    );
}

export async function reconcileIdeaMedia(user: string) {
  await refund(
    and(
      eq(media.userId, user),
      eq(media.status, 'starting'),
      isNull(media.jobId),
      lt(media.createdAt, startingDeadline())
    )
  );
  const pending = await db()
    .select({ id: media.id })
    .from(media)
    .where(and(eq(media.userId, user), eq(media.status, 'running')));
  await Promise.allSettled(pending.map(({ id }) => settleIdeaMedia(user, id)));
}
