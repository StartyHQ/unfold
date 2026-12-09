import { and, asc, eq } from 'drizzle-orm';

import { designSchemeVersions as table } from '@/db/schema';
import { db } from '@/lib/db.server';
import type { SchemeRevision } from '@/lib/design-versions';

const projection = {
  id: table.id,
  anchor: table.anchor,
  base: table.base,
  scheme: table.scheme,
  fixesCss: table.fixesCss,
  fonts: table.fonts,
  surfaces: table.surfaces,
};

function own(userId: string, chatId: string) {
  return and(eq(table.userId, userId), eq(table.chatId, chatId));
}

export function designSchemes(userId: string, chatId: string) {
  return db()
    .select(projection)
    .from(table)
    .where(own(userId, chatId))
    .orderBy(asc(table.id));
}

export async function allDesignSchemes(userId: string) {
  const rows = await db()
    .select({ ...projection, chatId: table.chatId })
    .from(table)
    .where(eq(table.userId, userId))
    .orderBy(asc(table.id));
  const grouped = new Map<string, SchemeRevision[]>();
  for (const { chatId, ...recipe } of rows) {
    const recipes = grouped.get(chatId) ?? [];
    recipes.push(recipe);
    grouped.set(chatId, recipes);
  }
  return grouped;
}

export async function insertDesignScheme(
  userId: string,
  chatId: string,
  recipe: Omit<SchemeRevision, 'id'> & { automatic: boolean }
) {
  const [saved] = await db()
    .insert(table)
    .values({ userId, chatId, ...recipe })
    .onConflictDoNothing()
    .returning(projection);
  return saved;
}

export async function deleteDesignSchemes(userId: string, chatId: string) {
  await db().delete(table).where(own(userId, chatId));
}
