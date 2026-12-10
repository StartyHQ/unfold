import { z } from 'zod';
import {
  COLOR_SCHEMES,
  analyzeDesign,
  designSwatch,
  fontPairOf,
} from './color-schemes.js';
import { creditCosts } from './pricing-plans.ts';

export const deckLayouts = [
  ['title', 'Title'],
  ['list', 'List'],
  ['cards', 'Three cards'],
  ['numbers', 'Big numbers'],
  ['image', 'Image + text'],
  ['timeline', 'Timeline'],
  ['quote', 'Quote'],
  ['closing', 'Closing'],
] as const;
export const namedChoices = <T extends string>(values: readonly T[]) =>
  values.map((value) => ({ value, label: value }));
export const layoutSchema = z.enum(deckLayouts.map(([id]) => id));
export const outlineRow = z.object({
  title: z.string().max(120),
  points: z.array(z.string().max(160)).max(4),
  layout: layoutSchema,
});
export const outlineSchema = z.object({
  title: z.string().trim().min(1).max(80),
  slides: z.array(outlineRow).min(3).max(20),
});
const font = z
  .string()
  .max(250)
  .regex(/^[a-zA-Z0-9 ,'"-]+$/);
export const lookSchema = z.object({
  name: z.string().max(100),
  bg: z.string().regex(/^#[0-9a-f]{6}$/i),
  ink: z.string().regex(/^#[0-9a-f]{6}$/i),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  heading: font,
  body: font,
});
export type DeckLook = z.infer<typeof lookSchema>;
export const deckThemes = COLOR_SCHEMES.map((theme) => ({
  id: theme.id,
  label: theme.name,
}));
export const themeId = z.enum(deckThemes.map(({ id }) => id));
export const lookChoice = z.string().max(120);
export const lookForTheme = (id: string): DeckLook => {
  const scheme =
    COLOR_SCHEMES.find((item) => item.id === id) ??
    COLOR_SCHEMES.find((item) => item.id === 'cobalt')!;
  const fonts = fontPairOf(scheme);
  return {
    name: scheme.name,
    bg: scheme.bg,
    ink: scheme.ink,
    accent: scheme.accent,
    heading: fonts?.heading ?? 'Arial, sans-serif',
    body: fonts?.body ?? 'Arial, sans-serif',
  };
};
export function lookForDesign(html: string, name: string): DeckLook {
  const analysis = analyzeDesign(html);
  const fallback = lookForTheme('cobalt');
  return {
    ...designSwatch(analysis),
    name: name.slice(0, 100),
    heading: font.safeParse(analysis.fonts.heading).data ?? fallback.heading,
    body: font.safeParse(analysis.fonts.body).data ?? fallback.body,
  };
}
export const draftInput = z.object({
  title: z.string().trim().min(1).max(80),
  slides: z.array(outlineRow).max(20),
  text: z.enum(['Brief', 'Medium', 'Detailed']),
  images: z.enum(['AI images', 'Project images', 'None']),
  lookChoice,
});
export const deckStart = z.object({
  brief: z.string().trim().max(20_000),
  count: z.enum(['Auto', '5', '8', '12']),
  source: z.enum(['Prompt', 'Pasted text', 'File', 'A design']),
  sourceDesign: z.string().max(120).optional(),
  file: z
    .string()
    .regex(/^file_[A-Za-z0-9_-]{22}$/)
    .optional(),
  look: lookChoice,
});
export type DeckDraft = z.infer<typeof draftInput> & {
  brief: string;
  count: z.infer<typeof deckStart>['count'];
  look: DeckLook;
  context: string;
  projectImages: string[];
  file?: string;
  conversation: { request: string; response: string }[];
};
export const generatedRow = outlineRow.extend({
  notes: z.string().max(6000),
  image: z.string().max(600).optional(),
  alt: z.string().max(180).optional(),
});
export const slideSchema = generatedRow.extend({
  id: z.string().regex(/^s_[a-f0-9]{12}$/),
});
export type Slide = z.infer<typeof slideSchema>;
export type OutlineRow = z.infer<typeof outlineRow>;
export type DraftInput = z.infer<typeof draftInput>;
export const newSlideId = () =>
  `s_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
export const deckCost = (count: number, images: DraftInput['images']) =>
  Math.max(4, count * creditCosts.deckSlide) +
  (images === 'AI images' ? creditCosts.deckImages : 0);
export const deckWidth = 1920;
export const deckHeight = 1080;
