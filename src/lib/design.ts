import { z } from 'zod';

export const promptLimit = 2200;
export const formats = [
  {
    value: 'desktop',
    label: 'Desktop · 4:3',
    size: 'landscape_4_3',
    frame: 'a landscape desktop viewport',
  },
  {
    value: 'mobile',
    label: 'Mobile · 9:16',
    size: 'portrait_16_9',
    frame: 'a portrait mobile viewport',
  },
] as const;

export const designRequest = z.object({
  prompt: z
    .string()
    .trim()
    .min(12, 'Describe your design in at least 12 characters.')
    .max(promptLimit),
  format: z.enum(['desktop', 'mobile']),
});

// A draft from the previous starters still asks for its bracketed details.
export const templateSlots = [
  '[product]',
  '[audience]',
  '[action]',
  '[colors and style]',
  '[app]',
  '[main benefit]',
  '[first action]',
  '[team or audience]',
  '[workflow]',
  '[most important information]',
  '[key action]',
] as const;
