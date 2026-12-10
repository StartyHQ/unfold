import { and, eq, isNotNull } from 'drizzle-orm';
import { parseHTML } from 'linkedom';
import { parse, serialize } from 'parse5';
import { designSites } from '@/db/schema';
import { openChat } from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { designSchemes } from '@/lib/design-schemes.server';
import { pinSiteImage } from '@/lib/design-site-images.server';
import type { PublishSiteInput } from '@/lib/design-sites';
import { designVersions } from '@/lib/design-versions';
import { PublicError } from '@/lib/public-error';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
} from '@/lib/static-design-document';

const status = {
  slug: designSites.slug,
  revision: designSites.revision,
  title: designSites.title,
  description: designSites.description,
  noindex: designSites.noindex,
  publishedAt: designSites.publishedAt,
};

function ownSite(userId: string, chat: string) {
  return and(eq(designSites.userId, userId), eq(designSites.chatId, chat));
}

export async function siteStatus(userId: string, chat: string) {
  const [row] = await db()
    .select(status)
    .from(designSites)
    .where(ownSite(userId, chat));
  return row ?? null;
}

function changed() {
  return new PublicError(
    'This site changed in another tab. Close and reopen Publish, then try again.'
  );
}

async function savedArtboard(userId: string, chat: string) {
  const [thread, schemes] = await Promise.all([
    openChat(chat, { userId }),
    designSchemes(userId, chat),
  ]);
  if (thread.running)
    throw new PublicError(
      'Wait for the current design to finish before publishing.'
    );
  const version = designVersions(thread.messages, schemes).at(-1);
  if (!version)
    throw new PublicError('Finish and save a design before publishing.');
  return version;
}

export async function publishSite(userId: string, data: PublishSiteInput) {
  const d = db();
  const [current] = await d
    .select({ ...status, images: designSites.images })
    .from(designSites)
    .where(ownSite(userId, data.chat));
  if ((current?.revision ?? null) !== data.revision) throw changed();
  if (current && current.slug !== data.slug)
    throw new PublicError('Keep the address you first published at.');
  if (!current) {
    const [claimed] = await d
      .select({ slug: designSites.slug })
      .from(designSites)
      .where(eq(designSites.slug, data.slug));
    if (claimed)
      throw new PublicError(
        'That address is already taken. Choose a different one.'
      );
  }
  const latest = await savedArtboard(userId, data.chat);
  if (latest.html.length > 512_000)
    throw new PublicError('This design is too large to publish.');
  // Normalize as HTML before replaying selectors with the same renderer used
  // by the workspace. This parser never runs or loads anything in the design.
  const { document: dom } = parseHTML(
    '<html><head></head><body></body></html>'
  );
  const { input } = prepareDesignImages(
    serialize(parse(latest.html)),
    latest.edits,
    latest.images,
    undefined,
    dom
  );
  const sources = designImageReferences(input).filter((url) =>
    latest.images.has(url)
  );
  if (sources.length > 24)
    throw new PublicError('A published design can have up to 24 images.');
  const images = [];
  for (const source of sources) {
    images.push(
      current?.images.find((image) => image.source === source) ??
        (await pinSiteImage(source, userId))
    );
  }
  const html = staticDesignDocument(input, new Map(), false, {
    dom,
    title: data.title,
    urls: new Map(images.map(({ source, url }) => [source, url])),
  });
  // Don't replace a live site if the draft changed while its images were copying.
  const stillLatest = await savedArtboard(userId, data.chat);
  if (stillLatest.id !== latest.id || stillLatest.html !== latest.html)
    throw new PublicError(
      'A newer design was saved. Try again to publish that version.'
    );
  const values = {
    slug: data.slug,
    title: data.title,
    description: data.description,
    noindex: data.noindex,
    html,
    version: latest.id,
    images,
    revision: crypto.randomUUID(),
    publishedAt: new Date(),
  };
  if (current) {
    const [row] = await d
      .update(designSites)
      .set(values)
      .where(
        and(
          ownSite(userId, data.chat),
          eq(designSites.revision, current.revision)
        )
      )
      .returning(status);
    if (!row) throw changed();
    return row;
  }
  const [row] = await d
    .insert(designSites)
    .values({ userId, chatId: data.chat, ...values })
    .onConflictDoNothing()
    .returning(status);
  if (!row)
    throw new PublicError(
      'That address is already taken, or the site changed. Reopen Publish and try again.'
    );
  return row;
}

export async function unpublishSite(
  userId: string,
  chat: string,
  revision: string
) {
  const [row] = await db()
    .update(designSites)
    .set({ html: null, publishedAt: null, revision: crypto.randomUUID() })
    .where(
      and(
        ownSite(userId, chat),
        eq(designSites.revision, revision),
        isNotNull(designSites.publishedAt)
      )
    )
    .returning(status);
  if (!row) throw changed();
  return row;
}

export async function removeDesignSite(userId: string, chat: string) {
  await db().delete(designSites).where(ownSite(userId, chat));
}

export async function publicSite(slug: string) {
  const [site] = await db()
    .select({
      title: designSites.title,
      userId: designSites.userId,
      chatId: designSites.chatId,
      description: designSites.description,
      noindex: designSites.noindex,
      html: designSites.html,
      images: designSites.images,
    })
    .from(designSites)
    .where(and(eq(designSites.slug, slug), isNotNull(designSites.publishedAt)));
  return site ?? null;
}

export async function indexableSiteSlugs() {
  const rows = await db()
    .select({ slug: designSites.slug })
    .from(designSites)
    .where(
      and(isNotNull(designSites.publishedAt), eq(designSites.noindex, false))
    )
    .orderBy(designSites.slug)
    .limit(49_999);
  return rows.map(({ slug }) => slug);
}
