import { and, eq } from 'drizzle-orm';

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
import { latestDeckHtml, requireDeck } from '@/lib/decks.server';
import { publicDeck } from '@/lib/deck-document';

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

export async function deckShareOptions(userId: string, chatId: string) {
  await requireDeck(userId, chatId);
  const [row] = await db()
    .select({
      key: designShares.shareKey,
      allowDownload: designShares.allowDownload,
    })
    .from(designShares)
    .where(ownShare(userId, chatId));
  return {
    key: row?.key ?? null,
    allowDownload: row?.allowDownload ?? true,
    paid: (await designPlanFor(userId)).plan !== 'free',
  };
}

export async function saveDeckShare(
  userId: string,
  chatId: string,
  allowDownload: boolean,
  rotate: boolean
) {
  const { versions } = await requireDeck(userId, chatId);
  if (!versions.at(-1)?.manualHtml)
    throw new PublicError('Finish your slides before creating a view link.');
  const paid = (await designPlanFor(userId)).plan !== 'free';
  const [row] = await db()
    .insert(designShares)
    .values({ userId, chatId, allowDownload })
    .onConflictDoUpdate({
      target: [designShares.userId, designShares.chatId],
      set: {
        allowDownload,
        ...(rotate ? { shareKey: crypto.randomUUID() } : {}),
      },
    })
    .returning({
      key: designShares.shareKey,
      allowDownload: designShares.allowDownload,
    });
  if (!row) throw new PublicError('The link couldn’t be saved. Try again.');
  return { ...row, paid };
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
      kind: designProjects.kind,
      allowDownload: designShares.allowDownload,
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

  if (share.kind === 'deck') {
    const [html, access] = await Promise.all([
      latestDeckHtml(share.userId, share.chatId),
      designPlanFor(share.userId),
    ]);
    const title = share.title || 'Untitled presentation';
    const projection = html && publicDeck(html, title);
    if (!projection || (await readShareKey(share.userId, share.chatId)) !== key)
      return null;
    return {
      kind: 'deck' as const,
      title,
      allowDownload: share.allowDownload && access.plan !== 'free',
      html: projection,
    };
  }

  const [artboard, access] = await Promise.all([
    readArtboard(share.userId, share.chatId),
    designPlanFor(share.userId),
  ]);
  if (!artboard || (await readShareKey(share.userId, share.chatId)) !== key)
    return null;
  return {
    kind: 'design' as const,
    title: share.title || artboard.title || 'Shared design',
    cover: artboard.cover,
    scrollLocked: access.plan === 'free',
  };
}
