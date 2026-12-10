import { and, asc, eq } from 'drizzle-orm';

import { designProjects, studioPreferences } from '@/db/schema';
import { db } from '@/lib/db.server';
import type { ProjectKind, StudioProduct } from '@/lib/products';

export async function projectTitles(userId: string) {
  return new Map(
    Array.from(await projectMetadata(userId), ([chat, { title }]) => [
      chat,
      title,
    ])
  );
}

export async function projectMetadata(userId: string) {
  const rows = await db()
    .select({
      chat: designProjects.chatId,
      title: designProjects.title,
      kind: designProjects.kind,
    })
    .from(designProjects)
    .where(eq(designProjects.userId, userId));
  return new Map(rows.map(({ chat, title, kind }) => [chat, { title, kind }]));
}

export async function studioProject(userId: string, chatId: string) {
  const [row] = await db()
    .select({ title: designProjects.title, kind: designProjects.kind })
    .from(designProjects)
    .where(
      and(eq(designProjects.userId, userId), eq(designProjects.chatId, chatId))
    );
  return row ?? null;
}

export async function listProjectsOfKind(userId: string, kind: ProjectKind) {
  return db()
    .select({ chat: designProjects.chatId, title: designProjects.title })
    .from(designProjects)
    .where(
      and(eq(designProjects.userId, userId), eq(designProjects.kind, kind))
    )
    .orderBy(asc(designProjects.title), asc(designProjects.chatId));
}

export async function registerDesignProject(
  userId: string,
  chatId: string,
  kind: ProjectKind
) {
  // Keep automatic titles in use until the owner renames the project.
  await db()
    .insert(designProjects)
    .values({ userId, chatId, kind, title: '' })
    .onConflictDoNothing();
}

export async function lastStudioProduct(userId: string) {
  const [row] = await db()
    .select({ product: studioPreferences.lastProduct })
    .from(studioPreferences)
    .where(eq(studioPreferences.userId, userId));
  return row?.product ?? 'designs';
}

export async function saveStudioProduct(
  userId: string,
  product: StudioProduct['id']
) {
  await db()
    .insert(studioPreferences)
    .values({ userId, lastProduct: product })
    .onConflictDoUpdate({
      target: studioPreferences.userId,
      set: { lastProduct: product },
    });
  return product;
}

export async function saveProjectTitle(
  userId: string,
  chatId: string,
  title: string
) {
  await db()
    .insert(designProjects)
    .values({ userId, chatId, title, kind: 'design' })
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
