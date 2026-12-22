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
export const platformOrder = [
  'instagram',
  'facebook',
  'linkedin',
  'x',
  'tiktok',
] as const;
export const platformSize = {
  instagram: [1080, 1350],
  facebook: [1080, 1080],
  linkedin: [1200, 628],
  x: [1280, 720],
  tiktok: [1080, 1920],
} as const;
export const platformDraftInput = z.object({
  caption: z.string().trim().min(1).max(2200),
  artworkText: z.string().trim().max(80),
});
export type PlatformDraft = z.infer<typeof platformDraftInput>;
export function originalDraft(
  idea: PostIdea,
  platform: Platform
): PlatformDraft | undefined {
  return idea.platform === platform
    ? {
        caption: [idea.caption, idea.hashtags.join(' ')]
          .filter(Boolean)
          .join('\n\n'),
        artworkText: platform === 'x' ? '' : idea.hook.slice(0, 80),
      }
    : undefined;
}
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
export type Sourced = CampaignEvidence & { text: string };
export const profileParts = ['what', 'who', 'why'] as const;
export type ProfilePart = (typeof profileParts)[number];
export type ThemeIndex = 0 | 1 | 2;
export type BusinessPhoto = {
  url: string;
  shows: string;
  quality: 'hero' | 'ok';
};
export type StudyPage = { url: string; title: string; photo?: BusinessPhoto };
export type BusinessProfile = Record<ProfilePart, Sourced> & {
  name: string;
  alternatives: Record<ProfilePart, Sourced[]>;
  themes: { title: string; care: Sourced; audience: string }[];
  facts: Sourced[];
  proof: Sourced[];
  places: string[];
  photos: BusinessPhoto[];
  voice: string;
};
export const sketchLayouts = [
  'photo',
  'split',
  'statement',
  'list',
  'steps',
  'quote',
  'question',
] as const;
export type Sketch = {
  layout: (typeof sketchLayouts)[number];
  photo?: BusinessPhoto;
  background?: string;
  ink?: string;
  accent?: string;
  lines: string[];
};
export type IdeaBoard = {
  version?: 2;
  profile?: BusinessProfile;
  studyPages?: StudyPage[];
  studyFacts?: CampaignEvidence[];
  studyPhotos?: BusinessPhoto[];
  platforms: Platform[];
  kit: IdeaKit;
  evidence?: VerifiedBrand;
  pages?: number;
  step:
    | 'reading'
    | 'searching'
    | 'profiling'
    | 'writing'
    | 'ready'
    | 'limited'
    | 'failed';
  note?: string;
  scanNote?: string;
  clarification?: VerifiedBrand;
  request?: string;
  messages?: { request: string; reply: string }[];
};
export const formats = {
  square: { label: 'Post', kind: 'image', aspect: '1:1', size: 'square_hd' },
  portraitPost: {
    label: 'Post',
    kind: 'image',
    aspect: '4:5',
    size: 'portrait_4_3',
  },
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
export function platformMediaFormat(
  idea: PostIdea,
  platform: Platform
): IdeaFormat {
  if (platform === 'tiktok') return 'tiktok';
  if (idea.platform === platform) return idea.format;
  return platform === 'instagram'
    ? 'portraitPost'
    : platform === 'facebook'
      ? 'square'
      : 'wide';
}
export const aspectOf = (format: IdeaFormat) =>
  formats[format].aspect.replace(':', ' / ');
export const making = (item: { status: string }) =>
  item.status === 'starting' || item.status === 'running';
export const legacyPlatformFormats: Record<
  Platform,
  readonly [IdeaFormat, IdeaFormat, IdeaFormat]
> = {
  instagram: ['reel', 'carousel', 'square'],
  x: ['wide', 'video', 'wide'],
  linkedin: ['square', 'document', 'video'],
  facebook: ['square', 'video', 'wide'],
  tiktok: ['tiktok', 'tiktok', 'tiktok'],
};
export const allowedFormats: Record<Platform, readonly IdeaFormat[]> = {
  instagram: ['reel', 'carousel', 'square', 'story'],
  x: ['wide', 'video'],
  linkedin: ['square', 'document', 'video'],
  facebook: ['square', 'video', 'wide', 'story'],
  tiktok: ['tiktok', 'carousel'],
};
export type PostIdea = {
  theme?: ThemeIndex;
  because?: string;
  sketch?: Sketch;
  scene?: string;
  shots?: { from: number; to: number; text: string }[];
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
    addPlatforms: platformSelection.optional(),
    request: z.string().trim().max(350).optional(),
  }),
  z.object({
    action: z.literal('revise'),
    position: z.number().int().positive(),
    request: z.string().trim().min(1).max(350),
  }),
  z.object({ action: z.literal('confirm') }),
  z.object({ action: z.literal('retry') }),
  z.object({
    action: z.literal('profile'),
    part: z.enum(profileParts),
    option: z.number().int().min(0).max(1),
  }),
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
