import { and, asc, desc, eq, sql } from 'drizzle-orm';

import {
  designEditImageJobs,
  designSchemeVersions as table,
} from '@/db/schema';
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
  manualHtml: table.manualHtml,
  manualSummary: table.manualSummary,
  manualImages: table.manualImages,
};

function own(userId: string, chatId: string) {
  return and(eq(table.userId, userId), eq(table.chatId, chatId));
}

function lockProject(userId: string, chatId: string) {
  return sql`select pg_advisory_xact_lock(hashtextextended(${`${userId}:${chatId}`}, 0))`;
}

function unchangedHead(
  d: ReturnType<typeof db>,
  userId: string,
  chatId: string,
  head: number | null
) {
  const newest = d
    .select({ id: table.id })
    .from(table)
    .where(own(userId, chatId))
    .orderBy(desc(table.id))
    .limit(1);
  return sql`(${newest}) is not distinct from ${head}::integer`;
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
  recipe: Omit<SchemeRevision, 'id'> & { automatic: boolean },
  head: number | null
) {
  const d = db();
  // The lock and the write are separate statements in one transaction. The
  // write reads the head after a competing save/undo has released the lock.
  // Hand edits share this sequence with themes and restores, so all three
  // version kinds agree on what the newest saved version is.
  const [, [saved]] = await d.batch([
    d.execute(lockProject(userId, chatId)),
    d
      .insert(table)
      .select(
        sql`
          overriding system value
          select nextval(pg_get_serial_sequence('design_scheme_versions', 'id'))::integer,
            ${userId}::uuid, ${chatId}::text, ${recipe.anchor}::integer,
            ${recipe.base}::text, ${recipe.scheme}::text, ${recipe.fixesCss}::text,
            ${recipe.fonts ?? false}::boolean, ${recipe.surfaces ?? false}::boolean,
            ${recipe.automatic}::boolean, ${recipe.manualHtml ?? null}::text,
            ${recipe.manualSummary ?? null}::text,
            ${recipe.manualImages ? JSON.stringify(recipe.manualImages) : null}::jsonb
          where ${unchangedHead(d, userId, chatId, head)}
        `
      )
      .onConflictDoNothing()
      .returning(projection),
  ]);
  return saved;
}

export async function deleteDesignSchemeRow(
  userId: string,
  chatId: string,
  id: number
) {
  const d = db();
  const [, rows] = await d.batch([
    d.execute(lockProject(userId, chatId)),
    d
      .delete(table)
      .where(
        and(
          own(userId, chatId),
          eq(table.id, id),
          eq(table.automatic, false),
          unchangedHead(d, userId, chatId, id)
        )
      )
      .returning({ id: table.id }),
  ]);
  return rows.length > 0;
}

export async function deleteDesignSchemes(userId: string, chatId: string) {
  const d = db();
  await d.batch([
    d.delete(table).where(own(userId, chatId)),
    d
      .delete(designEditImageJobs)
      .where(
        and(
          eq(designEditImageJobs.userId, userId),
          eq(designEditImageJobs.chatId, chatId)
        )
      ),
  ]);
}
