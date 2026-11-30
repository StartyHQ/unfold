import { and, eq } from 'drizzle-orm';

import { designProjects } from '@/db/schema';
import { db } from '@/lib/db.server';

export async function projectTitles(userId: string) {
  const rows = await db()
    .select({ chat: designProjects.chatId, title: designProjects.title })
    .from(designProjects)
    .where(eq(designProjects.userId, userId));
  return new Map(rows.map(({ chat, title }) => [chat, title]));
}

export async function saveProjectTitle(
  userId: string,
  chatId: string,
  title: string
) {
  await db()
    .insert(designProjects)
    .values({ userId, chatId, title })
    .onConflictDoUpdate({
      target: [designProjects.userId, designProjects.chatId],
      set: { title },
    });
  return { title };
}

export async function deleteProjectTitle(userId: string, chatId: string) {
  await db()
    .delete(designProjects)
    .where(
      and(eq(designProjects.userId, userId), eq(designProjects.chatId, chatId))
    );
}
