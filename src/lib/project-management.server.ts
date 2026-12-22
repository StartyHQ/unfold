import { and, eq, type SQLWrapper } from 'drizzle-orm';
import {
  campaigns,
  designBoards,
  designEditImageJobs,
  designProjects,
  designProjectThemes,
  designSchemeVersions,
  designShares,
  websiteCampaigns,
} from '@/db/schema';
import { deleteCampaign } from '@/lib/campaigns.server';
import { deleteIdeaCampaign } from '@/lib/campaign-idea-media.server';
import { deleteWebsiteCampaign } from '@/lib/campaign-media.server';
import { deleteChat, openChat } from '@/lib/capabilities.server';
import { db } from '@/lib/db.server';
import { renameDeckTitle, requireDeck } from '@/lib/decks.server';
import { saveProjectTitle, studioProject } from '@/lib/design-projects.server';
import { PublicError } from '@/lib/public-error';

type Project = {
  id: string;
  kind: 'designs' | 'presentations' | 'website' | 'legacy';
};

const missing = () => new PublicError('That project couldn’t be opened.');
const owns = (
  table: { userId: SQLWrapper; chatId: SQLWrapper },
  user: string,
  id: string
) => and(eq(table.userId, user), eq(table.chatId, id));

async function checkDesign(user: string, id: string) {
  const project = await studioProject(user, id);
  if (project?.kind === 'deck') throw missing();
  const chat = await openChat(id, { userId: user });
  if (!project && !chat.messages.length && !chat.running) throw missing();
  if (chat.running) return chat.running;
  return null;
}

export async function renameProject(
  user: string,
  project: Project,
  title: string
) {
  const { id, kind } = project;
  if (kind === 'presentations') return renameDeckTitle(user, id, title);
  if (kind === 'designs') {
    await checkDesign(user, id);
    return (await saveProjectTitle(user, id, title)).title;
  }
  const table = kind === 'website' ? websiteCampaigns : campaigns;
  const [row] = await db()
    .update(table)
    .set({ title })
    .where(and(eq(table.id, id), eq(table.userId, user)))
    .returning({ id: table.id });
  if (!row) throw missing();
  return title;
}

export async function deleteProject(user: string, { id, kind }: Project) {
  if (kind === 'website') {
    const [row] = await db()
      .select({ board: websiteCampaigns.ideaBoard })
      .from(websiteCampaigns)
      .where(
        and(eq(websiteCampaigns.id, id), eq(websiteCampaigns.userId, user))
      );
    if (!row) throw missing();
    return row.board
      ? deleteIdeaCampaign(user, id)
      : deleteWebsiteCampaign(user, id);
  }
  if (kind === 'legacy') {
    await deleteCampaign(user, id);
    return;
  }
  if (kind === 'designs') {
    if (await checkDesign(user, id))
      throw new PublicError(
        'Stop the active reply before deleting this design.'
      );
    await deleteChat(id, { userId: user });
  } else {
    const { project } = await requireDeck(user, id);
    if (project.deckGeneration)
      throw new PublicError(
        'Stop making slides before deleting this presentation.'
      );
  }
  const database = db();
  await database.batch([
    database.delete(designShares).where(owns(designShares, user, id)),
    database
      .delete(designSchemeVersions)
      .where(owns(designSchemeVersions, user, id)),
    database.delete(designBoards).where(owns(designBoards, user, id)),
    database
      .delete(designProjectThemes)
      .where(owns(designProjectThemes, user, id)),
    database
      .delete(designEditImageJobs)
      .where(owns(designEditImageJobs, user, id)),
    database.delete(designProjects).where(owns(designProjects, user, id)),
  ]);
}
