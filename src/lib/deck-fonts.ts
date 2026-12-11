import type { DeckLook } from './deck.ts';

const pairs = {
  grotesk: ['space-grotesk', 'inter'],
  editorial: ['fraunces', 'inter'],
  serif: ['instrument-serif', 'dm-sans'],
  graphic: ['syne', 'inter'],
  modern: ['sora', 'dm-sans'],
  soft: ['manrope', 'dm-sans'],
  display: ['bricolage', 'inter'],
  humanist: ['bricolage', 'manrope'],
  technical: ['space-grotesk', 'manrope'],
  classic: ['playfair-display', 'inter'],
  compact: ['sora', 'inter'],
  studio: ['syne', 'dm-sans'],
} as const;
export const deckFontPairs = Object.keys(pairs).join(', ');
export const deckFonts = (look: DeckLook) =>
  look.pair ? pairs[look.pair] : undefined;
export async function loadDeckFonts(
  pair: DeckLook['pair'],
  signal?: AbortSignal
) {
  const fonts = pair ? pairs[pair] : undefined;
  if (!fonts) return '';
  return (
    await Promise.all(
      fonts.map(async (name, index) => {
        const response = await fetch(`/fonts/${name}.woff2`, { signal });
        if (!response.ok) throw new Error('Could not load the slide fonts.');
        const bytes = new Uint8Array(await response.arrayBuffer());
        const data = btoa(
          Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
        );
        return `@font-face{font-family:Deck${index ? 'Body' : 'Display'};src:url(data:font/woff2;base64,${data}) format("woff2");font-display:swap}`;
      })
    )
  ).join('');
}
