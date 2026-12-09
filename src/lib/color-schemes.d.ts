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
  /** Surface id from SURFACES, or an inline surface. */
  surface?: string | Surface;
  /** Set on schemes made by makeScheme(). */
  custom?: true;
  /** The colour the brand scheme was made from (custom schemes only). */
  brand?: string;
};

export type Surface = {
  id?: string;
  name?: string;
  /** Small, medium and large corner radius in px. */
  radius: [number, number, number];
  shadow: 'flat' | 'soft' | 'lifted' | 'hard';
  /** Soft accent light at the top of the page. */
  glow: boolean;
};

/** What a saved theme recipe applies on top of colours. */
export type ThemeLook = { fonts: boolean; surfaces: boolean };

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
  /** Distinct corner radii in px, small to large (no pills, circles or 0). */
  radii: number[];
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
  /** fonts and surfaces default to false. */
  options?: { repair?: boolean; fonts?: boolean; surfaces?: boolean }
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
  /** fonts and surfaces default to false, so older recipes render exactly as before. */
  options?: { fixesCss?: string; fonts?: boolean; surfaces?: boolean }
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

export declare const SURFACES: (Surface & { id: string; name: string })[];
export declare function surfaceOf(scheme: ColorScheme): Surface | null;
export declare function createResurface(
  analysis: DesignAnalysis,
  scheme: ColorScheme
): (prop: string, value: string) => string | null;
export declare function mapCssSurfaces(
  css: string,
  resurface: (prop: string, value: string) => string | null
): string;
export declare function mapHtmlSurfaces(
  html: string,
  resurface: (prop: string, value: string) => string | null
): string;

/** Builds a brand scheme from one colour. fonts / surface: an id, or 'none' to keep the design's own. */
export declare function makeScheme(options: {
  accent: string;
  mode?: 'light' | 'dark';
  fonts?: string;
  surface?: string;
  name?: string;
}): ColorScheme | null;
/** A built-in scheme or a custom-… id from makeScheme(), or null. */
export declare function schemeFromId(id: string): ColorScheme | null;
/** Use to validate saved recipe scheme ids (built-in or custom). */
export declare function isSchemeId(id: string): boolean;
/** The design's main accent colour as hex, or null. */
export declare function designAccent(analysis: DesignAnalysis): string | null;

/** Appends the project's theme to a design prompt ([Project theme] … [/Project theme]). */
export declare function withThemeHint(
  prompt: string,
  scheme: ColorScheme | null,
  look?: Partial<ThemeLook>
): string;
/** Removes the theme hint for display. */
export declare function stripThemeHint(prompt: string): string;

/** The design's own colours (hex), for an "Original" card next to the themes. */
export declare function designSwatch(analysis: DesignAnalysis): {
  bg: string;
  ink: string;
  accent: string;
  mode: 'light' | 'dark';
};

/** Recipe scheme id that copies an older version back as the newest one. */
export declare const RESTORE_ID: 'restore';
