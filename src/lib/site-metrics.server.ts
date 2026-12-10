import { and, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { designShares, designSites, siteEvents } from '@/db/schema';
import { env } from '@/env';
import { currentUser } from '@/lib/auth.server';
import { db } from '@/lib/db.server';
import { designPlanFor } from '@/lib/design-plans.server';
import { countedHere } from '@/lib/privacy.server';
import { installSiteMeter, meterPath } from '@/lib/site-meter';
import { siteSlug } from '@/lib/design-sites';

type Kind = 'site' | 'share';
type Subject = { userId: string; chatId: string };
const ignore = (request: Request) =>
  request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1';
const encoder = new TextEncoder();

async function hmac(parts: string[]) {
  if (!env.SITE_ANALYTICS_SECRET) return null;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(env.SITE_ANALYTICS_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
  return { key, encoded: encoder.encode(JSON.stringify(parts)) };
}

async function sign(parts: string[]) {
  const values = await hmac(parts);
  if (!values) return null;
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign('HMAC', values.key, values.encoded)
    ),
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('');
}

export async function metricsGrant(
  request: Request,
  kind: Kind,
  surface: string,
  subject: Subject
) {
  if (!env.SITE_ANALYTICS_SECRET || ignore(request) || !countedHere(request))
    return null;
  if (
    request.headers.has('cookie') &&
    (await currentUser())?.id === subject.userId
  )
    return null;
  const signed = await sign([
    'surface',
    kind,
    surface,
    subject.userId,
    subject.chatId,
  ]);
  return signed ? `${kind}.${surface}.${signed}` : null;
}

export async function publishedMeter(origin: string, grant: string) {
  const script = `(${installSiteMeter.toString()})(document,window,${JSON.stringify(origin + meterPath)},${JSON.stringify(grant)});`;
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(script));
  return {
    script,
    hash: btoa(String.fromCharCode(...new Uint8Array(hash))),
    endpoint: `${origin}${meterPath}`,
  };
}

const eventSchema = z.object({
  grant: z.string().max(150),
  id: z.uuidv4(),
  sequence: z.number().int().min(0).max(1200),
  seconds: z.number().int().min(0).max(3600),
  depth: z.number().int().min(0).max(100),
  section: z.number().int().min(0).max(200),
  clicks: z
    .record(
      z.string().regex(/^[lb][1-9]\d{0,2}$/),
      z.number().int().min(1).max(100)
    )
    .refine((items) => Object.keys(items).length <= 30),
  referrer: z.string().max(253),
});

function referrerDomain(value: string) {
  const labels = value.toLowerCase().split('.');
  // Drop host prefixes, ports, paths and literal addresses. Keep only a
  // short domain label (plus the common country-code public suffixes).
  if (
    labels.length < 2 ||
    labels.some((label) => !/^[a-z0-9-]{1,63}$/.test(label))
  )
    return '';
  const [tld, next] = [...labels].reverse();
  if (!tld || !/^[a-z]{2,24}$/.test(tld)) return '';
  return labels
    .slice(
      tld.length === 2 && /^(?:co|com|org|net|ac|gov)$/.test(next ?? '')
        ? -3
        : -2
    )
    .join('.');
}

const rangeStart = () =>
  new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);

