import { z } from 'zod';
import type { WebsiteEvidence } from './campaign-media';
import { creditCosts } from './pricing-plans';

export const platformIds = [
  'instagram',
  'x',
  'linkedin',
  'facebook',
  'tiktok',
] as const;
export const platforms = {
  instagram: 'Instagram',
  x: 'X',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  tiktok: 'TikTok',
} as const;
export type Platform = (typeof platformIds)[number];
export const defaultPlatforms: Platform[] = ['instagram', 'x', 'linkedin'];
export const platformSelection = z
  .array(z.enum(platformIds))
  .min(1)
  .max(5)
  .refine((p) => new Set(p).size === p.length);
export const campaignIdeaCosts = {
  image: creditCosts.campaignImage,
  video: creditCosts.campaignVideo,
} as const;
export const blankIdeaKit = { name: '', colors: [], fonts: '', style: '' };
export const kitInput = z.object({
  name: z.string().trim().max(120),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(5),
  fonts: z.string().trim().max(120),
  style: z.string().trim().max(240),
  logo: z
    .string()
    .regex(/^file_[A-Za-z0-9_-]{22}$/)
    .optional(),
});
export type IdeaKit = z.infer<typeof kitInput> & { logoUrl?: string };
export type CampaignEvidence = WebsiteEvidence & { fromWeb?: boolean };
export type VerifiedBrand = {
  name: CampaignEvidence;
  description: CampaignEvidence;
  offerings: CampaignEvidence[];
};
export type IdeaBoard = {
  platforms: Platform[];
  kit: IdeaKit;
  evidence?: VerifiedBrand;
  pages?: number;
  step: 'reading' | 'searching' | 'writing' | 'ready' | 'limited' | 'failed';
  note?: string;
  scanNote?: string;
  clarification?: VerifiedBrand;
  request?: string;
  messages?: { request: string; reply: string }[];
};
export const formats = {
  square: { label: 'Post', kind: 'image', aspect: '1:1', size: 'square_hd' },
  wide: {
    label: 'Image post',
    kind: 'image',
    aspect: '16:9',
    size: 'landscape_16_9',
  },
  reel: { label: 'Reel', kind: 'video', aspect: '9:16', seconds: 10 },
  story: {
    label: 'Story',
    kind: 'image',
    aspect: '9:16',
    size: 'portrait_16_9',
  },
  video: { label: 'Video', kind: 'video', aspect: '16:9', seconds: 8 },
  tiktok: { label: 'Video', kind: 'video', aspect: '9:16', seconds: 10 },
  carousel: {
    label: 'Carousel',
    kind: 'image',
    aspect: '1:1',
    size: 'square_hd',
  },
  document: {
    label: 'Document',
    kind: 'image',
    aspect: '1:1',
    size: 'square_hd',
  },
} as const;
export type IdeaFormat = keyof typeof formats;
export const platformFormats: Record<
  Platform,
  readonly [IdeaFormat, IdeaFormat, IdeaFormat]
> = {
  instagram: ['reel', 'carousel', 'square'],
  x: ['wide', 'video', 'wide'],
  linkedin: ['square', 'document', 'video'],
  facebook: ['square', 'video', 'wide'],
  tiktok: ['tiktok', 'tiktok', 'tiktok'],
};
export type PostIdea = {
  platform: Platform;
  format: IdeaFormat;
  hook: string;
  caption: string;
  hashtags: string[];
  basePrompt: string;
  prompt: string;
  basedOn: CampaignEvidence[];
  slides?: string[];
  kit?: IdeaKit;
};

export const ideaStartInput = z.object({
  website: z.string().trim().min(1).max(2000),
  confirmed: z.boolean(),
  platforms: platformSelection,
});

export const ideaActionInput = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('more'),
    platform: z.enum(platformIds).nullable(),
    request: z.string().trim().max(350).optional(),
  }),
  z.object({
    action: z.literal('revise'),
    position: z.number().int().positive(),
    request: z.string().trim().min(1).max(350),
  }),
  z.object({ action: z.literal('confirm') }),
  z.object({ action: z.literal('retry') }),
]);

export function styledPrompt(base: string, kit: IdeaKit) {
  return [
    base,
    kit.colors.length
      ? `Palette: ${kit.colors.join(', ')}.`
      : 'Use a neutral palette.',
    kit.style && `Art direction: ${kit.style}.`,
    kit.fonts && `Leave room for ${kit.fonts} typography to be added later.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
