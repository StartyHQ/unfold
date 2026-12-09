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
};

/** Restores the document. `fixesCss` holds the contrast repairs made during the preview. */
export type PreviewHandle = (() => void) & { fixesCss: string };

export declare const COLOR_SCHEMES: ColorScheme[];
export declare function designRootTags(html: string): {
  html?: string;
  body?: string;
};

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
  options?: { repair?: boolean }
): PreviewHandle;

export declare function recolorHtml(
  html: string,
  scheme: ColorScheme,
  analysis?: DesignAnalysis,
  options?: { fixesCss?: string }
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
export declare function mapHtmlColors(
  html: string,
  fn: (token: string, prop: string) => string | null
): string;
