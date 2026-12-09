import { and, eq, inArray } from 'drizzle-orm';

import { designProjectThemes as table } from '@/db/schema';
import type { ThemeLook } from '@/lib/color-schemes';
import { db } from '@/lib/db.server';

const defaultKey = '*';
export type DesignTheme = { scheme: string } & ThemeLook;

export async function readDesignThemes(userId: string, chat?: string) {
  const rows = await db()
    .select({
      chatId: table.chatId,
      scheme: table.scheme,
      fonts: table.fonts,
      surfaces: table.surfaces,
      since: table.since,
    })
    .from(table)
    .where(
      and(
        eq(table.userId, userId),
        inArray(table.chatId, chat ? [chat, defaultKey] : [defaultKey])
      )
    );
  const look = (key: string) => {
    const row = rows.find(({ chatId }) => chatId === key);
    return row
      ? {
          scheme: row.scheme,
          fonts: row.fonts,
          surfaces: row.surfaces,
          since: row.since,
        }
      : null;
  };
  return { project: chat ? look(chat) : null, default: look(defaultKey) };
}

export async function deleteProjectTheme(userId: string, chat: string) {
  await db()
    .delete(table)
    .where(and(eq(table.userId, userId), eq(table.chatId, chat)));
}

export async function saveProjectTheme(
  userId: string,
  chat: string,
  theme: DesignTheme,
  since: number
) {
  await db()
    .insert(table)
    .values({ userId, chatId: chat, ...theme, since })
    .onConflictDoUpdate({
      target: [table.userId, table.chatId],
      set: {
        scheme: theme.scheme,
        fonts: theme.fonts,
        surfaces: theme.surfaces,
        since,
      },
    });
}

export async function inheritDesignTheme(
  userId: string,
  chat: string,
  theme: DesignTheme
) {
  await db()
    .insert(table)
    .values({
      userId,
      chatId: chat,
      scheme: theme.scheme,
      fonts: theme.fonts,
      surfaces: theme.surfaces,
      since: 0,
    })
    .onConflictDoNothing();
}

export function saveDefaultTheme(userId: string, theme: DesignTheme | null) {
  return theme
    ? saveProjectTheme(userId, defaultKey, theme, 0)
    : deleteProjectTheme(userId, defaultKey);
}
