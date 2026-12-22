import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { designProjects, designSchemeVersions } from '@/db/schema';
import { db } from '@/lib/db.server';
import { openChat } from '@/lib/capabilities.server';
import { designSchemes, insertDesignScheme } from '@/lib/design-schemes.server';
import { projectMetadata } from '@/lib/design-projects.server';
import { designConversationTitle, designPageId } from '@/lib/design-studio';
import { designCover, designVersions } from '@/lib/design-versions';
import {
  lookForDesign,
  lookForTheme,
  themeId,
  type DeckDraft,
  type DeckLook,
  type Slide,
} from './deck';
import { deckDocument, readDeck } from './deck-document';
import { planCompositions } from './deck-compositions';
import { PublicError } from './public-error';

const p = designProjects;
const owned = (user: string, chat: string) =>
  and(eq(p.userId, user), eq(p.chatId, chat), eq(p.kind, 'deck'));
export const outdated = () =>
  new PublicError(
    'This presentation changed in another tab. Reopen it and try again.'
  );

export async function deckProject(user: string, chat: string) {
  const [project] = await db().select().from(p).where(owned(user, chat));
  if (!project) return null;
  return {
    project,
    versions: (await designSchemes(user, chat)).filter(({ manualHtml }) =>
      Boolean(manualHtml)
    ),
  };
}

export async function requireDeck(user: string, chat: string) {
  const deck = await deckProject(user, chat);
  if (!deck) throw new PublicError('That presentation couldn’t be opened.');
  return deck;
}

export async function newDeck(
  userId: string,
  chatId: string,
  outline: DeckDraft
) {
  await db().insert(p).values({
    userId,
    chatId,
    kind: 'deck',
    title: outline.title,
    outline,
    deckEditedAt: new Date(),
  });
}

export async function updateOutline(
  user: string,
  chat: string,
  revision: number,
  outline: DeckDraft
) {
  const [saved] = await db()
    .update(p)
    .set({
      outline,
      title: sql`CASE WHEN ${p.title} = ${p.outline}->>'title' THEN ${outline.title} ELSE ${p.title} END`,
      outlineRevision: sql`${p.outlineRevision} + 1`,
      deckEditedAt: new Date(),
    })
    .where(
      and(
        owned(user, chat),
        eq(p.outlineRevision, revision),
        sql`${p.deckGeneration} is null`
      )
    )
    .returning({ revision: p.outlineRevision });
  if (!saved) throw outdated();
  return saved.revision;
}

export async function appendDeckVersion(
  user: string,
  chat: string,
  base: number | null,
  title: string,
  look: DeckLook,
  slides: Slide[],
  scheme: string,
  summary: string,
  deckChat?: Parameters<typeof insertDesignScheme>[4]
) {
  const result = await insertDesignScheme(
    user,
    chat,
    {
      anchor: 0,
      base: base === null ? 'deck' : String(base),
      scheme,
      fixesCss: '',
      automatic: false,
      manualSummary: summary,
      manualHtml: deckDocument(title, look, slides),
      manualImages: [
        ...new Set(slides.flatMap(({ image }) => (image ? [image] : []))),
      ],
    },
    base,
    deckChat
  );
  if (!result) throw outdated();
  if (!deckChat)
    await db()
      .update(p)
      .set({ deckEditedAt: new Date() })
      .where(owned(user, chat))
      .catch(console.error);
  return result;
}

export async function latestDeckHtml(user: string, chat: string) {
  const v = designSchemeVersions;
  const [row] = await db()
    .select({ html: v.manualHtml })
    .from(v)
    .where(and(eq(v.userId, user), eq(v.chatId, chat)))
    .orderBy(desc(v.id))
    .limit(1);
  return row?.html ?? null;
}

export async function updateDeckVersionHtml(
  user: string,
  chat: string,
  version: number,
  before: string,
  after: string
) {
  const v = designSchemeVersions;
  const [saved] = await db()
    .update(v)
    .set({ manualHtml: after })
    .where(
      and(
        eq(v.id, version),
        eq(v.userId, user),
        eq(v.chatId, chat),
        eq(v.manualHtml, before)
      )
    )
    .returning({ html: v.manualHtml });
  if (!saved) throw outdated();
  return saved.html;
}

