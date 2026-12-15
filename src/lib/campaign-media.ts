import { z } from 'zod';

export const campaignCards = [
  'introduce',
  'spotlight',
  'conversation',
] as const;
export const campaignMediaKinds = ['image', 'video'] as const;
export type CampaignCardId = (typeof campaignCards)[number];
export type CampaignMediaKind = (typeof campaignMediaKinds)[number];

export type WebsiteEvidence = { url: string; excerpt: string };
export type WebsiteScan =
  | { status: 'reading' }
  | { status: 'ready'; evidence: WebsiteEvidence[] }
  | { status: 'limited'; reason: string };

export const campaignMediaAttempts = 3;
export const campaignMediaInput = z.object({
  id: z.uuid(),
  card: z.enum(campaignCards),
  kind: z.enum(campaignMediaKinds),
  prompt: z.string().trim().min(1).max(1500),
});

export const websiteCampaignInput = z.object({
  website: z.string().trim().min(1).max(2000),
  confirmed: z.boolean(),
});
