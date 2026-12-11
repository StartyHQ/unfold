import { z } from 'zod';
import {
  COLOR_SCHEMES,
  analyzeDesign,
  designSwatch,
  fontPairOf,
} from './color-schemes.js';
import { creditCosts } from './pricing-plans.ts';
import { compositions, deckImageCount } from './deck-compositions.ts';
export { deckImageCount } from './deck-compositions.ts';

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
  composition: z.enum(compositions.map(([id]) => id)).optional(),
  visual: z.string().max(420).optional(),
});
export const outlineSchema = z.object({
  title: z.string().trim().min(1).max(80),
  slides: z.array(outlineRow).min(3).max(20),
});
const font = z
  .string()
  .max(250)
  .regex(/^[a-zA-Z0-9 ,'"-]+$/);
export const deckEdition = z.enum(['editorial', 'precision', 'immersive']);
export const lookSchema = z.object({
  name: z.string().max(100),
  bg: z.string().regex(/^#[0-9a-f]{6}$/i),
  ink: z.string().regex(/^#[0-9a-f]{6}$/i),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  heading: font,
  body: font,
  edition: deckEdition.optional(),
  pair: z
    .enum([
      'grotesk',
      'editorial',
      'serif',
      'graphic',
      'modern',
      'soft',
      'display',
      'humanist',
      'technical',
      'classic',
      'compact',
      'studio',
    ])
    .optional(),
  radius: z.number().int().min(0).max(64).optional(),
  space: z.number().int().min(24).max(60).optional(),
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
  conversation: StoredDeckMessage[];
};
export type DeckMessage = {
  role: 'user' | 'assistant';
  text: string;
  scope: 'outline' | 'generate' | 'slide' | 'whole' | 'add';
  slideId: string | null;
  version: number | null;
  credits: number;
  slideNumber?: number;
  preview?: Omit<Slide, 'notes'>;
  previewLook?: DeckLook;
};
type StoredDeckMessage = DeckMessage | { request: string; response: string };

export function deckConversation(messages: StoredDeckMessage[]): DeckMessage[] {
  return messages
    .flatMap((message): DeckMessage[] =>
      'role' in message
        ? [message]
        : (['user', 'assistant'] as const).map((role) => ({
            role,
            text: role === 'user' ? message.request : message.response,
            scope: 'outline',
            slideId: null,
            version: null,
            credits: 0,
          }))
    )
    .slice(-50);
}

export const deckRevisionCost = (
  scope: 'slide' | 'whole' | 'add',
  slides: number
) => (scope === 'whole' ? slides : creditCosts.revision);
export const generatedRow = outlineRow.extend({
  notes: z.string().max(6000),
  image: z.string().max(600).optional(),
  alt: z.string().max(180).optional(),
});
export const slideSchema = generatedRow.extend({
  id: z.string().regex(/^s_[a-f0-9]{12}$/),
  imagePlacement: z.enum(['bleed', 'inset', 'left']).optional(),
  html: z.string().max(40_000).optional(),
  fit: z.number().min(0.85).max(1).optional(),
  chartSource: z.array(z.number().finite()).max(100).optional(),
});
export const deckArtDirection = z.object({
  name: z.string().trim().min(1).max(70),
  bg: lookSchema.shape.bg,
  ink: lookSchema.shape.ink,
  accent: lookSchema.shape.accent,
  edition: deckEdition,
  imageStyle: z.string().trim().min(1).max(350),
  pair: lookSchema.shape.pair,
  radius: lookSchema.shape.radius,
  space: lookSchema.shape.space,
});
export const deckImagePlan = z.object({
  slide: z.number().int().min(1).max(20),
  subject: z.string().trim().min(1).max(420),
  alt: z.string().trim().min(1).max(180),
  placement: slideSchema.shape.imagePlacement.unwrap(),
});
export type DeckImagePlan = z.infer<typeof deckImagePlan>;
export function directedDeckLook(
  base: DeckLook,
  direction: z.infer<typeof deckArtDirection>,
  automatic: boolean
): DeckLook {
  if (!automatic) return { ...base, edition: direction.edition };
  const luminance = (hex: string) => {
    const channel = (at: number) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  };
  const contrast = (one: string, two: string) => {
    const a = luminance(one);
    const b = luminance(two);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  // These are endpoints of the artifact's contrast calculation, not app colors.
  const neutral = (luminance: 0 | 1) =>
    `#${Math.round(luminance * 255)
      .toString(16)
      .padStart(2, '0')
      .repeat(3)}`;
  const ink =
    contrast(direction.bg, direction.ink) >= 9
      ? direction.ink
      : neutral(luminance(direction.bg) < 0.179 ? 1 : 0);
  return {
    name: direction.name,
    bg: direction.bg,
    ink,
    accent:
      contrast(direction.bg, direction.accent) >= 4.5 ? direction.accent : ink,
    heading:
      direction.edition === 'editorial'
        ? 'Georgia, serif'
        : direction.edition === 'immersive'
          ? '"Trebuchet MS", sans-serif'
          : 'Arial, sans-serif',
    body: 'Arial, sans-serif',
    edition: direction.edition,
    pair:
      direction.pair ??
      (direction.edition === 'editorial' ? 'editorial' : 'grotesk'),
    radius: direction.radius,
    space: direction.space,
  };
}
export type Slide = z.infer<typeof slideSchema>;
export type DeckGeneration = {
  id: string;
  worker: string;
  sequence: number;
  lease: number;
  stopped: boolean;
  reserved: number;
  pool: string;
  month: string;
  draft: DeckDraft;
  look?: DeckLook;
  imageStyle?: string;
  slides: Record<string, Slide>;
  pictures: Record<string, { id?: string; url?: string; failed?: boolean }>;
};
export type OutlineRow = z.infer<typeof outlineRow>;
export type DraftInput = z.infer<typeof draftInput>;
export const newSlideId = () =>
  `s_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
export const deckCost = (count: number, images: DraftInput['images']) =>
  Math.max(4, count * creditCosts.deckSlide) +
  (images === 'AI images' ? deckImageCount(count) * creditCosts.deckImages : 0);
export const deckWidth = 1920;
export const deckHeight = 1080;
