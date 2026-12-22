import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth.server';
import {
  campaignArtwork,
  deleteIdeaCampaign,
  settleIdeaMedia,
  startIdeaMedia,
} from './campaign-idea-media.server';
import {
  formats,
  ideaActionInput,
  ideaStartInput,
  kitInput,
  platformDraftInput,
  platformIds,
} from './campaign-ideas';
import {
  actOnCampaignIdeas,
  campaignPlatformDraft,
  changeIdea,
  createIdeaCampaign,
  readIdeaBoard,
  saveIdeaKit,
} from './campaign-ideas.server';

export const beginIdeaCampaign = createServerFn({ method: 'POST' })
  .validator(ideaStartInput)
  .handler(async ({ data }) =>
    createIdeaCampaign((await requireUser()).id, data)
  );

export const getIdeaCampaign = createServerFn({ method: 'GET' })
  .validator(z.uuid())
  .handler(async ({ data }) => {
    const { id } = await requireUser();
    const row = await readIdeaBoard(id, data);
    return row ? { ...row, media: await campaignArtwork(id, data) } : null;
  });

export const sendIdeaAction = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.uuid(), action: ideaActionInput }))
  .handler(async ({ data }) =>
    actOnCampaignIdeas((await requireUser()).id, data.id, data.action)
  );

export const updateIdeaKit = createServerFn({ method: 'POST' })
  .validator(z.object({ id: z.uuid(), kit: kitInput }))
  .handler(async ({ data }) =>
    saveIdeaKit((await requireUser()).id, data.id, data.kit)
  );

export const saveCampaignPlatformDraft = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.uuid(),
      ideaId: z.uuid(),
      platform: z.enum(platformIds),
      edit: platformDraftInput.optional(),
    })
  )
  .handler(async ({ data }) =>
    campaignPlatformDraft(
      (await requireUser()).id,
      data.id,
      data.ideaId,
      data.platform,
      data.edit
    )
  );

export const updateCampaignIdea = createServerFn({ method: 'POST' })
  .validator(
    z
      .object({
        id: z.uuid(),
        ideaId: z.uuid(),
        prompt: z.string().trim().min(1).max(1800).optional(),
        dismiss: z.literal(true).optional(),
        undo: z.literal(true).optional(),
      })
      .refine(
        ({ prompt, dismiss, undo }) =>
          [prompt, dismiss, undo].filter(Boolean).length === 1
      )
  )
  .handler(async ({ data }) =>
    changeIdea((await requireUser()).id, data.id, data.ideaId, data)
  );

export const generateIdeaMedia = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.uuid(),
      ideaId: z.uuid(),
      platform: z.enum(platformIds).optional(),
      format: z.enum(
        Object.keys(formats) as [
          keyof typeof formats,
          ...(keyof typeof formats)[],
        ]
      ),
    })
  )
  .handler(async ({ data }) =>
    startIdeaMedia(
      (await requireUser()).id,
      data.id,
      data.ideaId,
      data.format,
      data.platform
    )
  );

export const finishIdeaMedia = createServerFn({ method: 'POST' })
  .validator(z.uuid())
  .handler(async ({ data }) => settleIdeaMedia((await requireUser()).id, data));

export const removeIdeaCampaign = createServerFn({ method: 'POST' })
  .validator(z.uuid())
  .handler(async ({ data }) =>
    deleteIdeaCampaign((await requireUser()).id, data)
  );

export const ideaCampaignQuery = (user: string, id: string) =>
  queryOptions({
    queryKey: ['campaign-ideas', user, id],
    queryFn: () => getIdeaCampaign({ data: id }),
    refetchInterval: ({ state }) => {
      const row = state.data;
      return row &&
        (['reading', 'searching', 'profiling', 'writing'].includes(
          row.board.step
        ) ||
          row.media.some((item) => item.status === 'starting'))
        ? 1500
        : false;
    },
    refetchIntervalInBackground: true,
  });

export type IdeaCampaign = NonNullable<
  Awaited<ReturnType<typeof getIdeaCampaign>>
>;
