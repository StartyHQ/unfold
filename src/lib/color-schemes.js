/*
 * Unfold colour schemes: recolour a generated HTML design without AI.
 *
 * Generated designs write plain colours (hex, rgb, hsl, oklch) in <style>
 * blocks and style="" attributes. This module reads every colour, works out
 * its role (background, text, surface, border, accent, accent tint) and maps
 * it onto a scheme while keeping the design's light/dark structure.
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
  },
  {
    id: 'meadow',
    name: 'Meadow',
    mode: 'light',
    bg: '#f2f6f0',
    ink: '#16211a',
    accent: '#2d6a3a',
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    mode: 'light',
    bg: '#eff5f7',
    ink: '#0f1f2a',
    accent: '#0b6683',
  },
  {
    id: 'orchid',
    name: 'Orchid',
    mode: 'light',
    bg: '#fbf5f8',
    ink: '#22121c',
    accent: '#8a1b4b',
  },
  {
    id: 'sunbeam',
    name: 'Sunbeam',
    mode: 'light',
    bg: '#fdf8ea',
    ink: '#2a1f0d',
    accent: '#8a5200',
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    mode: 'light',
    bg: '#f3f5fb',
    ink: '#111a33',
    accent: '#2443cf',
  },
  // dark
  {
    id: 'midnight',
    name: 'Midnight',
    mode: 'dark',
    bg: '#0d1220',
    ink: '#e8edf7',
    accent: '#7aa2ff',
  },
  {
    id: 'pine',
    name: 'Pine',
    mode: 'dark',
    bg: '#0e1913',
    ink: '#e5efe8',
    accent: '#7fd49b',
  },
  {
    id: 'ember',
    name: 'Ember',
    mode: 'dark',
    bg: '#1a1210',
    ink: '#f6ece6',
    accent: '#ff8a4c',
  },
  {
    id: 'velvet',
    name: 'Velvet',
    mode: 'dark',
    bg: '#1b1220',
    ink: '#f3e9f2',
    accent: '#f29bbb',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mode: 'dark',
    bg: '#141414',
    ink: '#f2f2f2',
    accent: '#e4f56b',
  },
  {
    id: 'reef',
    name: 'Reef',
    mode: 'dark',
    bg: '#0a191e',
    ink: '#e1f2f4',
    accent: '#4fd1c5',
  },
];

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
const isRepairStyle = (opening) =>
  opening && /^<style\s+data-unfold-scheme-fixes>/i.test(opening);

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
  if (html.includes('data-unfold-scheme-fixes')) {
    html = html.replace(MARKUP, (tag, opening) =>
      isRepairStyle(opening) ? '' : tag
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
  return {
    bg,
    ink,
    mode: bg.L > 0.6 ? 'light' : 'dark',
    families,
    colors: all.length,
    vars,
    textVars,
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
  { fixesCss = '' } = {}
) {
  const source = /data-unfold-scheme-fixes|theme-color/i.test(html)
    ? html.replace(MARKUP, (tag, opening) => {
        if (isRepairStyle(opening)) return '';
        if (/^<meta\s+name=["']theme-color["']\s+content=["']/i.test(tag)) {
          return tag.replace(
            /(\scontent=["'])([^"']*)/i,
            (_, a) => a + scheme.bg
          );
        }
        return tag;
      })
    : html;
  const out = mapHtmlColors(source, createRecolor(analysis, scheme));
  if (!fixesCss) return out;
  const tag = `<style data-unfold-scheme-fixes>${fixesCss}</style>`;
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
  { repair = true } = {}
) {
  const fn = createRecolor(analysis, scheme);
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
  // Repairs saved with an earlier scheme are dropped by recolorHtml(); switch them off here too.
  doc.querySelectorAll('style[data-unfold-scheme-fixes]').forEach((el) => {
    const m = el.getAttribute('media');
    el.setAttribute('media', 'not all');
    undo.push(() =>
      m == null ? el.removeAttribute('media') : el.setAttribute('media', m)
    );
  });
  doc
    .querySelectorAll('style:not([data-unfold-scheme-fixes])')
    .forEach((el) => {
      if (el === freeze) return;
      const old = el.textContent;
      const nv = mapCssColors(old, fn);
      if (nv !== old) {
        el.textContent = nv;
        undo.push(() => {
          el.textContent = old;
        });
      }
    });
  doc.querySelectorAll('[style]').forEach((el) => {
    const old = el.getAttribute('style');
    const nv = mapCssColors(old, fn, true);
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
      if (p.c >= target) continue;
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
          cRatio(
            rgb.map((v) => Math.round(v * 255) / 255),
            p.bg
          ) >= target
        ) {
          best = rgb;
          break;
        }
      }
      if (!best)
        best = [bgRgb, inkRgb, [0, 0, 0], [1, 1, 1]].sort(
          (a, b) => cRatio(b, p.bg) - cRatio(a, p.bg)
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
    (s) => !sameMode(s) && fresh(s) && farFromPicks(s),
    (s) => !sameMode(s) && fresh(s) && farFromPicks(s, 30),
    (s) => !sameMode(s) && fresh(s),
    (s) => !sameMode(s)
  );
  while (picks.length < Math.min(count, schemes.length)) {
    take(
      (s) => fresh(s) && farFromPicks(s),
      (s) => fresh(s) && farFromPicks(s, 30),
      fresh,
      (s) => farFromPicks(s)
    );
  }
  return picks.slice(0, count);
}
