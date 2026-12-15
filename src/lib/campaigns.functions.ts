import { queryOptions } from '@tanstack/react-query';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth.server';
import {
  brandColour,
  brandKitSchema,
  brandPlatforms,
  scanning,
} from '@/lib/brand-kit';
import { startCampaignPosts } from '@/lib/campaign-posts.server';
import { websiteCampaignLibrary } from '@/lib/campaign-media.server';
import {
  addBrandImage,
  beginBrandScan,
  campaignLibrary,
  deleteCampaign,
  editBrandInChat,
  importCampaign,
  manualCampaign,
  ownCampaign,
  retryBrandScan,
  saveBrandKit,
} from '@/lib/campaigns.server';
import { PublicError } from '@/lib/public-error';

const platforms = z.array(z.enum(brandPlatforms)).max(5);
const campaignId = z.uuid();
const file = z.string().regex(/^file_[A-Za-z0-9_-]{22}$/);
const revision = z.number().int().min(0);
export const listCampaigns = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { id } = await requireUser();
    const [sites, legacy] = await Promise.all([
      websiteCampaignLibrary(id),
      campaignLibrary(id),
    ]);
    return [
      ...sites,
      ...legacy.map((row) => ({ ...row, type: 'legacy' as const })),
    ].sort((a, b) => +b.edited - +a.edited);
  }
);
export const readCampaign = createServerFn({ method: 'GET' })
  .validator(campaignId)
  .handler(async ({ data }) => ownCampaign((await requireUser()).id, data));
export const scanBrand = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      url: z.string().trim().min(1).max(2000),
      confirmed: z.boolean(),
      platforms,
    })
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (!data.confirmed)
      throw new PublicError(
        'Confirm that you’re allowed to use the website’s content.'
      );
    return beginBrandScan(user.id, data.url, data.platforms);
  });
export const retryCampaignScan = createServerFn({ method: 'POST' })
  .validator(z.object({ id: campaignId, confirmed: z.boolean() }))
  .handler(async ({ data }) =>
    retryBrandScan((await requireUser()).id, data.id, data.confirmed)
  );
export const approveCampaignPosts = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: campaignId,
      promptId: z.string().regex(/^[a-f0-9]{64}$/),
      retry: z.boolean().default(false),
    })
  )
  .handler(async ({ data }) =>
    startCampaignPosts(
      (await requireUser()).id,
      data.id,
      data.promptId,
      data.retry
    )
  );
export const startManualCampaign = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(120),
      platforms,
      colours: z.array(brandColour).min(1).max(6),
      fileId: file,
    })
  )
  .handler(async ({ data }) =>
    manualCampaign(
      (await requireUser()).id,
      data.name,
      data.platforms,
      data.colours,
      data.fileId
    )
  );
export const startProjectCampaign = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      chat: z.string().max(120),
      platforms,
    })
  )
  .handler(async ({ data }) =>
    importCampaign((await requireUser()).id, data.chat, data.platforms)
  );
export const updateBrandKit = createServerFn({ method: 'POST' })
  .validator(z.object({ id: campaignId, revision, kit: brandKitSchema }))
  .handler(async ({ data }) =>
    saveBrandKit((await requireUser()).id, data.id, data.revision, data.kit)
  );
export const uploadBrandImage = createServerFn({ method: 'POST' })
  .validator(z.object({ id: campaignId, fileId: file }))
  .handler(async ({ data }) =>
    addBrandImage((await requireUser()).id, data.id, data.fileId)
  );
export const removeCampaign = createServerFn({ method: 'POST' })
  .validator(campaignId)
  .handler(async ({ data }) => deleteCampaign((await requireUser()).id, data));
export const askForBrandEdit = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      id: campaignId,
      revision,
      prompt: z.string().trim().min(1).max(1200),
    })
  )
  .handler(async ({ data }) =>
    editBrandInChat(
      (await requireUser()).id,
      data.id,
      data.revision,
      data.prompt
    )
  );
export const campaignsQuery = (user: string) =>
  queryOptions({
    queryKey: ['campaigns', user],
    queryFn: () => listCampaigns(),
    refetchInterval: (query) =>
      query.state.data?.some(
        (item) =>
          item.type === 'legacy' &&
          item.state &&
          !['complete', 'failed'].includes(item.state)
      )
        ? 2500
        : false,
  });
export const campaignQuery = (user: string, id: string) =>
  queryOptions({
    queryKey: ['campaign', user, id],
    queryFn: () => readCampaign({ data: id }),
    refetchInterval: (query) => {
      const row = query.state.data;
      if (row?.postBoard)
        return ['preparing', 'writing'].includes(row.postBoard.status)
          ? 1300
          : false;
      return scanning(row?.scan) ? 1300 : false;
    },
  });
