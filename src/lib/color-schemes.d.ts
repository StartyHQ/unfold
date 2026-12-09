// Types for color-schemes.js (keep both files side by side in src/lib/).

export type ColorScheme = {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  /** Page background. */
  bg: string;
  /** Main text colour. */
  ink: string;
  /** Brand / button colour. */
  accent: string;
  /** Optional second accent for designs with two accent families. */
  accent2?: string;
  /** Font pair id from FONT_PAIRS, or an inline pair. */
  fonts?: string | FontPair;
};

export type FontPair = {
  id?: string;
  name?: string;
  heading: string;
  body: string;
};

export type Oklch = { L: number; C: number; H: number };

export type DesignAnalysis = {
  bg: Oklch;
  ink: Oklch;
  mode: 'light' | 'dark';
  families: {
    H: number;
    key: Oklch;
    members: { key: string; lch: Oklch; count: number }[];
  }[];
  colors: number;
  vars: Record<string, string>;
  textVars: Set<string>;
  /** First family name (lower case) of the body and heading fonts. */
  fonts: { body: string | null; heading: string | null };
  /** Custom properties read from unmasked CSS, used to resolve font var()s. */
  fontVars: Record<string, string>;
};

/** Restores the document. `fixesCss` holds the contrast repairs made during the preview. */
export type PreviewHandle = (() => void) & { fixesCss: string };

export declare const COLOR_SCHEMES: ColorScheme[];
export declare const FONT_STACKS: Record<string, string>;
export declare const FONT_PAIRS: (FontPair & { id: string; name: string })[];
export declare function fontPairOf(scheme: ColorScheme): FontPair | null;

export declare function analyzeDesign(html: string): DesignAnalysis;

export declare function suggestSchemes(
  analysis: DesignAnalysis,
  options?: {
    seed?: string;
    round?: number;
    schemes?: ColorScheme[];
    count?: number;
    exclude?: string[];
  }
): ColorScheme[];

export declare function previewOnDocument(
  doc: Document,
  scheme: ColorScheme,
  analysis: DesignAnalysis,
  /** fonts defaults to false. */
  options?: { repair?: boolean; fonts?: boolean }
): PreviewHandle;

/** Runs update() inside an animated transition in the design's document ('wipe' in, 'fade' back). */
export declare function transitionDocument(
  doc: Document,
  update: () => void,
  options?: { effect?: 'wipe' | 'fade' | 'none' }
): Promise<void>;

export declare function recolorHtml(
  html: string,
  scheme: ColorScheme,
  analysis?: DesignAnalysis,
  /** fonts defaults to false, so recipes saved before v2 render exactly as before. */
  options?: { fixesCss?: string; fonts?: boolean }
): string;

export declare function contrast(a: string, b: string): number;
export declare function parseColor(
  token: string
): { rgb: [number, number, number]; a: number; lch: Oklch } | null;
export declare function createRecolor(
  analysis: DesignAnalysis,
  scheme: ColorScheme
): (token: string, prop: string, ctx?: { bg: string | null }) => string | null;
export declare function mapCssColors(
  css: string,
  fn: (token: string, prop: string) => string | null,
  inline?: boolean
): string;
export declare function createRefont(
  analysis: DesignAnalysis,
  pair: FontPair
): (prop: string, value: string, selector: string) => string | null;
export declare function mapCssFonts(
  css: string,
  refont: (prop: string, value: string, selector: string) => string | null,
  inline?: boolean,
  inlineSelector?: string
): string;
export declare function mapHtmlColors(
  html: string,
  fn: (token: string, prop: string) => string | null
): string;
export declare function mapHtmlFonts(
  html: string,
  refont: (prop: string, value: string, selector: string) => string | null
): string;
export declare function designRootTags(html: string): {
  html?: string;
  body?: string;
};