export async function renameDeckTitle(
  user: string,
  chat: string,
  title: string
) {
  const [saved] = await db()
    .update(p)
    .set({ title, deckEditedAt: new Date() })
    .where(owned(user, chat))
    .returning({ title: p.title });
  if (!saved) throw outdated();
  return saved.title;
}

export async function deckLibrary(user: string) {
  const v = designSchemeVersions;
  const database = db();
  const latest = database
    .select({ html: v.manualHtml })
    .from(v)
    .where(
      and(
        eq(v.userId, p.userId),
        eq(v.chatId, p.chatId),
        isNotNull(v.manualHtml)
      )
    )
    .orderBy(desc(v.id))
    .limit(1)
    .as('latest_deck_version');
  const rows = await database
    .select({
      chat: p.chatId,
      title: p.title,
      edited: p.deckEditedAt,
      outline: p.outline,
      html: latest.html,
    })
    .from(p)
    .leftJoinLateral(latest, sql`true`)
    .where(and(eq(p.userId, user), eq(p.kind, 'deck')))
    .orderBy(sql`${p.deckEditedAt} desc nulls last`, desc(p.chatId));
  return rows.map(({ html, outline, ...row }) => {
    const deck = html && readDeck(html);
    const first = deck && deck.slides[0];
    return {
      ...row,
      count: deck ? deck.slides.length : 0,
      draftComposition:
        !first && outline?.slides?.length
          ? planCompositions(
              outline.slides,
              outline.images === 'AI images' ||
                (outline.images === 'Project images' &&
                  Boolean(outline.projectImages?.length))
            )[0]?.composition
          : undefined,
      cover:
        first && deck
          ? deckDocument(row.title, deck.look, [first], { notes: false })
          : null,
    };
  });
}

export async function sourceDesigns(user: string) {
  const metadata = await projectMetadata(user);
  const { listChats } = await import('@/lib/capabilities.server');
  const chats = await listChats('conversational_agent', { userId: user });
  return chats
    .filter(
      ({ chat, cover }) =>
        Boolean(cover && designPageId(chat)) &&
        !/:(?:deck_|design_section_)/.test(chat) &&
        metadata.get(chat)?.kind !== 'deck'
    )
    .map(({ chat, title }) => ({
      chat,
      title: metadata.get(chat)?.title || title || 'Untitled design',
    }));
}

export async function deckSource(user: string, chat: string) {
  if (
    !designPageId(chat) ||
    /:(?:deck_|design_section_)/.test(chat) ||
    (await deckProject(user, chat))
  )
    return null;
  const [{ messages, running }, versions, metadata] = await Promise.all([
    openChat(chat, { userId: user }),
    designSchemes(user, chat),
    projectMetadata(user),
  ]);
  const current = designVersions(messages, versions, Boolean(running)).at(-1);
  if (!current) return null;
  const cover = designCover(current);
  const title =
    metadata.get(chat)?.title ||
    designConversationTitle(messages) ||
    'Source design';
  return {
    title,
    html: cover.html,
    look: lookForDesign(cover.html, title),
    text: cover.html
      .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 20_000),
    images: cover.images.slice(0, 20),
  };
}

export async function resolveDeckLook(
  user: string,
  choice: string,
  preferred?: Awaited<ReturnType<typeof deckSource>>
) {
  if (choice === 'auto') {
    return (
      preferred?.look ?? { ...lookForTheme('cobalt'), name: 'Match the brief' }
    );
  }
  if (choice === 'default') {
    if (preferred) return preferred.look;
    const latest = (await sourceDesigns(user))[0];
    return (
      (latest && (await deckSource(user, latest.chat))?.look) ||
      lookForTheme('cobalt')
    );
  }
  if (choice.startsWith('design:')) {
    const source = await deckSource(user, choice.slice(7));
    if (!source)
      throw new PublicError(
        'Choose a finished design for the presentation look.'
      );
    return source.look;
  }
  if (!themeId.safeParse(choice).success)
    throw new PublicError('Choose a presentation theme.');
  return lookForTheme(choice);
}
