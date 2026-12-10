import { and, eq } from 'drizzle-orm';
import { getRequest } from '@tanstack/react-start/server';

import { designProjects, designShares } from '@/db/schema';
import { openChat } from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { designPlanFor } from '@/lib/design-plans.server';
import { designSchemes } from '@/lib/design-schemes.server';
import {
  completeDesignReply,
  designConversationTitle,
} from '@/lib/design-studio';
import { designCover, designVersions } from '@/lib/design-versions';
import { PublicError } from '@/lib/public-error';
import { metricsGrant } from '@/lib/site-metrics.server';

async function readArtboard(userId: string, chatId: string) {
  const [{ messages, running }, recipes] = await Promise.all([
    openChat(chatId, { userId }),
    designSchemes(userId, chatId),
  ]);
  const latest = designVersions(messages, recipes, Boolean(running)).at(-1);
  if (!latest) return null;
  return {
    title: designConversationTitle(messages.filter(completeDesignReply)),
    cover: designCover(latest),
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
    metric: await metricsGrant(getRequest(), 'share', key, share).catch(
      () => null
    ),
  };
}
