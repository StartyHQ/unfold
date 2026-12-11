import { and, asc, desc, eq, sql } from 'drizzle-orm';

import {
  designEditImageJobs,
  designCreditUsage,
  designProjects,
  designSchemeVersions as table,
} from '@/db/schema';
import { db } from '@/lib/db.server';
import type { SchemeRevision } from '@/lib/design-versions';
import type { DeckDraft } from '@/lib/deck';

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
  head: number | null,
  deckChat?: {
    outline: DeckDraft;
    revision: number;
    completion?: {
      id: string;
      sequence: number;
      pool: string;
      month: string;
      refund: number;
    };
  }
) {
  const d = db();
  const deckProject = designProjects;
  const deckGuard = deckChat
    ? and(
        eq(deckProject.userId, userId),
        eq(deckProject.chatId, chatId),
        eq(deckProject.kind, 'deck'),
        eq(deckProject.outlineRevision, deckChat.revision),
        deckChat.completion
          ? sql`${deckProject.deckGeneration}->>'id' = ${deckChat.completion.id} and ${deckProject.deckGeneration}->>'sequence' = ${String(deckChat.completion.sequence)}`
          : sql`${deckProject.deckGeneration} is null`
      )
    : undefined;
  // The lock and the write are separate statements in one transaction. The
  // write reads the head after a competing save/undo has released the lock.
  // Hand edits share this sequence with themes and restores, so all three
  // version kinds agree on what the newest saved version is.
  const insert = d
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
          ${deckGuard ? sql`and exists (select 1 from ${deckProject} where ${deckGuard} for update)` : sql``}
        `
    )
    .onConflictDoNothing();
  if (deckChat && deckGuard) {
    // Use the statement itself: interpolating the builder adds another pair of
    // parentheses, which Postgres does not allow around a data-changing CTE.
    const insertStatement = insert.returning({ id: table.id }).getSQL();
    const [, saved] = await d.batch([
      d.execute(lockProject(userId, chatId)),
      d.execute<{ id: number }>(sql`
        with saved as (${insertStatement}),
        logged as (
          update ${deckProject}
          set outline = ${JSON.stringify(deckChat.outline)}::jsonb,
              ${head === null ? sql`title = ${deckChat.outline.title},` : sql``}
              ${deckChat.completion ? sql`deck_generation = null,` : sql``}
              outline_revision = outline_revision + 1,
              deck_edited_at = now()
          where ${deckGuard} and exists (select 1 from saved)
          returning 1
        )${
          deckChat.completion
            ? sql`, refunded as (
          update ${designCreditUsage}
          set spent = spent - ${deckChat.completion.refund}
          where user_id = ${deckChat.completion.pool} and month = ${deckChat.completion.month}
            and exists (select 1 from logged)
          returning 1
        )`
            : sql``
        }
        select saved.id from saved, logged
      `),
    ]);
    const row = saved.rows[0];
    return row
      ? {
          anchor: recipe.anchor,
          base: recipe.base,
          scheme: recipe.scheme,
          fixesCss: recipe.fixesCss,
          id: row.id,
          fonts: recipe.fonts ?? false,
          surfaces: recipe.surfaces ?? false,
          manualHtml: recipe.manualHtml ?? null,
          manualSummary: recipe.manualSummary ?? null,
          manualImages: recipe.manualImages ?? null,
        }
      : undefined;
  }
  const [, [saved]] = await d.batch([
    d.execute(lockProject(userId, chatId)),
    insert.returning(projection),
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