export async function recordSiteMetrics(request: Request) {
  if (
    ignore(request) ||
    !env.SITE_ANALYTICS_SECRET ||
    request.headers.has('cookie')
  )
    return;
  if (
    !request.headers.get('content-type')?.startsWith('text/plain') ||
    !request.body
  )
    return;
  const reader = request.body.getReader();
  let body = '';
  let total = 0;
  const decoder = new TextDecoder();
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.length;
    if (total > 4096) {
      await reader.cancel();
      return;
    }
    body += decoder.decode(part.value, { stream: true });
  }
  let json: unknown;
  try {
    json = JSON.parse(body + decoder.decode());
  } catch {
    return;
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) return;
  const data = parsed.data;
  const [kind, surface, signature, extra] = data.grant.split('.');
  if (
    !surface ||
    !signature ||
    extra !== undefined ||
    !/^[a-f\d]{64}$/.test(signature)
  )
    return;
  const d = db();
  let subject: Subject | undefined;
  if (kind === 'share' && z.uuidv4().safeParse(surface).success) {
    [subject] = await d
      .select({ userId: designShares.userId, chatId: designShares.chatId })
      .from(designShares)
      .where(eq(designShares.shareKey, surface));
  } else if (kind === 'site' && siteSlug.safeParse(surface).success) {
    [subject] = await d
      .select({ userId: designSites.userId, chatId: designSites.chatId })
      .from(designSites)
      .where(
        and(eq(designSites.slug, surface), isNotNull(designSites.publishedAt))
      );
  } else return;
  if (!subject) return;
  const signed = await hmac([
    'surface',
    kind,
    surface,
    subject.userId,
    subject.chatId,
  ]);
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (pair) =>
    Number.parseInt(pair, 16)
  );
  if (
    !signed ||
    !(await crypto.subtle.verify('HMAC', signed.key, bytes, signed.encoded))
  )
    return;
  const agent = request.headers.get('user-agent')?.slice(0, 400) ?? '';
  if (/bot\b|crawler|spider|headless|preview|slurp/i.test(agent)) return;
  const day = new Date().toISOString().slice(0, 10);
  const ip =
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    '';
  const visitor = await sign([
    'visitor',
    day,
    kind,
    surface,
    subject.userId,
    ip || data.id,
    agent,
  ]);
  if (!visitor) return;
  const device = /ipad|tablet|android(?!.*mobile)/i.test(agent)
    ? 'Tablet'
    : /mobile|iphone|ipod/i.test(agent)
      ? 'Phone'
      : 'Desktop';
  const snapshot = {
    sequence: data.sequence,
    seconds: data.seconds,
    depth: data.depth,
    section: data.section,
    clicks: data.clicks,
  };
  await d
    .insert(siteEvents)
    .values({
      ...subject,
      ...snapshot,
      id: data.id,
      kind,
      surface,
      visitor,
      day,
      device,
      referrer: referrerDomain(data.referrer),
    })
    .onConflictDoUpdate({
      target: siteEvents.id,
      set: snapshot,
      setWhere: and(
        eq(siteEvents.userId, subject.userId),
        eq(siteEvents.chatId, subject.chatId),
        eq(siteEvents.kind, kind),
        eq(siteEvents.surface, surface),
        eq(siteEvents.day, day),
        eq(siteEvents.visitor, visitor),
        lt(siteEvents.sequence, data.sequence)
      ),
    });
  // Lazy global expiry, without a Worker schedule or a cross-visit browser ID.
  if (data.sequence === 0 && crypto.getRandomValues(new Uint8Array(1))[0] === 0)
    await d.delete(siteEvents).where(lt(siteEvents.day, rangeStart()));
}

export async function deleteSiteMetrics(userId: string, chatId: string) {
  await db()
    .delete(siteEvents)
    .where(and(eq(siteEvents.userId, userId), eq(siteEvents.chatId, chatId)));
}

export async function designSiteMetrics(
  userId: string,
  chatId: string,
  kind: Kind
) {
  const { plan } = await designPlanFor(userId);
  const d = db();
  const window = and(
    eq(siteEvents.userId, userId),
    eq(siteEvents.chatId, chatId),
    eq(siteEvents.kind, kind),
    gte(siteEvents.day, rangeStart())
  );
  // Daily roll-up on read: visitors cannot be linked across days or surfaces.
  const daily = d
    .select({
      day: siteEvents.day,
      views: sql<number>`count(*)::int`.as('views'),
      visitors: sql<number>`count(distinct ${siteEvents.visitor})::int`.as(
        'visitors'
      ),
      seconds: sql<number>`sum(${siteEvents.seconds})::int`.as('seconds'),
      depth: sql<number>`sum(${siteEvents.depth})::int`.as('depth'),
      section: sql<number>`max(${siteEvents.section})::int`.as('section'),
    })
    .from(siteEvents)
    .where(window)
    .groupBy(siteEvents.day)
    .as('site_daily');
  const [overview] = await d
    .select({
      views: sql<number>`coalesce(sum(${daily.views}), 0)::int`,
      visitors: sql<number>`coalesce(sum(${daily.visitors}), 0)::int`,
      time: sql<number>`coalesce(round(sum(${daily.seconds}) / nullif(sum(${daily.views}), 0)), 0)::int`,
      depth: sql<number>`coalesce(round(sum(${daily.depth}) / nullif(sum(${daily.views}), 0)), 0)::int`,
      section: sql<number>`coalesce(max(${daily.section}), 0)::int`,
    })
    .from(daily);
  const { views = 0, visitors = 0 } = overview ?? {};
  if (plan === 'free') return { views, visitors, details: null };
  const list = (
    column: typeof siteEvents.device | typeof siteEvents.referrer
  ) =>
    d
      .select({ name: column, count: sql<number>`count(*)::int` })
      .from(siteEvents)
      .where(window)
      .groupBy(column)
      .orderBy(sql`count(*) desc`, column)
      .limit(8);
  const [devices, referrers, clicks] = await Promise.all([
    list(siteEvents.device),
    list(siteEvents.referrer),
    d
      .select({
        name: sql<string>`action.key`,
        count: sql<number>`sum(action.value::int)::int`,
      })
      .from(siteEvents)
      .crossJoin(sql`lateral jsonb_each_text(${siteEvents.clicks}) as action`)
      .where(window)
      .groupBy(sql`action.key`)
      .orderBy(sql`sum(action.value::int) desc, action.key`)
      .limit(8),
  ]);
  return {
    views,
    visitors,
    details: {
      time: overview?.time ?? 0,
      depth: overview?.depth ?? 0,
      section: overview?.section ?? 0,
      devices,
      referrers,
      clicks,
    },
  };
}
