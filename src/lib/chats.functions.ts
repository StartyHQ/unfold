import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireUser } from '@/lib/auth.server';
import {
  deleteChat,
  listChats,
  openChat,
  stopAgentTurn,
} from '@/lib/capabilities.server';
import { deleteBoard } from '@/lib/design-board.server';
import {
  deleteProjectTitle,
  projectMetadata,
  saveProjectTitle,
} from '@/lib/design-projects.server';
import { disableDesignShare } from '@/lib/design-shares.server';
import {
  allDesignSchemes,
  deleteDesignSchemes,
} from '@/lib/design-schemes.server';
import { designPageId } from '@/lib/design-studio';
import { deleteProjectTheme } from '@/lib/design-themes.server';
import { designCover, designVersions } from '@/lib/design-versions';
import { PublicError } from '@/lib/public-error';

// The signed-in person's chats with an AI agent (<AgentChat> uses these): theirs only, from the session.
const agent = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
const chat = z.string().regex(/^[a-z][a-z0-9_]{0,63}:[A-Za-z0-9_-]{1,64}$/);

export const myChats = createServerFn({ method: 'GET' })
  .validator(z.object({ agent }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const all = (await listChats(data.agent, { userId: user.id })).filter(
      ({ chat }) =>
        !/^(?:conversational_agent:)?(?:design_section|deck_outline|deck_generate|deck_revision)_[a-z0-9-]+$/.test(
          chat
        )
    );
    if (data.agent !== 'conversational_agent') return all;
    const [schemes, metadata] = await Promise.all([
      allDesignSchemes(user.id),
      projectMetadata(user.id),
    ]);
    // Older conversations can predate the metadata row; they are all designs.
    const chats = all
      .filter(({ chat }) => metadata.get(chat)?.kind !== 'deck')
      .map((project) => ({
        ...project,
        title: metadata.get(project.chat)?.title ?? project.title,
      }));
    for (let offset = 0; offset < chats.length; offset += 8) {
      await Promise.all(
        chats.slice(offset, offset + 8).map(async (project) => {
          const recipes = schemes.get(project.chat);
          if (!recipes?.length || !project.cover) return;
          const { messages, running } = await openChat(project.chat, {
            userId: user.id,
          });
          const latest = designVersions(messages, recipes, Boolean(running)).at(
            -1
          );
          if (latest) project.cover = designCover(latest);
        })
      );
    }
    return chats;
  });

export const myChat = createServerFn({ method: 'GET' })
  .validator(z.object({ chat }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const found = await openChat(data.chat, { userId: user.id });
    // Shown, never sent back as is: each argument as text, so the answer is plain data.
    const approval = found.approval && {
      runId: found.approval.runId,
      actions: found.approval.actions.map((a) => ({
        id: a.id,
        tool: a.tool,
        args: Object.fromEntries(
          Object.entries(a.args).map(([k, v]) => [
            k,
            typeof v === 'string' ? v : JSON.stringify(v),
          ])
        ),
      })),
    };
    return { messages: found.messages, approval, running: found.running };
  });

export const forgetChat = createServerFn({ method: 'POST' })
  .validator(z.object({ chat }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    await deleteChat(data.chat, { userId: user.id });
    if (designPageId(data.chat))
      await Promise.all([
        deleteBoard(user.id, data.chat),
        deleteProjectTitle(user.id, data.chat),
        disableDesignShare(user.id, data.chat),
        deleteDesignSchemes(user.id, data.chat),
        deleteProjectTheme(user.id, data.chat),
      ]);
    return { deleted: true };
  });

export const renameDesignProject = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      chat: chat.refine((id) => Boolean(designPageId(id))),
      title: z.string().trim().min(1).max(80),
    })
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    const found = await openChat(data.chat, { userId: user.id });
    if (!found.messages.length)
      throw new PublicError('This project could not be opened.');
    return saveProjectTitle(user.id, data.chat, data.title);
  });

// Stop: ends the turn on the service (closing the page no longer does), keeping what it wrote.
export const stopChatTurn = createServerFn({ method: 'POST' })
  .validator(z.object({ chat, runId: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    await stopAgentTurn(data.runId, { userId: user.id, session: data.chat });
    return { stopped: true };
  });
