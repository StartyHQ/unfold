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

export const starters = [
  {
    label: 'Landing page',
    format: 'desktop',
    detail: 'A clear offer and next action',
    prompt:
      'Design a landing page for [product] aimed at [audience]. The main action is [action]. Include a clear hero, a product feature section, and one primary call to action. Use [colors and style].',
  },
  {
    label: 'Mobile onboarding',
    format: 'mobile',
    detail: 'A first step with a clear purpose',
    prompt:
      'Design the first onboarding screen for [app] used by [audience]. Explain [main benefit] and guide the user toward [first action]. Include a short title, one supporting visual, and one prominent button. Use [colors and style].',
  },
  {
    label: 'Dashboard',
    format: 'desktop',
    detail: 'A workspace with a visible priority',
    prompt:
      'Design a dashboard for [team or audience] to manage [workflow]. Make [most important information] easy to spot and [key action] easy to find. Include concise navigation and a compact list or chart. Use [colors and style].',
  },
] as const;
