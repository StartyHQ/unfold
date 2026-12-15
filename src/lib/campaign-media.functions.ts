import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { requireUser } from '@/lib/auth.server';
import {
  campaignCards,
  campaignMediaInput,
  websiteCampaignInput,
} from '@/lib/campaign-media';
import {
  createWebsiteCampaign,
  deleteWebsiteCampaign,
  getWebsiteCampaign,
  settleCampaignMedia,
  startCampaignMedia,
} from '@/lib/campaign-media.server';

export const beginWebsiteCampaign = createServerFn({ method: 'POST' })
  .validator(websiteCampaignInput)
  .handler(async ({ data }) =>
    createWebsiteCampaign(
      (await requireUser()).id,
      data.website,
      data.confirmed
    )
  );

export const readWebsiteCampaign = createServerFn({ method: 'GET' })
  .validator(z.uuid())
  .handler(async ({ data }) =>
    getWebsiteCampaign((await requireUser()).id, data)
  );

export const removeWebsiteCampaign = createServerFn({ method: 'POST' })
  .validator(z.uuid())
  .handler(async ({ data }) =>
    deleteWebsiteCampaign((await requireUser()).id, data)
  );

export const generateCampaignMedia = createServerFn({ method: 'POST' })
  .validator(campaignMediaInput)
  .handler(async ({ data }) =>
    startCampaignMedia((await requireUser()).id, data)
  );

export const finishCampaignMedia = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: z.uuid(),
      card: z.enum(campaignCards),
      jobId: z.string().min(1).max(100),
    })
  )
  .handler(async ({ data }) =>
    settleCampaignMedia(
      (await requireUser()).id,
      data.id,
      data.card,
      data.jobId
    )
  );

export const websiteCampaignQuery = (user: string, id: string) =>
  queryOptions({
    queryKey: ['website-campaign', user, id],
    queryFn: () => readWebsiteCampaign({ data: id }),
    refetchInterval: (query) => {
      const row = query.state.data;
      return row?.scan.status === 'reading' ||
        row?.posts.some((post) => ['starting', 'running'].includes(post.status))
        ? 2000
        : false;
    },
  });

export type WebsiteCampaign = NonNullable<
  Awaited<ReturnType<typeof readWebsiteCampaign>>
>;
