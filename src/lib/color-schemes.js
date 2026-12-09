/*
 * Unfold colour schemes: recolour a generated HTML design without AI.
 *
 * Generated designs write plain colours (hex, rgb, hsl, oklch) in <style>
 * blocks and style="" attributes. This module reads every colour, works out
 * its role (background, text, surface, border, accent, accent tint) and maps
 * it onto a scheme while keeping the design's light/dark structure.
 *
 * v3 adds surfaces (corner radius, shadows, an accent glow), custom brand
 * schemes encoded in their id, and a prompt hint so new AI versions keep a
 * project's theme. Surfaces are opt-in like fonts: { surfaces: true }.
 *
 * v2 adds font pairs (heading + body) and an animated, Gamma-style wipe.
 * Both are opt-in: recolorHtml/previewOnDocument only touch fonts when called
 * with { fonts: true }, so saved colour-only versions render exactly as before.
 * Generated designs can't load web fonts (their CSP has no font-src), so the
 * pairs are system font stacks that look right on macOS/iOS, Windows, Android
 * and Linux.
 *
 * No dependencies. Works on an HTML string (to save a new version) and on a
 * live iframe document (for instant hover previews).
 */

/* ---------------------------------------------------------------- schemes */

/** Curated schemes. Every one is checked: ink on bg >= 12:1, accent on bg >= 4.5:1. */
export const COLOR_SCHEMES = [
  // light
  {
    id: 'porcelain',
    name: 'Porcelain',
    mode: 'light',
    bg: '#f6f4ef',
    ink: '#1f1d1a',
    accent: '#b23c0a',
    fonts: 'editorial',
    surface: 'paper',
  },
  {
    id: 'meadow',
    name: 'Meadow',
    mode: 'light',
    bg: '#f2f6f0',
    ink: '#16211a',
    accent: '#2d6a3a',
    fonts: 'friendly',
    surface: 'round',
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    mode: 'light',
    bg: '#eff5f7',
    ink: '#0f1f2a',
    accent: '#0b6683',
    fonts: 'humanist',
    surface: 'soft',
  },
  {
    id: 'orchid',
    name: 'Orchid',
    mode: 'light',
    bg: '#fbf5f8',
    ink: '#22121c',
    accent: '#8a1b4b',
    fonts: 'fashion',
    surface: 'round',
  },
  {
    id: 'sunbeam',
    name: 'Sunbeam',
    mode: 'light',
    bg: '#fdf8ea',
    ink: '#2a1f0d',
    accent: '#8a5200',
    fonts: 'bookish',
    surface: 'paper',
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    mode: 'light',
    bg: '#f3f5fb',
    ink: '#111a33',
    accent: '#2443cf',
    fonts: 'geometric',
    surface: 'soft',
  },
  // dark
  {
    id: 'midnight',
    name: 'Midnight',
    mode: 'dark',
    bg: '#0d1220',
    ink: '#e8edf7',
    accent: '#7aa2ff',
    fonts: 'technical',
    surface: 'soft',
  },
  {
    id: 'pine',
    name: 'Pine',
    mode: 'dark',
    bg: '#0e1913',
    ink: '#e5efe8',
    accent: '#7fd49b',
    fonts: 'sturdy',
    surface: 'round',
  },
  {
    id: 'ember',
    name: 'Ember',
    mode: 'dark',
    bg: '#1a1210',
    ink: '#f6ece6',
    accent: '#ff8a4c',
    fonts: 'industrial',
    surface: 'bold',
  },
  {
    id: 'velvet',
    name: 'Velvet',
    mode: 'dark',
    bg: '#1b1220',
    ink: '#f3e9f2',
    accent: '#f29bbb',
    fonts: 'fashion',
    surface: 'round',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mode: 'dark',
    bg: '#141414',
    ink: '#f2f2f2',
    accent: '#e4f56b',
    fonts: 'swiss',
    surface: 'bold',
  },
  {
    id: 'reef',
    name: 'Reef',
    mode: 'dark',
    bg: '#0a191e',
    ink: '#e1f2f4',
    accent: '#4fd1c5',
    fonts: 'geometric',
    surface: 'soft',
  },
];

/* ------------------------------------------------------------------ fonts */

// System font stacks (after modernfontstacks.com, CC0). Each degrades to a
// close local equivalent on every platform; nothing is downloaded.
export const FONT_STACKS = {
  system:
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  neoGrotesque:
    'Inter, Roboto, "Helvetica Neue", "Arial Nova", "Nimbus Sans", Arial, sans-serif',
  humanist:
    'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif',
  geometric:
    'Avenir, "Avenir Next", Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif',
  rounded:
    'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif',
  industrial:
    'Bahnschrift, "DIN Alternate", "Franklin Gothic Medium", "Nimbus Sans Narrow", sans-serif-condensed, sans-serif',
  oldStyle:
    '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052, serif',
  transitional: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, serif',
  didone:
    'Didot, "Bodoni MT", "Noto Serif Display", "URW Palladio L", P052, Sylfaen, serif',
  slab: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif',
  mono: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace',
};

/** Heading + body pairings. A scheme names one with `fonts`. */
export const FONT_PAIRS = [
  {
    id: 'editorial',
    name: 'Editorial',
    heading: FONT_STACKS.oldStyle,
    body: FONT_STACKS.system,
  },
  {
    id: 'bookish',
    name: 'Bookish',
    heading: FONT_STACKS.transitional,
    body: FONT_STACKS.transitional,
  },
  {
    id: 'fashion',
    name: 'Fashion',
    heading: FONT_STACKS.didone,
    body: FONT_STACKS.neoGrotesque,
  },
  {
    id: 'swiss',
    name: 'Swiss',
    heading: FONT_STACKS.neoGrotesque,
    body: FONT_STACKS.neoGrotesque,
  },
  {
    id: 'humanist',
    name: 'Humanist',
    heading: FONT_STACKS.humanist,
    body: FONT_STACKS.humanist,
  },
  {
    id: 'geometric',
    name: 'Geometric',
    heading: FONT_STACKS.geometric,
    body: FONT_STACKS.humanist,
  },
  {
    id: 'friendly',
    name: 'Friendly',
    heading: FONT_STACKS.rounded,
    body: FONT_STACKS.system,
  },
  {
    id: 'industrial',
    name: 'Industrial',
    heading: FONT_STACKS.industrial,
    body: FONT_STACKS.system,
  },
  {
    id: 'sturdy',
    name: 'Sturdy',
    heading: FONT_STACKS.slab,
    body: FONT_STACKS.humanist,
  },
  {
    id: 'technical',
    name: 'Technical',
    heading: FONT_STACKS.mono,
    body: FONT_STACKS.system,
  },
];

/** The font pair for a scheme (by id, or an inline { heading, body } object), or null. */
export function fontPairOf(scheme) {
  if (!scheme || !scheme.fonts) return null;
  if (typeof scheme.fonts === 'object') return scheme.fonts;
  return FONT_PAIRS.find((p) => p.id === scheme.fonts) || null;
}

/* ------------------------------------------------------------ colour math */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

function rgbToOklch(r, g, b) {
  const R = toLin(r),
    G = toLin(g),
    B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, Bb);
  let H = (Math.atan2(Bb, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

function oklchToLinear(L, C, H) {
  const h = (H * Math.PI) / 180,
    a = C * Math.cos(h),
    b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (v) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

/** OKLCH to sRGB 0..1, reducing chroma until it fits the sRGB gamut. */
function oklchToRgb(L, C, H) {
  L = clamp(L, 0, 1);
  let lin = oklchToLinear(L, C, H);
  if (!inGamut(lin)) {
    let lo = 0,
      hi = C;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear(L, mid, H))) lo = mid;
      else hi = mid;
    }
    lin = oklchToLinear(L, lo, H);
  }
  return lin.map((x) => clamp(toGam(clamp(x, 0, 1)), 0, 1));
}

function luminance([r, g, b]) {
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrast(hexA, hexB) {
  const a = luminance(parseColor(hexA).rgb),
    b = luminance(parseColor(hexB).rgb);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/* --------------------------------------------------------------- parsing */

const NAMED = { white: [1, 1, 1], black: [0, 0, 0] };
const COLOR_RE =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|(?<![\w-])(?:rgba?|hsla?|oklch)\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-])/gi;

const HAS_COLOR = new RegExp(COLOR_RE.source, 'i');
const num = (s, pct = 1) =>
  s.endsWith('%') ? (parseFloat(s) / 100) * pct : parseFloat(s);

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12,
    a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

