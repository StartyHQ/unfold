import { z } from 'zod';

export const promptLimit = 2200;
export const formats = [
  {
    value: 'desktop',
    label: 'Desktop',
  },
  {
    value: 'mobile',
    label: 'Mobile',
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
