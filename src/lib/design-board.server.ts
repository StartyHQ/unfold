import { and, eq } from 'drizzle-orm';

import { designBoards } from '@/db/schema';
import { openChat } from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import {
  boardImages,
  type ImagePlacement,
  type SheetPlacement,
} from '@/lib/design-board';
import { PublicError } from '@/lib/public-error';

function ownBoard(userId: string, chatId: string) {
  return and(eq(designBoards.userId, userId), eq(designBoards.chatId, chatId));
}

export async function readBoard(userId: string, chatId: string) {
  const [board] = await db()
    .select({
      placements: designBoards.placements,
      sheet: designBoards.sheet,
      revision: designBoards.revision,
    })
    .from(designBoards)
    .where(ownBoard(userId, chatId));
  return board ?? { placements: [], sheet: null, revision: 0 };
}

export async function writeBoard(
  userId: string,
  chatId: string,
  revision: number,
  placements: ImagePlacement[],
  sheet?: SheetPlacement | null
) {
  const conflict =
    'This layout changed elsewhere. It has been refreshed; try your change again.';
  const current = await readBoard(userId, chatId);
  if (current.revision !== revision) return { conflict, board: current };
  if (revision === 0 && !placements.length && !sheet)
    return { conflict: null, board: current };

  const known = new Set(current.placements.map(({ url }) => url));
  const added = placements.filter(({ url }) => !known.has(url));
  if (added.length || (revision === 0 && sheet)) {
    const { messages } = await openChat(chatId, { userId });
    if (!messages.length)
      throw new PublicError('Open a saved design before arranging the canvas.');
    const assets = boardImages(messages);
    if (added.some(({ url }) => !assets.has(url)))
      throw new PublicError(
        'Only generated images from this design’s conversation can be placed here.'
      );
  }

  const next = {
    placements,
    sheet: sheet === undefined ? current.sheet : sheet,
    revision: revision + 1,
  };
  const result =
    revision === 0
      ? await db()
          .insert(designBoards)
          .values({ userId, chatId, ...next })
          .onConflictDoNothing()
          .returning({ revision: designBoards.revision })
      : await db()
          .update(designBoards)
          .set(next)
          .where(
            and(ownBoard(userId, chatId), eq(designBoards.revision, revision))
          )
          .returning({ revision: designBoards.revision });

  return result.length
    ? { conflict: null, board: next }
    : { conflict, board: await readBoard(userId, chatId) };
}

export async function deleteBoard(userId: string, chatId: string) {
  await db().delete(designBoards).where(ownBoard(userId, chatId));
}