/** Parses one colour token. Returns { rgb:[0..1 x3], a, lch } or null if unsupported (var(), calc()...). */
export function parseColor(tok) {
  const t = tok.trim().toLowerCase();
  let rgb,
    a = 1;
  if (t[0] === '#') {
    let h = t.slice(1);
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else if (Object.hasOwn(NAMED, t)) {
    rgb = NAMED[t];
  } else {
    const m = t.match(/^(rgba?|hsla?|oklch)\(([^()]*)\)$/);
    if (!m || /[a-z]{3,}/.test(m[2].replace(/deg|turn|none/g, ''))) return null;
    const parts = m[2]
      .replace(/\//g, ' / ')
      .split(/[\s,]+/)
      .filter(Boolean);
    const slash = parts.indexOf('/');
    let vals = parts,
      alpha;
    if (slash >= 0) {
      vals = parts.slice(0, slash);
      alpha = parts[slash + 1];
    } else if (parts.length === 4) {
      vals = parts.slice(0, 3);
      alpha = parts[3];
    }
    if (vals.length !== 3 || vals.some((v) => Number.isNaN(parseFloat(v))))
      return null;
    if (alpha !== undefined) a = clamp(num(alpha), 0, 1);
    if (m[1].startsWith('rgb')) {
      rgb = vals.map((v) =>
        clamp(v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v) / 255, 0, 1)
      );
    } else if (m[1].startsWith('hsl')) {
      let h = parseFloat(vals[0]);
      if (vals[0].endsWith('turn')) h *= 360;
      rgb = hslToRgb(
        ((h % 360) + 360) % 360,
        clamp(num(vals[1]), 0, 1),
        clamp(num(vals[2]), 0, 1)
      );
    } else {
      const L = vals[0].endsWith('%')
        ? parseFloat(vals[0]) / 100
        : parseFloat(vals[0]);
      const C = vals[1].endsWith('%')
        ? (parseFloat(vals[1]) / 100) * 0.4
        : parseFloat(vals[1]);
      rgb = oklchToRgb(L, C, parseFloat(vals[2]) || 0);
    }
  }
  if (!rgb || !Number.isFinite(a) || rgb.some((x) => !Number.isFinite(x)))
    return null;
  return { rgb, a, lch: rgbToOklch(...rgb) };
}

function formatColor(rgb, a) {
  const b = rgb.map((x) => Math.round(x * 255));
  if (a >= 0.999)
    return '#' + b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `rgba(${b.join(',')},${+a.toFixed(3)})`;
}

/* ------------------------------------------------- walking a design's CSS */

// Properties whose values never hold colours we should touch.
const SKIP_PROPS =
  /^(font|font-family|content|src|quotes|grid-template-areas|counter-.*|font-feature-settings|font-variation-settings|will-change|transition.*|animation.*|--(?:font|typeface)(?:-.*)?)$/;
const SHADOW_PROPS =
  /^(box-shadow|text-shadow|filter|-webkit-filter|backdrop-filter|--[\w-]*shadow[\w-]*)$/;
const NAMED_OK =
  /(^|-)(color|background|border|outline|fill|stroke|column-rule|decoration)/;
// A declaration: prop: value, where the value ends at ; or } (so selectors like a:not(#abc){ are never matched).
const DECL_RE = /([-\w]+)\s*:\s*([^;{}]+)(?=[;}]|$)/g;
const PROTECTED_CSS =
  /\/\*[\s\S]*?\*\/|(?<![\w-])url\(\s*(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?:\\[\s\S]|[^"')\\])*)\s*\)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/gi;
const maskCss = (text, saved) =>
  text.replace(PROTECTED_CSS, (m) => `\u0001${saved.push(m) - 1}\u0001`);

/** Masks url(...) so data URIs and paths inside are never scanned. */
function eachColorInValue(prop, value, fn, ctx) {
  const p = prop.startsWith('--') ? prop : prop.toLowerCase();
  if (SKIP_PROPS.test(p)) return value;
  return value.replace(COLOR_RE, (tok) => {
    if (
      /^[a-z]/i.test(tok) &&
      !/\(/.test(tok) &&
      !(NAMED_OK.test(p) || p.startsWith('--'))
    )
      return tok;
    const r = fn(tok, p, ctx);
    return r == null ? tok : r;
  });
}

/** The solid background colour a rule body sets, if any (used to keep text on it readable). */
function ruleBackground(body, resolve) {
  let found = null;
  for (const d of body.matchAll(DECL_RE)) {
    if (!/^background(-color)?$/i.test(d[1])) continue;
    const v = resolve ? resolve(d[2]) : d[2];
    const tok = v.replace(/url\([^)]*\)/gi, '').match(COLOR_RE);
    if (tok && !/gradient|\u0001/i.test(v)) found = tok[0];
  }
  return found;
}

function mapDeclarations(body, fn, inheritedBg = null) {
  const own = ruleBackground(body, fn.resolve);
  const ctx = { bg: own || inheritedBg };
  const readable = ctx.bg && fn.textOn ? fn.textOn(ctx.bg) : null; // only set when bg is a solid accent
  let hasColor = false;
  const out = body.replace(DECL_RE, (whole, prop, value) => {
    if (readable && /^color$/i.test(prop)) {
      hasColor = true;
      // color: var(--x) can't be remapped per rule, so pin a readable literal here
      if (
        !HAS_COLOR.test(value.replace(/var\([^)]*\)/g, '')) &&
        !value.includes('\u0001')
      )
        return (
          whole.slice(0, -value.length) +
          readable +
          (/\s*!important\s*$/i.exec(value)?.[0] ?? '')
        );
    }
    const nv = eachColorInValue(prop, value, fn, ctx);
    return nv === value ? whole : whole.slice(0, -value.length) + nv;
  });
  // Text that inherits its colour onto an accent box (cards, banners, buttons) stays readable.
  if (readable && own && !hasColor)
    return out.replace(/\s*;?\s*$/, '') + ';color:' + readable;
  return out;
}

/**
 * Rewrites every colour inside CSS text. fn(token, prop, ctx) returns a
 * replacement or null; ctx.bg is the background colour set in the same rule.
 * Pass inline = true for the contents of a style="" attribute.
 */
export function mapCssColors(css, fn, inline = false) {
  const comments = [];
  const masked = maskCss(css, comments);
  if (inline) return restore(mapDeclarations(masked, fn), comments);
  // Classes whose rule paints a solid accent (".note", "section.cta"): rules for their
  // descendants (".note p", ".cta .btn") know their text sits on that accent.
  const RULE = /([^{}]*)\{([^{}]*)\}/g;
  const accentClasses = new Map();
  if (fn.textOn) {
    for (const m of masked.matchAll(RULE)) {
      const bg = ruleBackground(m[2], fn.resolve);
      if (!bg || !fn.textOn(bg)) continue;
      for (const sel of m[1].split(',')) {
        const last =
          sel
            .trim()
            .split(/\s*[\s>+~]\s*/)
            .pop() || '';
        for (const c of last.matchAll(/\.([\w-]+)/g))
          accentClasses.set(c[1], bg);
      }
    }
  }
  const inheritedBg = (selText) => {
    if (!accentClasses.size) return null;
    for (const sel of selText.split(',')) {
      const parts = sel.trim().split(/\s*[\s>+~]\s*/);
      for (let i = parts.length - 2; i >= 0; i--) {
        for (const c of parts[i].matchAll(/\.([\w-]+)/g))
          if (accentClasses.has(c[1])) return accentClasses.get(c[1]);
      }
    }
    return null;
  };
  const out = masked.replace(
    RULE,
    (_, sel, body) =>
      sel + '{' + mapDeclarations(body, fn, inheritedBg(sel)) + '}'
  );
  return restore(out, comments);
}
const restore = (text, comments) =>
  text.replace(/\u0001(\d+)\u0001/g, (_, i) => comments[+i]);

const SVG_PAINT = [
  'fill',
  'stroke',
  'stop-color',
  'flood-color',
  'lighting-color',
  'color',
];
const MARKUP =
  /<!--[\s\S]*?(?:-->|$)|(<(style|script|textarea|title|xmp)\b(?:[^<>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/\2\s*>)|<\/?[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE =
  /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const SVG_TAG =
  /^<(?:svg|path|circle|rect|ellipse|line|polyline|polygon|g|text|tspan|stop|use|symbol|feFlood|feDiffuseLighting|feSpecularLighting)\b/i;
// Engine-owned <style> blocks. Repairs are always replaced; the font-pair base
// rule only when a new pair is applied, so a colour-only theme keeps the fonts
// an earlier theme gave the design.
const isRepairStyle = (opening) =>
  opening && /^<style\s+data-unfold-scheme-fixes>/i.test(opening);
const isFontsStyle = (opening) =>
  opening && /^<style\s+data-unfold-scheme-fonts>/i.test(opening);
const isSurfaceStyle = (opening) =>
  opening && /^<style\s+data-unfold-scheme-surface>/i.test(opening);
const isEngineStyle = (opening) =>
  isRepairStyle(opening) || isFontsStyle(opening) || isSurfaceStyle(opening);

export function designRootTags(html) {
  const roots = {};
  for (const [tag, raw] of html.matchAll(MARKUP)) {
    const name =
      !raw && /^<(html|body)(?=[\s>])/i.exec(tag)?.[1]?.toLowerCase();
    if (name && !roots[name]) roots[name] = tag;
    if (roots.html && roots.body) break;
  }
  return roots;
}

function mapPaint(value, prop, fn) {
  const saved = [];
  return restore(eachColorInValue(prop, maskCss(value, saved), fn), saved);
}

const decode = (value) =>
  value.replace(
    /&quot;|&#39;|&amp;/g,
    (m) => ({ '&quot;': '"', '&#39;': "'", '&amp;': '&' })[m]
  );

/** Rewrites colours in an HTML string: <style> blocks, style="" attributes and SVG paint attributes. */
export function mapHtmlColors(html, fn) {
  return html.replace(MARKUP, (tag, opening, type, content, ending) => {
    if (opening)
      return type.toLowerCase() === 'style'
        ? opening + mapCssColors(content, fn) + ending
        : tag;
    if (tag.startsWith('<!') || tag.startsWith('</')) return tag;
    const svg = SVG_TAG.test(tag);
    return tag.replace(ATTRIBUTE, (whole, name, double, single, bare) => {
      const prop = name.toLowerCase();
      if (prop !== 'style' && !(svg && SVG_PAINT.includes(prop))) return whole;
      const value = double ?? single ?? bare;
      if (value == null) return whole;
      const decoded = decode(value);
      const next =
        prop === 'style'
          ? mapCssColors(decoded, fn, true)
          : mapPaint(decoded, prop, fn);
      if (next === decoded) return whole;
      const quote = single != null ? "'" : '"';
      const encoded = next
        .replace(/&/g, '&amp;')
        .replace(
          quote === '"' ? /"/g : /'/g,
          quote === '"' ? '&quot;' : '&#39;'
        );
      const equal = whole.indexOf('=');
      return (
        whole.slice(0, equal + 1) +
        (whole.slice(equal + 1).match(/^\s*/)?.[0] ?? '') +
        quote +
        encoded +
        quote
      );
    });
  });
}

/* ------------------------------------------------- walking a design's fonts */

const GENERIC_FONT =
  /\b(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z]+|-apple-system)\b/i;
const MONO_FONT = /monospace|\bmono\b|courier|consolas|menlo|monaco|code\b/i;
const HEADING_TAG = /(^|[\s>+~,(])h[1-3](?![\w-])/i;
const HEADING_SEL =
  /(^|[\s>+~,(])h[1-3](?![\w-])|\.[\w-]*(title|heading|headline|display)(?![\w-])/i;
const fontKey = (v) =>
  (v.split(',')[0] || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase();

/** Splits `font:` shorthand into [everything before the family, family] or null. */
function splitFontShorthand(value) {
  const v = value.trim();
  if (
    !v ||
    /^(inherit|initial|unset|revert|caption|icon|menu|message-box|small-caption|status-bar)$/i.test(
      v
    )
  )
    return null;
  const toks = [];
  let cur = '',
    depth = 0,
    q = null;
  for (const ch of v) {
    if (q) {
      cur += ch;
      if (ch === q) q = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
      continue;
    }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (cur) toks.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur) toks.push(cur);
  const SIZE =
    /^([\d.]+(px|rem|em|%|pt|pc|vw|vh|vmin|vmax|ch|ex|cap|lh|q|cm|mm|in)|xx?-small|small|medium|large|xx?-large|xxx-large|smaller|larger|(clamp|calc|min|max|var)\(.*\))(\/.*)?$/i;
  let i = toks.findIndex((t) => SIZE.test(t));
  if (i < 0) return null;
  if (!toks[i].includes('/') && toks[i + 1] === '/')
    i += 2; // 16px / 1.4
  else if (!toks[i].includes('/') && /^\//.test(toks[i + 1] || '')) i += 1; // 16px /1.4
  const family = toks.slice(i + 1).join(' ');
  if (!family) return null;
  return [toks.slice(0, i + 1).join(' ') + ' ', family];
}

/**
 * Builds refont(prop, value, selector) => new value or null, for one design and
 * one font pair. Headings (h1-h3, *title/*heading/*display classes, or anything
 * using the design's own heading family) get the heading stack, monospace stays,
 * everything else gets the body stack.
 */
export function createRefont(analysis, pair) {
  const f = analysis.fonts || {};
  const separateHeading = f.heading && f.body && f.heading !== f.body;
  const resolve = makeResolver(analysis.fontVars || {});
  const roleOf = (family, sel, prop) => {
    const fam = resolve(family);
    // A technical theme's heading stack is replaceable; an original code
    // font isn't. The supplied stack is distinctive enough to recognize.
    if (
      MONO_FONT.test(fam) &&
      fam.trim() !== FONT_STACKS.mono &&
      !/serif|sans/i.test(fontKey(fam))
    )
      return null;
    const key = fontKey(fam);
    if (prop.startsWith('--')) {
      if (/mono|code/i.test(prop)) return null;
      if (
        /head|display|title/i.test(prop) ||
        (separateHeading && key === f.heading) ||
        fam.trim() === FONT_STACKS.mono
      )
        return 'heading';
      return 'body';
    }
    if (
      (separateHeading && key === f.heading) ||
      fam.trim() === FONT_STACKS.mono
    )
      return 'heading';
    if (sel && HEADING_SEL.test(sel)) return 'heading';
    return 'body';
  };
  return (prop, value, sel) => {
    const p = prop.toLowerCase();
    if (p === 'font-family') {
      if (
        /^\s*(inherit|initial|unset|revert)\s*$/i.test(value) ||
        /^\s*var\(/.test(value)
      )
        return null;
      const role = roleOf(value, sel, p);
      return role ? ' ' + pair[role] : null;
    }
    if (p === 'font') {
      const parts = splitFontShorthand(value);
      if (!parts || /^\s*var\(/.test(parts[1])) return null;
      const role = roleOf(parts[1], sel, p);
      return role ? ' ' + parts[0].trimStart() + pair[role] : null;
    }
    if (
      p.startsWith('--') &&
      GENERIC_FONT.test(value) &&
      !HAS_COLOR.test(value)
    ) {
      const role = roleOf(value, sel, p);
      return role ? ' ' + pair[role] : null;
    }
    return null;
  };
}

/** Rewrites font families in CSS text with refont() from createRefont(). */
export function mapCssFonts(css, refont, inline = false, inlineSelector = '') {
  const protectedValues = [];
  const masked = maskCss(css, protectedValues);
  const decls = (body, sel) =>
    body.replace(DECL_RE, (whole, prop, value) => {
      if (!/^(font|font-family|--[\w-]+)$/i.test(prop)) return whole;
      const original = restore(value, protectedValues);
      if (/\/\*|url\(/i.test(original)) return whole;
      const priority = /\s*!important\s*$/i.exec(original)?.[0] ?? '';
      const nv = refont(
        prop,
        original.slice(0, original.length - priority.length),
        sel
      );
      return nv == null
        ? whole
        : whole.slice(0, -value.length) +
            maskCss(nv + priority, protectedValues);
    });
  const out = inline
    ? decls(masked, inlineSelector)
    : masked.replace(
        /([^{}]*)\{([^{}]*)\}/g,
        (_, sel, body) =>
          sel + '{' + decls(body, restore(sel, protectedValues).trim()) + '}'
      );
  return restore(out, protectedValues);
}

function fontSelector(tag, classes = '') {
  return `${tag}${classes
    .trim()
    .split(/\s+/)
    .map((name) => (name ? '.' + name : ''))
    .join('')}`;
}

/** Rewrites font families in an HTML string: <style> blocks and style="" attributes. */
export function mapHtmlFonts(html, refont) {
  return html.replace(MARKUP, (tag, opening, type, content, ending) => {
    if (opening)
      return type.toLowerCase() === 'style' &&
        !isRepairStyle(opening) &&
        !isFontsStyle(opening)
        ? opening + mapCssFonts(content, refont) + ending
        : tag;
    if (tag.startsWith('<!') || tag.startsWith('</')) return tag;
    const elementName = /^<([\w-]+)/.exec(tag)?.[1] ?? '';
    let classes = '';
    tag.replace(ATTRIBUTE, (whole, attr, double, single, bare) => {
      if (attr.toLowerCase() === 'class')
        classes = decode(double ?? single ?? bare ?? '');
      return whole;
    });
    return tag.replace(ATTRIBUTE, (whole, name, double, single, bare) => {
      if (name.toLowerCase() !== 'style') return whole;
      const value = double ?? single ?? bare;
      if (value == null) return whole;
      const decoded = decode(value);
      const next = mapCssFonts(
        decoded,
        refont,
        true,
        fontSelector(elementName, classes)
      );
      if (next === decoded) return whole;
      const quote = single != null ? "'" : '"';
      const encoded = next
        .replace(/&/g, '&amp;')
        .replace(
          quote === '"' ? /"/g : /'/g,
          quote === '"' ? '&quot;' : '&#39;'
        );
      const equal = whole.indexOf('=');
      return (
        whole.slice(0, equal + 1) +
        (whole.slice(equal + 1).match(/^\s*/)?.[0] ?? '') +
        quote +
        encoded +
        quote
      );
    });
  });
}

/** Extra CSS a font pair needs: headings that only inherited the body font get the heading stack. */
function fontBaseCss(pair) {
  const headings = ['title', 'heading', 'headline', 'display']
    .flatMap((name) => [`[class$="${name}"]`, `[class*="${name} "]`])
    .join(',');
  return `:where(body,button,input,select,textarea){font-family:${pair.body}}:where(h1,h2,h3,${headings}){font-family:${pair.heading}}`;
}

/* --------------------------------------------------------------- surfaces */

/**
 * Surface styles: corner radius ladder (small, medium, large), shadow style and
 * whether the page gets a soft accent glow. A scheme names one with `surface`.
 */
export const SURFACES = [
  {
    id: 'paper',
    name: 'Paper',
    radius: [2, 4, 6],
    shadow: 'flat',
    glow: false,
  },
  { id: 'soft', name: 'Soft', radius: [6, 12, 18], shadow: 'soft', glow: true },
  {
    id: 'round',
    name: 'Round',
    radius: [10, 18, 28],
    shadow: 'lifted',
    glow: true,
  },
  { id: 'bold', name: 'Bold', radius: [1, 2, 3], shadow: 'hard', glow: false },
];

/** The surface style for a scheme, or null. */
export function surfaceOf(scheme) {
  if (!scheme || !scheme.surface) return null;
  if (typeof scheme.surface === 'object') return scheme.surface;
  return SURFACES.find((x) => x.id === scheme.surface) || null;
}

const RADIUS_PROP =
  /^(border(-(top|bottom|start|end)-(left|right|start|end))?-radius|--[\w-]*radius[\w-]*)$/i;
const SHADOW_PROP = /^(box-shadow|--[\w-]*shadow[\w-]*)$/i;
const LENGTH = /^(-?\d*\.?\d+)(px|rem|em)?$/i;
const PILL_PX = 64;

const toPx = (n, unit) => (/r?em/i.test(unit || '') ? n * 16 : n);

/** Distinct corner radii (px) a design uses, small to large. Pills, circles and 0 are left out. */
function designRadii(css) {
  const set = new Set();
  for (const d of css.matchAll(DECL_RE)) {
    if (!RADIUS_PROP.test(d[1]) || /[(%\u0001]/.test(d[2])) continue;
    for (const tok of d[2].replace('!important', '').split(/[\s/]+/)) {
      const m = LENGTH.exec(tok);
      if (!m) continue;
      const px = toPx(+m[1], m[2]);
      if (px > 0 && px < PILL_PX) set.add(Math.round(px * 100) / 100);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Splits a value on top-level commas. */
function layers(value) {
  const out = [];
  let depth = 0,
    cur = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

const rgbList = (hex) =>
  parseColor(hex)
    .rgb.map((x) => Math.round(x * 255))
    .join(',');

/** Shadow presets. Each size keeps its blur class (<=6, <=24, >24) so re-theming is stable. */
function shadowPreset(kind, size, scheme) {
  const dark = scheme.mode === 'dark';
  const base = dark ? '0,0,0' : rgbList(scheme.ink);
  const acc = rgbList(scheme.accent);
  const k = dark ? 2.6 : 1;
  const a = (x) => +Math.min(0.9, x * k).toFixed(3);
  const marker = [
    '0 0 4px transparent',
    '0 0 16px transparent',
    '0 0 32px transparent',
  ][size];
  switch (kind) {
    case 'flat':
      return `0 0 0 1px rgba(${base},${a(dark ? 0.12 : 0.1)}), ${marker}`;
    case 'hard': {
      const o = [2, 4, 6][size];
      return `${o}px ${o}px 0 0 ${dark ? scheme.accent : scheme.ink}, ${marker}`;
    }
    case 'lifted':
      return [
        `0 2px 4px rgba(${base},${a(0.08)})`,
        `0 12px 24px -8px rgba(${acc},${a(0.28)})`,
        `0 2px 4px rgba(${base},${a(0.06)}), 0 28px 56px -16px rgba(${acc},${a(0.35)})`,
      ][size];
    default: // soft
      return [
        `0 1px 3px rgba(${base},${a(0.1)}), 0 1px 2px rgba(${base},${a(0.06)})`,
        `0 4px 6px -1px rgba(${base},${a(0.08)}), 0 10px 15px -3px rgba(${base},${a(0.1)})`,
        `0 20px 25px -5px rgba(${base},${a(0.1)}), 0 30px 60px -12px rgba(${base},${a(0.22)})`,
      ][size];
  }
}

/**
 * Builds resurface(prop, value) => new value or null, for one design and one
 * scheme. Corner radii keep their rank in the design (smallest stays smallest)
 * and move to the scheme's ladder; pills, circles and square corners stay.
 * Drop shadows are replaced by the scheme's style at the same size; inset
 * shadows, focus rings and var()-based values are left alone.
 */
export function createResurface(analysis, scheme) {
  const sf = surfaceOf(scheme);
  if (!sf) return () => null;
  const radii = analysis.radii || [];
  const tierOf = (px) => {
    if (!radii.length) return 1;
    let i = radii.findIndex((r) => Math.abs(r - px) < 0.01);
    if (i < 0)
      i = radii.reduce(
        (best, r, j) =>
          Math.abs(r - px) < Math.abs(radii[best] - px) ? j : best,
        0
      );
    return radii.length === 1 ? 1 : Math.round((i * 2) / (radii.length - 1));
  };
  const radius = (value) => {
    if (/[(%\u0001]/.test(value)) return null;
    let changed = false;
    const out = value.replace(
      /-?\d*\.?\d+(?:px|rem|em)?(?![\w.%-])/gi,
      (tok) => {
        const m = LENGTH.exec(tok);
        if (!m) return tok;
        const px = toPx(+m[1], m[2]);
        if (px <= 0 || px >= PILL_PX) return tok;
        changed = true;
        return sf.radius[tierOf(px)] + 'px';
      }
    );
    return changed ? out : null;
  };
  const shadow = (value) => {
    const v = value.trim();
    if (
      !v ||
      /^(none|inherit|initial|unset|revert)$/i.test(v) ||
      /var\(|\u0001/.test(v)
    )
      return null;
    let blur = -1;
    const preserved = [];
    for (const layer of layers(v)) {
      if (/\binset\b/i.test(layer)) {
        preserved.push(layer);
        continue;
      }
      const lens = layer
        .replace(COLOR_RE, ' ')
        .replace(/\b(transparent|currentcolor)\b/gi, ' ')
        .trim()
        .split(/\s+/)
        .map((t) => LENGTH.exec(t))
        .filter(Boolean)
        .map((m) => toPx(+m[1], m[2]));
      if (lens.length < 2) return null;
      const [x, y, b = 0] = lens;
      if (x === 0 && y === 0 && b === 0) {
        preserved.push(layer); // a ring, not a drop shadow
        continue;
      }
      blur = Math.max(blur, b);
    }
    if (blur < 0) return null;
    const size = blur <= 6 ? 0 : blur <= 24 ? 1 : 2;
    return [shadowPreset(sf.shadow, size, scheme), ...preserved].join(', ');
  };
  return (prop, value) => {
    const important = /\s*!important\s*$/i.exec(value)?.[0] ?? '';
    const bare = value.slice(0, value.length - important.length);
    const next = RADIUS_PROP.test(prop)
      ? radius(bare)
      : SHADOW_PROP.test(prop)
        ? shadow(bare)
        : null;
    return next == null ? null : ' ' + next.trim() + important;
  };
}

/** Rewrites radii and drop shadows in CSS text with resurface() from createResurface(). */
export function mapCssSurfaces(css, resurface) {
  const saved = [];
  const masked = maskCss(css, saved);
  const out = masked.replace(DECL_RE, (whole, prop, value) => {
    if (!RADIUS_PROP.test(prop) && !SHADOW_PROP.test(prop)) return whole;
    const nv = resurface(prop, value);
    return nv == null ? whole : whole.slice(0, -value.length) + nv;
  });
  return restore(out, saved);
}

/** Rewrites radii and drop shadows in an HTML string: <style> blocks and style="" attributes. */
export function mapHtmlSurfaces(html, resurface) {
  return html.replace(MARKUP, (tag, opening, type, content, ending) => {
    if (opening)
      return type.toLowerCase() === 'style' && !isEngineStyle(opening)
        ? opening + mapCssSurfaces(content, resurface) + ending
        : tag;
    if (tag.startsWith('<!') || tag.startsWith('</')) return tag;
    return tag.replace(ATTRIBUTE, (whole, name, double, single, bare) => {
      if (name.toLowerCase() !== 'style') return whole;
      const value = double ?? single ?? bare;
      if (value == null) return whole;
      const decoded = decode(value);
      const next = mapCssSurfaces(decoded, resurface);
      if (next === decoded) return whole;
      const quote = single != null ? "'" : '"';
      const encoded = next
        .replace(/&/g, '&amp;')
        .replace(
          quote === '"' ? /"/g : /'/g,
          quote === '"' ? '&quot;' : '&#39;'
        );
      const equal = whole.indexOf('=');
      return (
        whole.slice(0, equal + 1) +
        (whole.slice(equal + 1).match(/^\s*/)?.[0] ?? '') +
        quote +
        encoded +
        quote
      );
    });
  });
}

/**
 * The page glow: a soft accent light at the top of the page, blended over
 * everything (multiply on light pages, screen on dark) so it never hides
 * content. Returns { color, blend } or null.
 */
function glowOf(scheme) {
  const a = parseColor(scheme.accent).rgb;
  if (scheme.mode === 'dark')
    return { rgb: a.map((x) => x * 0.16), blend: 'screen' };
  return { rgb: a.map((x) => 1 - (1 - x) * 0.1), blend: 'multiply' };
}

function surfaceBaseCss(scheme) {
  const g = glowOf(scheme);
  const c = formatColor(g.rgb, 1);
  return (
    `html::after{content:"";position:absolute;top:0;left:0;right:0;height:min(100vh,1100px);` +
    `pointer-events:none;z-index:2147483647;mix-blend-mode:${g.blend};` +
    `background:radial-gradient(70% 60% at 12% 0%,${c},transparent 72%),` +
    `radial-gradient(45% 45% at 92% 6%,${c},transparent 70%)}`
  );
}

/** Text and background as they look under the glow at its strongest. */
function underGlow(rgb, g) {
  return g.blend === 'multiply'
    ? rgb.map((x, i) => x * g.rgb[i])
    : rgb.map((x, i) => 1 - (1 - x) * (1 - g.rgb[i]));
}

/* ------------------------------------------------------- custom (brand) schemes */

const CUSTOM_ID = /^custom-([0-9a-f]{6})-([ld])-([a-z]+)-([a-z]+)$/;

const lchHex = (L, C, H) => formatColor(oklchToRgb(L, C, H), 1);

/**
 * Builds a scheme from one brand colour. Background and text are tinted with
 * its hue; the accent keeps the brand hue and is darkened (light) or lightened
 * (dark) only as far as needed for 4.5:1 on the background.
 */
export function makeScheme({
  accent,
  mode = 'light',
  fonts = 'swiss',
  surface = 'soft',
  name = 'Your brand',
}) {
  const c = parseColor(accent);
  if (!c) return null;
  const hex6 = formatColor(c.rgb, 1).slice(1);
  // 'none' keeps the design's own fonts / shapes.
  if (fonts !== 'none' && !FONT_PAIRS.some((p) => p.id === fonts))
    fonts = 'swiss';
  if (surface !== 'none' && !SURFACES.some((x) => x.id === surface))
    surface = 'soft';
  const { L, C, H } = c.lch;
  const dark = mode === 'dark';
  const bg = dark
    ? lchHex(0.18, Math.min(0.025, C * 0.15), H)
    : lchHex(0.975, Math.min(0.012, C * 0.1), H);
  const ink = dark
    ? lchHex(0.95, Math.min(0.012, C * 0.06), H)
    : lchHex(0.22, Math.min(0.025, C * 0.15), H);
  let l = L,
    acc = formatColor(c.rgb, 1);
  for (let i = 0; i < 80 && contrast(acc, bg) < 4.5; i++) {
    l = clamp(l + (dark ? 0.01 : -0.01), 0, 1);
    acc = lchHex(l, C, H);
  }
  return {
    id: `custom-${hex6}-${dark ? 'd' : 'l'}-${fonts}-${surface}`,
    name,
    mode: dark ? 'dark' : 'light',
    bg,
    ink,
    accent: acc,
    brand: '#' + hex6,
    fonts: fonts === 'none' ? undefined : fonts,
    surface: surface === 'none' ? undefined : surface,
    custom: true,
  };
}

/** A scheme by id: one of COLOR_SCHEMES or a custom-… id made by makeScheme(). */
export function schemeFromId(id) {
  if (typeof id !== 'string') return null;
  const builtIn = COLOR_SCHEMES.find((s) => s.id === id);
  if (builtIn) return builtIn;
  const m = CUSTOM_ID.exec(id);
  if (!m) return null;
  if (m[3] !== 'none' && !FONT_PAIRS.some((p) => p.id === m[3])) return null;
  if (m[4] !== 'none' && !SURFACES.some((x) => x.id === m[4])) return null;
  const s = makeScheme({
    accent: '#' + m[1],
    mode: m[2] === 'd' ? 'dark' : 'light',
    fonts: m[3],
    surface: m[4],
  });
  return s && s.id === id ? s : null;
}

/** The design's main accent colour as hex (a starting point for a brand theme), or null. */
export function designAccent(analysis) {
  const k = analysis?.families?.[0]?.key;
  return k ? lchHex(k.L, k.C, k.H) : null;
}

/** Recipe scheme id that copies an older version back as the newest one. */
export const RESTORE_ID = 'restore';

/** The design's own colours, for an "Original" card next to the themes. */
export function designSwatch(analysis) {
  const { bg, ink } = analysis;
  return {
    bg: lchHex(bg.L, bg.C, bg.H),
    ink: lchHex(ink.L, ink.C, ink.H),
    accent: designAccent(analysis) ?? lchHex(ink.L, ink.C, ink.H),
    mode: analysis.mode,
  };
}

/** True for ids recolorHtml() can rebuild: use this to validate saved recipes. */
export const isSchemeId = (id) => Boolean(schemeFromId(id));

/* ---------------------------------------------------------- project theme hint */

const HINT_RE = /\n\n\[Project theme\][\s\S]*?\[\/Project theme\]/g;

/**
 * Appends the project's theme to a design prompt so new AI versions are
 * generated in it (the engine then applies it exactly). stripThemeHint()
 * removes it again for display.
 */
export function withThemeHint(
  prompt,
  scheme,
  { fonts = false, surfaces = false } = {}
) {
  if (!scheme) return prompt;
  const pair = fonts ? fontPairOf(scheme) : null;
  const sf = surfaces ? surfaceOf(scheme) : null;
  const parts = [
    `page background ${scheme.bg}`,
    `main text ${scheme.ink}`,
    `accent ${scheme.accent}`,
    `${scheme.mode} mode`,
  ];
  if (pair)
    parts.push(
      `heading font-family: ${pair.heading}`,
      `body font-family: ${pair.body}`
    );
  if (sf)
    parts.push(
      `corner radius ${sf.radius.join('/')}px (small/medium/large)`,
      `${sf.shadow} shadows`
    );
  if (sf?.glow) parts.push('a subtle accent glow at the top');
  return (
    stripThemeHint(prompt) +
    `\n\n[Project theme] Keep using this project's theme unless I ask to change it: ${parts.join('; ')}. [/Project theme]`
  );
}

export function stripThemeHint(prompt) {
  return prompt.replace(HINT_RE, '');
}

/* --------------------------------------------------------------- analysis */

function makeResolver(vars) {
  const resolve = (value, depth = 0) =>
    depth > 4
      ? value
      : value.replace(
          /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g,
          (m, name, fb) =>
            name in vars
              ? resolve(vars[name], depth + 1)
              : fb != null
                ? resolve(fb, depth + 1)
                : m
        );
  return resolve;
}

const hueDist = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const ACCENT_C = 0.06; // chroma above this is an accent colour
const TINT_C = 0.012; // between this and ACCENT_C, near an accent hue = a tint of it

/** Reads a design and describes its colour structure. Run once per design. */
export function analyzeDesign(html) {
  if (/data-unfold-scheme-(?:fixes|fonts|surface)/.test(html)) {
    html = html.replace(MARKUP, (tag, opening) =>
      isEngineStyle(opening) ? '' : tag
    );
  }
  const seen = new Map(); // key -> { lch, a, count, props:Set }
  const add = (tok, prop) => {
    const c = parseColor(tok);
    if (!c || c.a < 0.02) return null;
    const key = formatColor(c.rgb, 1);
    const e = seen.get(key) || { key, lch: c.lch, count: 0, props: new Set() };
    e.count += SHADOW_PROPS.test(prop) ? 0.25 : 1; // glows and shadows shouldn't pick the accent
    e.props.add(prop);
    seen.set(key, e);
    return null;
  };
  mapHtmlColors(html, add);
  const all = [...seen.values()];

  // Custom properties (--bg: #fff) and how they are used.
  const styleOf = (tag) =>
    [...tag.matchAll(ATTRIBUTE)]
      .filter((m) => m[1].toLowerCase() === 'style')
      .map((m) => decode(m[2] ?? m[3] ?? m[4] ?? ''));
  const markup = [...html.matchAll(MARKUP)];
  const css = maskCss(
    markup
      .filter((m) => m[2]?.toLowerCase() === 'style')
      .map((m) => m[3])
      .join('\n'),
    []
  );
  const inlineCss = maskCss(
    markup
      .flatMap(([tag, raw]) =>
        raw || tag.startsWith('<!') || tag.startsWith('</') ? [] : styleOf(tag)
      )
      .join(';'),
    []
  );
  const vars = Object.create(null),
    textVars = new Set();
  for (const d of (css + ';' + inlineCss).matchAll(DECL_RE))
    if (d[1].startsWith('--') && !(d[1] in vars)) vars[d[1]] = d[2].trim();
  for (const d of (css + ';' + inlineCss).matchAll(DECL_RE)) {
    if (!/^(color|-webkit-text-fill-color|caret-color)$/i.test(d[1])) continue;
    for (const v of d[2].matchAll(/var\(\s*(--[\w-]+)/g)) textVars.add(v[1]);
  }
  const resolve = makeResolver(vars);
  for (const m of (css + inlineCss).matchAll(/var\(\s*(--[\w-]+)/g)) {
    const tok = vars[m[1]] && resolve(vars[m[1]]).match(COLOR_RE);
    const c = tok && parseColor(tok[0]);
    if (c) {
      const e = seen.get(formatColor(c.rgb, 1));
      if (e) e.count++;
    } // a var used 10x weighs 10x
  }

  // Page background and text: prefer the html/body rules.
  const roots = designRootTags(html);
  const rootCss = [roots.body, roots.html].filter(Boolean).flatMap(styleOf);
  const rootRules = [
    ...css.matchAll(
      /(?:^|[},;\s])(?:html|body|:root)(?:\s*,\s*(?:html|body))?\s*\{([^}]*)\}/g
    ),
  ].map((m) => m[1]);
  const pick = (propRe) => {
    for (const body of [...rootCss, ...rootRules]) {
      for (const d of body.matchAll(DECL_RE)) {
        if (!propRe.test(d[1])) continue;
        const tok = resolve(d[2]).match(COLOR_RE);
        const c = tok && parseColor(tok[0]);
        if (c && c.a > 0.9) return c.lch;
      }
    }
    return null;
  };
  const neutrals = all.filter((e) => e.lch.C < ACCENT_C);
  const byCount = (arr) => [...arr].sort((x, y) => y.count - x.count);
  let bg = pick(/^background(-color)?$/);
  if (!bg) {
    const bgs = neutrals.filter((e) =>
      [...e.props].some((p) => p.startsWith('background'))
    );
    bg = (
      byCount(bgs)[0] ||
      byCount(neutrals)[0] || { lch: { L: 1, C: 0, H: 0 } }
    ).lch;
  }
  let ink = pick(/^color$/);
  if (!ink || Math.abs(ink.L - bg.L) < 0.3) {
    const texts = neutrals.filter((e) => e.props.has('color'));
    const pool = texts.length ? texts : neutrals;
    const far = pool.filter((e) => Math.abs(e.lch.L - bg.L) > 0.4);
    ink = (
      byCount(far)[0] || { lch: { L: bg.L > 0.5 ? 0.18 : 0.96, C: 0, H: 0 } }
    ).lch;
  }

  // Accent families, strongest (count x chroma) first, grouped by hue.
  const accents = all
    .filter((e) => e.lch.C >= ACCENT_C)
    .sort((x, y) => y.count * y.lch.C - x.count * x.lch.C);
  const families = [];
  for (const e of accents) {
    const f = families.find((f) => hueDist(f.H, e.lch.H) < 35);
    if (f) f.members.push(e);
    else families.push({ H: e.lch.H, key: e.lch, members: [e] });
  }
  // Fonts: body family and, if different, heading family. Read from unmasked
  // CSS, because maskCss() hides quoted family names.
  const rawCss = markup
    .filter(
      (m) =>
        m[2]?.toLowerCase() === 'style' &&
        !isRepairStyle(m[1]) &&
        !isFontsStyle(m[1])
    )
    .map((m) => m[3])
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const fontVars = Object.create(null);
  for (const v of rawCss.matchAll(DECL_RE))
    if (v[1].startsWith('--') && !(v[1] in fontVars))
      fontVars[v[1]] = v[2].trim();
  const resolveFont = makeResolver(fontVars);
  const famOf = (body) => {
    for (const v of body.matchAll(DECL_RE)) {
      if (/^font-family$/i.test(v[1])) return fontKey(resolveFont(v[2]));
      if (/^font$/i.test(v[1])) {
        const sp = splitFontShorthand(resolveFont(v[2]));
        if (sp) return fontKey(sp[1]);
      }
    }
    return null;
  };
  let bodyFont = null,
    headingFont = null;
  for (const m of rawCss.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const sel = m[1].trim(),
      fam = famOf(m[2]);
    if (!fam) continue;
    if (!bodyFont && /(^|[\s,])(html|body|:root)(?![\w-])/i.test(sel))
      bodyFont = fam;
    if (!headingFont && HEADING_TAG.test(sel)) headingFont = fam;
  }
  if (!bodyFont) bodyFont = famOf(rootCss.join(';'));
  const fonts = { body: bodyFont, heading: headingFont || bodyFont };

  return {
    bg,
    ink,
    mode: bg.L > 0.6 ? 'light' : 'dark',
    families,
    colors: all.length,
    vars,
    textVars,
    fonts,
    fontVars,
    radii: designRadii(css + ';' + inlineCss),
  };
}

/* ---------------------------------------------------------------- mapping */

/** Builds fn(token, prop) => new colour string, for one design + one scheme. */
export function createRecolor(analysis, scheme) {
  const { bg: b0, ink: i0, families } = analysis;
  const b1 = parseColor(scheme.bg).lch,
    i1 = parseColor(scheme.ink).lch,
    a1 = parseColor(scheme.accent).lch;
  const a2 = scheme.accent2 ? parseColor(scheme.accent2).lch : null;
  const dark1 = b1.L < 0.5;
  const span0 = i0.L - b0.L || (b0.L > 0.5 ? -0.8 : 0.8);
  const span1 = i1.L - b1.L;
  const nHue = b1.C > 0.006 ? b1.H : i1.C > 0.006 ? i1.H : a1.H;
  const nC = Math.min(0.03, Math.max(b1.C, i1.C));
  const primary = families[0];

  // Lightness along the background -> text axis. Colours "beyond" the background
  // (t < 0: white cards on cream, black under a dark page) are elevated surfaces:
  // they always step a little away from the new background, more so in dark schemes.
  const axisL = (L) => {
    const t = (L - b0.L) / span0;
    if (t >= 0) return clamp(b1.L + Math.min(t, 1.15) * span1, 0, 1);
    return clamp(
      b1.L + Math.min(-t * (dark1 ? 2.5 : 1), 0.12) * Math.abs(span1),
      0,
      1
    );
  };
  const tOf = (L) => clamp((L - b0.L) / span0, 0, 1);

  const familyOf = (lch, maxDist) => {
    let best = null,
      d = maxDist;
    for (const f of families) {
      const x = hueDist(f.H, lch.H);
      if (x < d) {
        d = x;
        best = f;
      }
    }
    return best;
  };
  const targetFor = (f) => (f === primary || !a2 ? a1 : a2);
  const hueFor = (f, H) => {
    if (!primary) return a1.H;
    if (f === primary || (a2 && f)) return targetFor(f).H + (H - f.H);
    return H + (a1.H - primary.H); // other families keep their harmony with the primary
  };
  const near = (x, y) =>
    Math.abs(x.L - y.L) < 0.012 &&
    Math.abs(x.C - y.C) < 0.012 &&
    (x.C < 0.02 || hueDist(x.H, y.H) < 6);

  const cache = new Map();
  const ratio = (x, y) =>
    (Math.max(luminance(x), luminance(y)) + 0.05) /
    (Math.min(luminance(x), luminance(y)) + 0.05);
  const fn = (tok, prop, ctx) => {
    const c = parseColor(tok);
    if (!c) return null;
    const onBg =
      /^(color|border(-[a-z]+)*|outline(-color)?)$/.test(prop) && ctx && ctx.bg
        ? parseColor(ctx.bg)
        : null;
    const onAccent =
      onBg &&
      onBg.a > 0.9 &&
      onBg.lch.C >= ACCENT_C &&
      c.lch.C < ACCENT_C &&
      c.a > 0.5;
    const accentText = prop === 'color' || analysis.textVars?.has(prop);
    const ck =
      tok +
      '|' +
      (SHADOW_PROPS.test(prop) ? 's' : accentText ? 't' : '') +
      (onAccent ? '|on:' + ctx.bg : '');
    if (cache.has(ck)) return cache.get(ck);
    const { L, C, H } = c.lch;
    let out;
    if (onAccent) {
      // Button text etc.: whichever of the scheme's page/text colours reads best on the new accent.
      const acc = parseColor(fn(ctx.bg, 'background')).rgb;
      const light = oklchToRgb(b1.L, b1.C, b1.H),
        darkC = oklchToRgb(i1.L, i1.C, i1.H);
      const [p, q] = b1.L > i1.L ? [light, darkC] : [darkC, light]; // p = lighter
      out = formatColor(ratio(p, acc) >= ratio(q, acc) ? p : q, c.a);
    } else if (SHADOW_PROPS.test(prop) && C < ACCENT_C) {
      out = null; // neutral shadows stay as they are
    } else if (C >= ACCENT_C && families.length) {
      const f = familyOf(c.lch, 360) || primary;
      const tgt = targetFor(f);
      const ratio = tgt.C / Math.max(f.key.C, 0.02);
      const d = tgt.L - axisL(f.key.L);
      let nL = clamp(axisL(L) + d, 0.03, 0.98);
      if (accentText && c.a > 0.9) {
        // accent text stays readable on the new page
        const pc = oklchToRgb(nL, C * ratio, hueFor(f, H));
        const bgRgb = oklchToRgb(b1.L, b1.C, b1.H);
        let tries = 0;
        while (
          tries++ < 20 &&
          (Math.max(luminance(pc), luminance(bgRgb)) + 0.05) /
            (Math.min(luminance(pc), luminance(bgRgb)) + 0.05) <
            4.5
        ) {
          nL = clamp(nL + (dark1 ? 0.025 : -0.025), 0, 1);
          pc.splice(0, 3, ...oklchToRgb(nL, C * ratio, hueFor(f, H)));
        }
      }
      out = formatColor(
        oklchToRgb(nL, clamp(C * ratio, 0, 0.37), hueFor(f, H)),
        c.a
      );
    } else if (C >= TINT_C && families.length && familyOf(c.lch, 35)) {
      const f = familyOf(c.lch, 35),
        tgt = targetFor(f);
      const ratio = tgt.C / Math.max(f.key.C, 0.02);
      out = formatColor(
        oklchToRgb(axisL(L), Math.min(C * ratio, ACCENT_C * 1.2), hueFor(f, H)),
        c.a
      );
    } else if (near(c.lch, b0)) {
      out = formatColor(oklchToRgb(b1.L, b1.C, b1.H), c.a);
    } else if (near(c.lch, i0)) {
      out = formatColor(oklchToRgb(i1.L, i1.C, i1.H), c.a);
    } else {
      const t = tOf(L);
      const nCh = b1.C + (i1.C - b1.C) * t + 0.5 * nC * Math.sin(Math.PI * t);
      out = formatColor(oklchToRgb(axisL(L), nCh, nHue), c.a);
    }
    cache.set(ck, out);
    return out;
  };
  fn.resolve = makeResolver(analysis.vars || {});
  // For a rule whose background is a solid accent: the scheme colour that reads best on it, else null.
  fn.textOn = (bgTok) => {
    const bc = parseColor(bgTok);
    if (!bc || bc.a < 0.9 || bc.lch.C < ACCENT_C || !families.length)
      return null;
    const acc = parseColor(fn(bgTok, 'background')).rgb;
    const p = oklchToRgb(b1.L, b1.C, b1.H),
      q = oklchToRgb(i1.L, i1.C, i1.H);
    return formatColor(ratio(p, acc) >= ratio(q, acc) ? p : q, 1);
  };
  return fn;
}

/**
 * Returns the design's HTML recoloured with a scheme. Save this as a new version.
 * Pass fixesCss from previewOnDocument() so contrast repairs made on the live
 * preview are saved too.
 */
export function recolorHtml(
  html,
  scheme,
  analysis = analyzeDesign(html),
  { fixesCss = '', fonts = false, surfaces = false } = {}
) {
  // A colour-only theme keeps earlier fonts and shapes; an earlier glow is
  // re-made in the new colours (it blends differently on light and dark pages).
  const hadGlow = /<style\s+data-unfold-scheme-surface>/i.test(html);
  let source = /data-unfold-scheme-(?:fixes|fonts|surface)|theme-color/i.test(
    html
  )
    ? html.replace(MARKUP, (tag, opening) => {
        if (
          isRepairStyle(opening) ||
          isSurfaceStyle(opening) ||
          (fonts && isFontsStyle(opening))
        )
          return '';
        if (/^<meta\s+name=["']theme-color["']\s+content=["']/i.test(tag)) {
          return tag.replace(
            /(\scontent=["'])([^"']*)/i,
            (_, a) => a + scheme.bg
          );
        }
        return tag;
      })
    : html;
  const pair = fonts ? fontPairOf(scheme) : null;
  if (pair) source = mapHtmlFonts(source, createRefont(analysis, pair));
  let out = mapHtmlColors(source, createRecolor(analysis, scheme));
  const sf = surfaces ? surfaceOf(scheme) : null;
  if (sf) out = mapHtmlSurfaces(out, createResurface(analysis, scheme));
  const base = pair ? fontBaseCss(pair) : '';
  const glow = (sf ? sf.glow : hadGlow) ? surfaceBaseCss(scheme) : '';
  // Font base first, repairs last so they win.
  const tag =
    (base ? `<style data-unfold-scheme-fonts>${base}</style>` : '') +
    (glow ? `<style data-unfold-scheme-surface>${glow}</style>` : '') +
    (fixesCss ? `<style data-unfold-scheme-fixes>${fixesCss}</style>` : '');
  if (!tag) return out;
  for (const match of out.matchAll(MARKUP)) {
    if (/^<\/head\s*>$/i.test(match[0]))
      return out.slice(0, match.index) + tag + out.slice(match.index);
  }
  return tag + out;
}

/* ------------------------------------------------- live preview (iframe) */

const NO_TRANSITIONS = '*,*::before,*::after{transition:none!important}';
const baseline = new WeakMap(); // document -> Map(element -> contrast before any scheme)

function parseComputed(s) {
  const m = s.match(/^color\(srgb\s+([^()]+)\)$/);
  if (!m) return parseColor(s);
  const [r, g, b, a = 1] = m[1]
    .replace('/', ' ')
    .trim()
    .split(/\s+/)
    .map(Number);
  if (![r, g, b, a].every(Number.isFinite)) return null;
  return { rgb: [r, g, b].map((v) => clamp(v, 0, 1)), a };
}
const cRatio = (x, y) => {
  const a = luminance(x),
    b = luminance(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** Text colour and the solid colour behind it; null when it sits on an image or gradient. */
function textPair(el, win) {
  const cs = win.getComputedStyle(el);
  if (cs.visibility === 'hidden' || +cs.opacity === 0) return null;
  const fg = parseComputed(cs.color);
  if (!fg || fg.a < 0.1) return null;
  for (let e = el; e; e = e.parentElement) {
    const s = e === el ? cs : win.getComputedStyle(e);
    if (s.backgroundImage !== 'none') return null;
    const b = parseComputed(s.backgroundColor);
    if (b && b.a >= 0.9) {
      const rgb = fg.rgb.map((x, i) => x * fg.a + b.rgb[i] * (1 - fg.a));
      return { fg: rgb, bg: b.rgb, c: cRatio(rgb, b.rgb) };
    }
  }
  const bg = [1, 1, 1];
  const rgb = fg.rgb.map((x) => x * fg.a + 1 - fg.a);
  return { fg: rgb, bg, c: cRatio(rgb, bg) };
}

function textElements(doc) {
  const out = [];
  for (const el of doc.body
    ? [doc.body, ...doc.body.querySelectorAll('*')]
    : []) {
    if (
      el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
      /^(SCRIPT|STYLE)$/.test(el.tagName)
    )
      continue;
    let has = false;
    for (const n of el.childNodes)
      if (n.nodeType === 3 && n.textContent.trim()) {
        has = true;
        break;
      }
    if (has && el.getClientRects().length) out.push(el);
  }
  return out;
}

function cssPath(el) {
  const parts = [];
  for (
    let e = el;
    e && e.parentElement && e.tagName !== 'BODY';
    e = e.parentElement
  ) {
    let i = 1;
    for (let s = e.previousElementSibling; s; s = s.previousElementSibling)
      if (s.tagName === e.tagName) i++;
    parts.unshift(`${e.tagName.toLowerCase()}:nth-of-type(${i})`);
  }
  return ['body', ...parts].join('>');
}

/**
 * Recolours a live document in place (no reload, images untouched). Returns a
 * function that restores it; the function also carries `fixesCss`, the contrast
 * repairs it made, to pass to recolorHtml() when the user applies the scheme.
 *
 * Repairs: any text whose contrast drops below what it had (capped at 4.5:1)
 * is nudged lighter/darker until it reads again. Text on photos/gradients is
 * left alone. Set { repair: false } to skip this (faster, rarely needed).
 */
export function previewOnDocument(
  doc,
  scheme,
  analysis,
  { repair = true, fonts = false, surfaces = false } = {}
) {
  const fn = createRecolor(analysis, scheme);
  const pair = fonts ? fontPairOf(scheme) : null;
  const refont = pair ? createRefont(analysis, pair) : null;
  const sf = surfaces ? surfaceOf(scheme) : null;
  const resurface = sf ? createResurface(analysis, scheme) : null;
  const restyle = (css, inline, selector) => {
    const out = mapCssColors(
      refont ? mapCssFonts(css, refont, inline, selector) : css,
      fn,
      inline
    );
    return resurface ? mapCssSurfaces(out, resurface) : out;
  };
  const undo = [];
  const win = doc.defaultView;
  const freeze = doc.createElement('style');
  freeze.textContent = NO_TRANSITIONS;
  doc.head.appendChild(freeze);
  void doc.body.offsetHeight;
  if (repair && win && !baseline.has(doc)) {
    const base = new Map();
    for (const el of textElements(doc)) {
      const p = textPair(el, win);
      if (p) base.set(el, p.c);
    }
    baseline.set(doc, base);
  }
  // recolorHtml() drops repairs saved with an earlier scheme (and its font base
  // rule when a new pair comes in); switch them off here too.
  doc
    .querySelectorAll(
      pair
        ? 'style[data-unfold-scheme-fixes],style[data-unfold-scheme-fonts],style[data-unfold-scheme-surface]'
        : 'style[data-unfold-scheme-fixes],style[data-unfold-scheme-surface]'
    )
    .forEach((el) => {
      const m = el.getAttribute('media');
      el.setAttribute('media', 'not all');
      undo.push(() =>
        m == null ? el.removeAttribute('media') : el.setAttribute('media', m)
      );
    });
  doc
    .querySelectorAll(
      'style:not([data-unfold-scheme-fixes]):not([data-unfold-scheme-fonts]):not([data-unfold-scheme-surface]):not([data-unfold-transition])'
    )
    .forEach((el) => {
      if (el === freeze) return;
      const old = el.textContent;
      const nv = restyle(old, false);
      if (nv !== old) {
        el.textContent = nv;
        undo.push(() => {
          el.textContent = old;
        });
      }
    });
  doc.querySelectorAll('[style]').forEach((el) => {
    const old = el.getAttribute('style');
    const nv = restyle(
      old,
      true,
      fontSelector(el.localName, el.getAttribute('class') ?? '')
    );
    if (nv !== old) {
      el.setAttribute('style', nv);
      undo.push(() => el.setAttribute('style', old));
    }
  });
  doc
    .querySelectorAll(
      SVG_PAINT.map((attr) => `svg[${attr}],svg [${attr}]`).join(',')
    )
    .forEach((el) => {
      for (const attr of SVG_PAINT) {
        const old = el.getAttribute(attr);
        if (!old) continue;
        const nv = mapPaint(old, attr, fn);
        if (nv !== old) {
          el.setAttribute(attr, nv);
          undo.push(() => el.setAttribute(attr, old));
        }
      }
    });
  const fontBase = pair ? fontBaseCss(pair) : '';
  if (fontBase) {
    const st = doc.createElement('style');
    st.setAttribute('data-unfold-scheme-fonts', '');
    st.textContent = fontBase;
    doc.head.appendChild(st);
    undo.push(() => st.remove());
  }
  const hadGlow = Boolean(
    doc.querySelector('style[data-unfold-scheme-surface]')
  );
  const glow = (sf ? sf.glow : hadGlow) ? glowOf(scheme) : null;
  if (glow) {
    const st = doc.createElement('style');
    st.setAttribute('data-unfold-scheme-surface', '');
    st.textContent = surfaceBaseCss(scheme);
    doc.head.appendChild(st);
    undo.push(() => st.remove());
  }
  // Contrast is judged under the glow at its strongest, so text stays readable anywhere on the page.
  const seen = glow ? (rgb) => underGlow(rgb, glow) : (rgb) => rgb;
  let fixesCss = '';
  if (repair && win) {
    const bgRgb = parseColor(scheme.bg).rgb,
      inkRgb = parseColor(scheme.ink).rgb;
    const rules = [];
    for (const [el, before] of baseline.get(doc)) {
      if (!el.isConnected) continue;
      const p = textPair(el, win);
      if (!p) continue;
      const target = Math.min(before, 4.5);
      const pbg = seen(p.bg);
      if (cRatio(seen(p.fg), pbg) >= target) continue;
      const { L, C, H } = rgbToOklch(...p.fg);
      const up = luminance(p.bg) < 0.18; // dark background: go lighter
      let best = null;
      for (let k = 1; k <= 40; k++) {
        const rgb = oklchToRgb(
          clamp(L + (up ? 0.025 : -0.025) * k, 0, 1),
          C,
          H
        );
        if (
          cRatio(seen(rgb.map((v) => Math.round(v * 255) / 255)), pbg) >= target
        ) {
          best = rgb;
          break;
        }
      }
      if (!best)
        best = [bgRgb, inkRgb, [0, 0, 0], [1, 1, 1]].sort(
          (a, b) => cRatio(seen(b), pbg) - cRatio(seen(a), pbg)
        )[0];
      rules.push(`${cssPath(el)}{color:${formatColor(best, 1)}!important}`);
    }
    if (rules.length) {
      fixesCss = rules.join('\n');
      const st = doc.createElement('style');
      st.setAttribute('data-unfold-scheme-fixes', '');
      st.textContent = fixesCss;
      doc.head.appendChild(st);
      undo.push(() => st.remove());
    }
    void doc.body.offsetHeight;
  }
  const revert = () => {
    if (!freeze.isConnected) return;
    for (let i = undo.length - 1; i >= 0; i--) undo[i]();
    if (doc.body && doc.defaultView) void doc.body.offsetHeight;
    freeze.remove();
  };
  revert.fixesCss = fixesCss;
  return revert;
}

/* ------------------------------------------------------ animated switching */

// Gamma-style wipe: the new look sweeps in from the left over the old one.
// Uses the View Transitions API inside the design's own document, so the old
// state is a snapshot and nothing reloads. Falls back to an instant swap.
const VT_CSS = `
html.unfold-vt-wipe::view-transition-group(root){animation-duration:620ms}
html.unfold-vt-wipe::view-transition-old(root){animation:none;mix-blend-mode:normal}
html.unfold-vt-wipe::view-transition-new(root){animation:unfold-vt-wipe 620ms cubic-bezier(.65,0,.35,1) both;mix-blend-mode:normal}
html.unfold-vt-fade::view-transition-group(root),html.unfold-vt-fade::view-transition-old(root),html.unfold-vt-fade::view-transition-new(root){animation-duration:180ms}
@keyframes unfold-vt-wipe{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}`;
const activeTransitions = new WeakMap();

/**
 * Runs update() (e.g. starting or reverting a preview) with an animated
 * transition in the design's document. effect: 'wipe' (scheme in), 'fade'
 * (back to the original) or 'none'. Resolves when the animation ends; update()
 * runs a frame later than a direct call, after the old state is captured.
 * Reduced motion, hidden pages and browsers without View Transitions get an
 * instant swap.
 */
export function transitionDocument(doc, update, { effect = 'wipe' } = {}) {
  const win = doc && doc.defaultView;
  const motion = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
  activeTransitions.get(doc)?.skipTransition();
  const root = doc?.documentElement;
  root?.classList.remove('unfold-vt-wipe', 'unfold-vt-fade');
  if (
    !doc?.head ||
    !root ||
    effect === 'none' ||
    motion?.matches ||
    typeof doc.startViewTransition !== 'function' ||
    doc.visibilityState === 'hidden'
  ) {
    update();
    return Promise.resolve();
  }
  if (!doc.querySelector('style[data-unfold-transition]')) {
    const st = doc.createElement('style');
    st.setAttribute('data-unfold-transition', '');
    st.textContent = VT_CSS;
    doc.head.appendChild(st);
  }
  root.classList.add('unfold-vt-' + effect);
  let vt;
  try {
    vt = doc.startViewTransition(update);
  } catch {
    root.classList.remove('unfold-vt-' + effect);
    update();
    return Promise.resolve();
  }
  activeTransitions.set(doc, vt);
  const skipIfNeeded = () => {
    if (motion?.matches || doc.visibilityState === 'hidden')
      vt.skipTransition();
  };
  doc.addEventListener('visibilitychange', skipIfNeeded);
  motion?.addEventListener?.('change', skipIfNeeded);
  // A skipped transition rejects ready, but still runs its update callback.
  void vt.ready.catch(() => {});
  void vt.updateCallbackDone.catch(() => {});
  return vt.finished
    .catch(() => {})
    .finally(() => {
      doc.removeEventListener('visibilitychange', skipIfNeeded);
      motion?.removeEventListener?.('change', skipIfNeeded);
      if (activeTransitions.get(doc) === vt) {
        activeTransitions.delete(doc);
        root.classList.remove('unfold-vt-wipe', 'unfold-vt-fade');
      }
    });
}

/* ------------------------------------------------------------- suggestions */

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += Math.max(1, (s.length / 4096) | 0))
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks three schemes for a design: one in the same mode with a new accent,
 * one in the opposite mode, and one wildcard. `round` (0, 1, 2...) gives a new
 * set each time the user asks for more; the same design + round is stable.
 * Never suggests the design's current accent hue (within 45 degrees) unless
 * nothing else is left.
 */
export function suggestSchemes(
  analysis,
  {
    seed = '',
    round = 0,
    schemes = COLOR_SCHEMES,
    count = 3,
    exclude = [],
  } = {}
) {
  // Pass the ids on screen as `exclude` when the user asks for more, so the new set never repeats them.
  const rest = schemes.filter((s) => !exclude.includes(s.id));
  if (rest.length >= count) schemes = rest;
  const rand = rng(hashString(String(seed)) + round * 7919);
  const origHue = analysis.families[0]?.H;
  const fresh = (s) =>
    origHue == null || hueDist(parseColor(s.accent).lch.H, origHue) >= 45;
  const shuffled = schemes
    .map((s) => [rand(), s])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
  const picks = [];
  const hueOf = (s) => parseColor(s.accent).lch.H;
  const farFromPicks = (s, min = 60) =>
    picks.every((p) => hueDist(hueOf(p), hueOf(s)) >= min);
  const sameMode = (s) => s.mode === analysis.mode;
  const fontNew = (s) =>
    picks.every((p) => p.fonts !== s.fonts && p.surface !== s.surface);
  // Each pick tries its rules strictest first, then relaxes, so we always get `count`.
  const take = (...tests) => {
    for (const test of [...tests, () => true]) {
      const s = shuffled.find((x) => !picks.includes(x) && test(x));
      if (s) {
        picks.push(s);
        return;
      }
    }
  };
  take((s) => sameMode(s) && fresh(s), sameMode);
  take(
    (s) => !sameMode(s) && fresh(s) && farFromPicks(s) && fontNew(s),
    (s) => !sameMode(s) && fresh(s) && farFromPicks(s),
    (s) => !sameMode(s) && fresh(s) && farFromPicks(s, 30),
    (s) => !sameMode(s) && fresh(s),
    (s) => !sameMode(s)
  );
  while (picks.length < Math.min(count, schemes.length)) {
    take(
      (s) => fresh(s) && farFromPicks(s) && fontNew(s),
      (s) => fresh(s) && farFromPicks(s),
      (s) => fresh(s) && farFromPicks(s, 30),
      fresh,
      (s) => farFromPicks(s)
    );
  }
  return picks.slice(0, count);
}
