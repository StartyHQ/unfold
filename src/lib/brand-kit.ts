import { z } from 'zod';

export const brandPlatforms = [
  'Instagram',
  'Facebook',
  'LinkedIn',
  'X',
  'TikTok',
] as const;
export type BrandPlatform = (typeof brandPlatforms)[number];
export const colourJobs = [
  { value: 'background', label: 'Backgrounds' },
  { value: 'highlight', label: 'Highlights' },
  { value: 'text', label: 'Text' },
  { value: 'unused', label: 'Not used' },
] as const;
export const hexColour = z
  .string()
  .regex(/^#[a-f\d]{6}$/i, 'Use a six-digit hex colour, such as #243042.');
const note = z.string().trim().max(1000);
const url = z
  .string()
  .max(2000)
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return (
        parsed.protocol === 'https:' && !parsed.username && !parsed.password
      );
    } catch {
      return false;
    }
  }, 'Use an HTTPS link.');
const asset = z.object({
  id: z.uuid(),
  width: z.number().int().min(1).max(16000),
  height: z.number().int().min(1).max(16000),
  alt: note,
  source: url,
});
export const brandColour = z.object({
  hex: hexColour,
  name: z.string().trim().max(80),
  job: z.enum(['background', 'highlight', 'text', 'unused']),
});
export const brandKitSchema = z.object({
  name: z.string().trim().min(1, 'Add a brand name.').max(120),
  site: url,
  logo: z.object({
    light: asset.nullable(),
    dark: asset.nullable(),
    source: z.enum(['site', 'upload', 'project']),
  }),
  colours: z.array(brandColour).max(12),
  fonts: z.object({ heading: note, body: note, note }),
  photos: z.array(asset.extend({ caption: note, use: z.boolean() })).max(12),
  style: note,
  voice: z.object({
    traits: z.array(note).max(12),
    say: z.array(note).max(12),
    avoid: z.array(note).max(12),
  }),
  business: z.object({
    what: note,
    offers: z.array(note).max(16),
    audience: note,
    places: z.array(note).max(16),
  }),
  facts: z.object({
    bookingUrl: url,
    prices: note,
    offer: note,
    socials: z.array(z.object({ platform: note, url })).max(12),
  }),
  reviews: z
    .array(
      z.object({ text: z.string().trim().max(2000), author: note, source: url })
    )
    .max(30),
  missing: z.array(note).max(24),
});
export type BrandKit = z.infer<typeof brandKitSchema>;
export type BrandAsset = z.infer<typeof asset>;
export type BrandScan = {
  state: 'queued' | 'reading' | 'assets' | 'organizing' | 'complete' | 'failed';
  started: number;
  pages: string[];
  error?: string;
};
export type BrandMessage = { role: 'user' | 'assistant'; text: string };
export const scanning = (scan: BrandScan | null | undefined) =>
  Boolean(scan && scan.state !== 'complete' && scan.state !== 'failed');
export const brandImage = (id: string) => `/api/brand-image/${id}`;

export function missingBrandFields(kit: BrandKit) {
  return [
    !kit.logo.light && !kit.logo.dark && 'Logo',
    !kit.colours.length && 'Colours',
    !kit.fonts.heading && 'Heading font',
    !kit.fonts.body && 'Body font',
    !kit.photos.length && 'Photos',
    !kit.style && 'Visual style',
    !kit.voice.traits.length && 'Voice traits',
    !kit.voice.say.length && 'Brand phrases',
    !kit.voice.avoid.length && 'Phrases to avoid',
    !kit.business.what && 'What you sell',
    !kit.business.offers.length && 'Products or services',
    !kit.business.audience && 'Audience',
    !kit.business.places.length && 'Locations',
    !kit.facts.bookingUrl && 'Booking link',
    !kit.facts.prices && 'Prices',
    !kit.facts.offer && 'Current offer',
    !kit.facts.socials.length && 'Social links',
    !kit.reviews.length && 'Sourced reviews',
  ].filter((item): item is string => typeof item === 'string');
}

export function emptyBrandKit(
  name: string,
  source: BrandKit['logo']['source'],
  site = ''
): BrandKit {
  const kit: BrandKit = {
    name,
    site,
    logo: { light: null, dark: null, source },
    colours: [],
    fonts: { heading: '', body: '', note: '' },
    photos: [],
    style: '',
    voice: { traits: [], say: [], avoid: [] },
    business: { what: '', offers: [], audience: '', places: [] },
    facts: { bookingUrl: '', prices: '', offer: '', socials: [] },
    reviews: [],
    missing: [],
  };
  kit.missing = missingBrandFields(kit);
  return kit;
}

export function brandContrast(a: string, b: string) {
  function luminance(hex: string) {
    const channels = [1, 3, 5].map((i) => {
      const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return (
      channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722
    );
  }
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
