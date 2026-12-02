import { and, eq } from 'drizzle-orm';

import { designProjects, designShares } from '@/db/schema';
import { openChat } from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { designImageUrls } from '@/lib/design-image';
import { designPlanFor } from '@/lib/design-plans.server';
import {
  completeDesignReply,
  designConversationTitle,
  designImagePlacements,
  htmlDesignOf,
  isDesignImageReply,
} from '@/lib/design-studio';
import { PublicError } from '@/lib/public-error';

async function readArtboard(userId: string, chatId: string) {
  const { messages, running } = await openChat(chatId, { userId });
  const images = new Set<string>();
  const assistants = [];
  type Viewport = 'desktop' | 'mobile';
  let viewport: Viewport = 'desktop';
  let cover:
    | {
        html: string;
        viewport: Viewport;
        edits: {
          placements: ReturnType<typeof designImagePlacements>;
          images: string[];
        }[];
      }
    | undefined;
  for (const [index, message] of messages.entries()) {
    if (message.role === 'user') {
      if (message.content.startsWith('Target viewport: mobile.'))
        viewport = 'mobile';
      if (message.content.startsWith('Target viewport: desktop.'))
        viewport = 'desktop';
      continue;
    }
    if (
      !completeDesignReply(message) ||
      (running && index === messages.length - 1)
    )
      continue;
    assistants.push(message);
    const newImages = designImageUrls(message.files);
    for (const url of newImages) images.add(url);
    if (isDesignImageReply(message.content) && cover) {
      cover.edits.push({
        placements: designImagePlacements(message.content),
        images: newImages,
      });
      continue;
    }
    const html = htmlDesignOf(message.content);
    if (html) cover = { html, viewport, edits: [] };
  }
  if (!cover) return null;
  return {
    title: designConversationTitle(assistants),
    cover: {
      ...cover,
      images: [...images].filter(
        (url) =>
          cover.html.includes(url) ||
          cover.html.includes(url.replaceAll('&', '&amp;')) ||
          cover.edits.some(({ placements }) =>
            placements.some((item) => item.url === url)
          )
      ),
    },
  };
}

function ownShare(userId: string, chatId: string) {
  return and(eq(designShares.userId, userId), eq(designShares.chatId, chatId));
}

export async function readShareKey(userId: string, chatId: string) {
  const [row] = await db()
    .select({ key: designShares.shareKey })
    .from(designShares)
    .where(ownShare(userId, chatId));
  return row?.key ?? null;
}

export async function enableDesignShare(userId: string, chatId: string) {
  if (!(await readArtboard(userId, chatId)))
    throw new PublicError('Finish a design before creating a view link.');
  const [created] = await db()
    .insert(designShares)
    .values({ userId, chatId })
    .onConflictDoNothing({ target: [designShares.userId, designShares.chatId] })
    .returning({ key: designShares.shareKey });
  const key = created?.key ?? (await readShareKey(userId, chatId));
  if (!key) throw new PublicError('The link couldn’t be created. Try again.');
  return { key, created: Boolean(created) };
}

export async function disableDesignShare(userId: string, chatId: string) {
  await db().delete(designShares).where(ownShare(userId, chatId));
}

export async function getSharedArtboard(key: string) {
  const [share] = await db()
    .select({
      userId: designShares.userId,
      chatId: designShares.chatId,
      title: designProjects.title,
    })
    .from(designShares)
    .leftJoin(
      designProjects,
      and(
        eq(designProjects.userId, designShares.userId),
        eq(designProjects.chatId, designShares.chatId)
      )
    )
    .where(eq(designShares.shareKey, key));
  if (!share) return null;

  const [artboard, access] = await Promise.all([
    readArtboard(share.userId, share.chatId),
    designPlanFor(share.userId),
  ]);
  if (!artboard || (await readShareKey(share.userId, share.chatId)) !== key)
    return null;
  return {
    title: share.title || artboard.title || 'Shared design',
    cover: artboard.cover,
    scrollLocked: access.plan === 'free',
  };
}
