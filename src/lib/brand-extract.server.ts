import { Buffer } from 'node:buffer';
import { imageSize } from 'image-size';
import {
  parse,
  serializeOuter,
  type DefaultTreeAdapterTypes as T,
} from 'parse5';
import postcss from 'postcss';

import { brandContrast, type BrandKit } from '@/lib/brand-kit';

type Element = T.Element;
export type ImageCandidate = { url?: URL; inline?: string; alt: string };
const skip = new Set([
  'script',
  'style',
  'template',
  'noscript',
  'iframe',
  'svg',
  'canvas',
  'head',
]);
const space = (text: string) => text.replace(/\s+/g, ' ').trim();
const attr = (node: Element, name: string) =>
  node.attrs.find((item) => item.name === name)?.value ?? '';
function hidden(node: Element) {
  return (
    node.attrs.some(({ name }) => name === 'hidden') ||
    attr(node, 'aria-hidden') === 'true' ||
    /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr(node, 'style'))
  );
}
function children(node: T.Node): T.ChildNode[] {
  return 'childNodes' in node ? node.childNodes : [];
}
function visible(node: T.Node): string {
  if (node.nodeName === '#text' && 'value' in node) return node.value;
  if ('tagName' in node && (skip.has(node.tagName) || hidden(node))) return '';
  return children(node).map(visible).join(' ');
}
function absolute(input: string, base?: URL) {
  if (!input || (!base && !input.startsWith('https://'))) return undefined;
  try {
    const url = new URL(input, base);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.href.length > 2000
    )
      return undefined;
    url.hash = '';
    return url;
  } catch {
    return undefined;
  }
}
const relevant =
  /\b(about|services?|products?|pric(?:es|ing)|fleet|menu|contact|reviews?|testimonials?|book(?:ing)?|shop|collections?|location[s]?)\b/i;
const excluded =
  /logo|wordmark|sprite|avatar|favicon|watermark|placeholder|tracking|pixel|spacer|stockphoto|shutterstock|istockphoto|gettyimages|adobestock/i;

export const webShell =
  /\b(?:browser (?:is )?not supported|unsupported browser|(?:please |you need to |you must )?enable javascript|javascript (?:is required|is disabled)|just a moment|checking your browser|access denied|verify (?:that )?you are human|verify (?:that )?you(?:'re| are) not a robot|attention required|security check|request blocked|page not found|service unavailable|captcha)\b/i;

export function extractBrandPage(html: string, base?: URL) {
  const root = parse(html);
  const nodes: { node: Element; parents: Element[] }[] = [];
  function walk(root: T.Node, parents: Element[]) {
    if (nodes.length >= 15000) return;
    if ('tagName' in root) {
      nodes.push({ node: root, parents });
      if (
        hidden(root) ||
        ['svg', 'script', 'template', 'noscript'].includes(root.tagName)
      )
        return;
      parents = [...parents.slice(-20), root];
    }
    for (const child of children(root)) walk(child, parents);
  }
  walk(root, []);
  const meta = (name: string) =>
    nodes.find(
      ({ node }) =>
        node.tagName === 'meta' &&
        (attr(node, 'property') === name || attr(node, 'name') === name)
    )?.node;
  const metadata = (name: string) => {
    const found = meta(name);
    return found ? attr(found, 'content') : '';
  };
  const links: { url: URL; label: string; relevant: boolean }[] = [];
  const photos: ImageCandidate[] = [];
  const logos: ImageCandidate[] = [];
  const reviews: BrandKit['reviews'] = [];
  const styles: string[] = [];
  const sheets: URL[] = [];
  const targets = nodes
    .filter(
      ({ node, parents }) =>
        /^(html|body|header|h[1-3]|a|button|section|main)$/.test(
          node.tagName
        ) &&
        !hidden(node) &&
        !parents.some(hidden)
    )
    .slice(0, 120);
  for (const { node, parents } of nodes) {
    if (
      base &&
      node.tagName === 'script' &&
      attr(node, 'type') === 'application/ld+json'
    ) {
      const body = children(node)
        .flatMap((child) => ('value' in child ? [child.value] : []))
        .join('');
      if (body.length <= 150_000)
        try {
          const pending: unknown[] = [JSON.parse(body)];
          for (
            let n = 0;
            n < 500 && pending.length && reviews.length < 30;
            n++
          ) {
            const item = pending.shift();
            if (Array.isArray(item)) {
              pending.push(...item.slice(0, 100));
              continue;
            }
            if (!item || typeof item !== 'object') continue;
            const data = item as Record<string, unknown>;
            if (
              (data['@type'] === 'Review' ||
                (Array.isArray(data['@type']) &&
                  data['@type'].includes('Review'))) &&
              typeof data.reviewBody === 'string'
            ) {
              const author =
                typeof data.author === 'string'
                  ? data.author
                  : data.author &&
                      typeof data.author === 'object' &&
                      'name' in data.author &&
                      typeof data.author.name === 'string'
                    ? data.author.name
                    : '';
              const text = space(data.reviewBody);
              if (
                space(author) &&
                text &&
                text.length <= 2000 &&
                space(author).length <= 200
              )
                reviews.push({
                  text,
                  author: space(author),
                  source: base.href,
                });
            }
            pending.push(
              ...Object.values(data)
                .filter((value) => value && typeof value === 'object')
                .slice(0, 100)
            );
          }
        } catch {
          /* Ignore invalid structured data. */
        }
    }
    if (node.tagName === 'style') {
      styles.push(children(node).map(visible).join(' ').slice(0, 300_000));
      continue;
    }
    if (node.tagName === 'link') {
      const href = absolute(attr(node, 'href'), base);
      if (href && attr(node, 'rel').includes('stylesheet')) sheets.push(href);
      continue;
    }
    if (hidden(node)) continue;
    if (node.tagName === 'a') {
      const url = absolute(attr(node, 'href'), base);
      const label = space(visible(node)).slice(0, 300);
      if (url)
        links.push({
          url,
          label,
          relevant:
            parents.some((n) =>
              ['nav', 'header', 'footer'].includes(n.tagName)
            ) &&
            relevant.test(`${url.pathname.replace(/[-_/]/g, ' ')} ${label}`),
        });
    }
    const context = `${attr(node, 'id')} ${attr(node, 'class')} ${attr(node, 'alt')} ${attr(node, 'aria-label')}`;
    const inHeader = parents.some(
      (parent) =>
        ['header', 'nav'].includes(parent.tagName) ||
        attr(parent, 'role') === 'banner' ||
        /(?:^|[-_\s])(?:site-header|header|branding|masthead)(?:$|[-_\s])/i.test(
          `${attr(parent, 'id')} ${attr(parent, 'class')}`
        )
    );
    const homeLink = parents.findLast((parent) => parent.tagName === 'a');
    const homeUrl = homeLink && absolute(attr(homeLink, 'href'), base);
    const home =
      homeUrl &&
      base &&
      homeUrl.origin === base.origin &&
      homeUrl.pathname === '/';
    if (node.tagName === 'img') {
      const variants = (attr(node, 'data-srcset') || attr(node, 'srcset'))
        .split(',')
        .slice(0, 24)
        .map((candidate) => candidate.trim().split(/\s+/, 2))
        .sort(
          (a, b) =>
            (Number.parseFloat(b[1] ?? '') || 0) -
            (Number.parseFloat(a[1] ?? '') || 0)
        );
      const source = [
        attr(node, 'data-src'),
        variants[0]?.[0] ?? '',
        attr(node, 'src'),
      ]
        .map((src) => absolute(src, base))
        .find(Boolean);
      if (!source) continue;
      const item = { url: source, alt: attr(node, 'alt').slice(0, 500) };
      if (
        (inHeader && (/logo|wordmark/i.test(context) || home)) ||
        /(?:site|brand|header)[_-]?(?:logo|wordmark)/i.test(context)
      )
        logos.push(item);
      else if (!excluded.test(`${source.pathname} ${context}`))
        photos.push(item);
    } else if (
      node.tagName === 'svg' &&
      inHeader &&
      (/logo|wordmark/i.test(context) || home)
    ) {
      const inline = serializeOuter(node);
      if (inline.length <= 100_000)
        logos.push({ inline, alt: attr(node, 'aria-label') });
    }
  }
  const apple = nodes.find(
    ({ node }) =>
      node.tagName === 'link' && attr(node, 'rel').includes('apple-touch-icon')
  )?.node;
  const appleUrl = apple && absolute(attr(apple, 'href'), base);
  const socialPreview = absolute(metadata('og:image'), base);
  if (appleUrl) logos.push({ url: appleUrl, alt: '' });
  if (socialPreview) {
    logos.push({ url: socialPreview, alt: metadata('og:image:alt') });
    if (!excluded.test(socialPreview.pathname))
      photos.unshift({ url: socialPreview, alt: metadata('og:image:alt') });
  }
  const title = nodes.find(({ node }) => node.tagName === 'title')?.node;
  const body = nodes.find(({ node }) => node.tagName === 'body')?.node;
  const heading = targets.find(({ node }) => node.tagName === 'h1')?.node;
  const text = body ? space(visible(body)).slice(0, 30_000) : '';
  const contentParagraphs = nodes.filter(
    ({ node, parents }) =>
      node.tagName === 'p' &&
      !hidden(node) &&
      !parents.some((parent) =>
        /^(nav|aside|footer|header|dialog)$/.test(parent.tagName)
      )
  );
  const inMain = ({ parents }: (typeof contentParagraphs)[number]) =>
    parents.some((parent) => /^(main|article)$/.test(parent.tagName));
  return {
    name: space(
      metadata('og:site_name') ||
        metadata('application-name') ||
        (title ? visible(title) : '')
    ).slice(0, 120),
    description: space(
      metadata('description') || metadata('og:description')
    ).slice(0, 1000),
    heading: heading ? space(visible(heading)).slice(0, 300) : '',
    paragraphs: [
      ...contentParagraphs.filter(inMain),
      ...contentParagraphs.filter((item) => !inMain(item)),
    ]
      .slice(0, 12)
      .map(({ node }) => space(visible(node)).slice(0, 1000)),
    text,
    content: nodes
      .filter(
        ({ node, parents }) =>
          /^(h[1-4]|p|li)$/.test(node.tagName) &&
          !parents.some((parent) =>
            /^(nav|aside|footer|header|dialog)$/.test(parent.tagName)
          )
      )
      .slice(0, 80)
      .map(({ node }) => space(visible(node)).slice(0, 1000))
      .filter(Boolean),
    reviews: reviews.filter(
      (review) => text.includes(review.text) && text.includes(review.author)
    ),
    links,
    photos,
    logos,
    styles,
    sheets,
    targets,
    theme: metadata('theme-color'),
  };
}

type Page = ReturnType<typeof extractBrandPage>;
type Css = { text: string; url?: URL };
// CSS colour keywords are scanned content, not colours for Unfold's UI.
const namedRgb = {
  black: 0x000000,
  white: 0xffffff,
  navy: 0x000080,
  red: 0xff0000,
  blue: 0x0000ff,
  green: 0x008000,
  orange: 0xffa500,
  gray: 0x808080,
  grey: 0x808080,
};
const knownNames: Record<string, string> = Object.fromEntries(
  Object.entries(namedRgb).map(([name, value]) => [
    name,
    `#${value.toString(16).padStart(6, '0')}`,
  ])
);
function asHex(value: string) {
  const v = value.trim().toLowerCase();
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(v)?.[1];
  if (hex)
    return '#' + (hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex);
  const rgb =
    /^rgba?\(\s*(\d{1,3})[ ,]+(\d{1,3})[ ,]+(\d{1,3})(?:\s*[,/]\s*(1(?:\.0+)?))?\s*\)$/.exec(
      v
    );
  if (rgb)
    return (
      '#' +
      rgb
        .slice(1, 4)
        .map((part) =>
          Math.min(Number(part), 255).toString(16).padStart(2, '0')
        )
        .join('')
    );
  return knownNames[v];
}
function nameOf(hex: string) {
  return (
    Object.entries(knownNames).find(([, value]) => value === hex)?.[0] ??
    hex.toUpperCase()
  );
}
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  }) as [number, number, number];
  const f = (n: number) => (n > 0.008856 ? Math.cbrt(n) : 7.787 * n + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function similar(a: string, b: string) {
  const values = lab(b);
  return Math.hypot(...lab(a).map((value, i) => value - values[i]!)) < 8;
}
const matchFont = (value: string) =>
  value.replace(/^\s*['"]?|['"]?\s*$/g, '').trim();
const freeLocal = new Set([
  'Bricolage Grotesque',
  'Google Sans Flex',
  'Inter',
  'Noto',
  'Noto Sans',
  'Noto Serif',
  'Source Sans Pro',
  'Source Sans 3',
  'Roboto',
  'Open Sans',
  'Lato',
  'Montserrat',
  'Poppins',
  'Raleway',
  'Merriweather',
  'Nunito',
]);
const generic =
  /^(system-ui|sans-serif|serif|monospace|Arial|Helvetica|Georgia|Times New Roman|Verdana|ui-sans-serif|ui-serif)$/i;

export function visualBrand(
  page: Page,
  external: Css[],
  base?: URL,
  design = false
) {
  const css: Css[] = [
    ...external,
    ...page.styles.map((text) => ({ text, url: base })),
  ];
  const variables = new Map<string, string>();
  const google = new Set<string>();
  const rules: {
    selector: string;
    declarations: { prop: string; value: string; important: boolean }[];
    url?: URL;
  }[] = [];
  for (const { text, url } of css.slice(0, 20)) {
    if (url?.hostname === ['fonts', 'googleapis', 'com'].join('.')) {
      for (const family of url.searchParams
        .getAll('family')
        .flatMap((str) => str.split('|')))
        google.add(family.split(':')[0] ?? '');
    }
    try {
      const tree = postcss.parse(text);
      tree.walkRules((rule) => {
        if (rules.length >= 1800 || rule.parent?.type === 'atrule') return;
        const declarations = rule.nodes.flatMap((decl) =>
          decl.type === 'decl' &&
          /^(?:--|color$|background|font(?:-family)?$)/.test(decl.prop)
            ? [
                {
                  prop: decl.prop,
                  value: decl.value,
                  important: Boolean(decl.important),
                },
              ]
            : []
        );
        if (!declarations.length) return;
        for (const selector of rule.selectors.slice(0, 20)) {
          if (selector === ':root' || selector === 'html')
            for (const { prop, value } of declarations)
              if (prop.startsWith('--')) variables.set(prop, value);
          if (rules.length < 1800) rules.push({ selector, declarations, url });
        }
      });
    } catch {
      /* Malformed CSS is not evidence. */
    }
  }
  const resolve = (value: string) => {
    for (let i = 0; i < 8 && value.includes('var('); i++)
      value = value.replace(
        /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)/g,
        (_, key: string, fallback?: string) =>
          variables.get(key) ?? fallback ?? ''
      );
    return value;
  };
  const palette = new Map<
    string,
    { weight: number; background: number; highlight: number; text: number }
  >();
  function vote(
    value: string,
    weight: number,
    job?: 'background' | 'highlight' | 'text'
  ) {
    const hex =
      asHex(resolve(value)) ??
      asHex(
        resolve(value).match(
          /^(#[a-f0-9]{3,6}|rgba?\([^)]+\))(?=\s|$)/i
        )?.[1] ?? ''
      );
    if (!hex) return;
    const record = palette.get(hex) ?? {
      weight: 0,
      background: 0,
      highlight: 0,
      text: 0,
    };
    record.weight += weight;
    if (job) record[job] += weight;
    palette.set(hex, record);
  }
  function matches(selector: string, node: Element) {
    if (selector === ':root') return node.tagName === 'html';
    if (!/^(?:[\w-]+)?(?:[.#][\w-]+)*$/.test(selector) || !selector)
      return false;
    const tag = selector.match(/^[\w-]+/)?.[0];
    if (tag && node.tagName !== tag.toLowerCase()) return false;
    return [...selector.matchAll(/([.#])([\w-]+)/g)].every((m) =>
      m[1] === '#'
        ? attr(node, 'id') === m[2]
        : attr(node, 'class').split(/\s+/).includes(m[2]!)
    );
  }
  const fonts = { heading: '', body: '', note: '' };
  const backgrounds: ImageCandidate[] = [];
  for (const { node } of page.targets) {
    const tag = node.tagName;
    const resolved = new Map<
      string,
      { value: string; score: number; url?: URL }
    >();
    function apply(
      list: (typeof rules)[number]['declarations'],
      score: number,
      url?: URL
    ) {
      for (const { prop, value, important } of list) {
        const key =
          prop === 'background' || prop === 'background-color'
            ? 'background'
            : prop;
        const rank = score + (important ? 10000 : 0);
        if ((resolved.get(key)?.score ?? -1) <= rank)
          resolved.set(key, { value: resolve(value), score: rank, url });
      }
    }
    for (const rule of rules)
      if (matches(rule.selector, node)) {
        const rank =
          (rule.selector.match(/#/g)?.length ?? 0) * 100 +
          (rule.selector.match(/\./g)?.length ?? 0) * 10 +
          1;
        apply(rule.declarations, rank, rule.url);
      }
    const inline = attr(node, 'style');
    if (inline)
      try {
        const declarations: (typeof rules)[number]['declarations'] = [];
        postcss.parse(`x{${inline.slice(0, 3000)}}`).walkDecls((decl) => {
          declarations.push({
            prop: decl.prop,
            value: decl.value,
            important: Boolean(decl.important),
          });
        });
        apply(declarations, 1000, base);
      } catch {
        /* ignore invalid inline CSS */
      }
    const background = resolved.get('background');
    const action =
      tag === 'button' ||
      /(?:^|[\s_-])(btn|cta|button)(?:$|[\s_-])/i.test(attr(node, 'class'));
    const large = /^(body|html|main|section|header)$/.test(tag);
    if (background)
      vote(
        background.value,
        tag === 'body' ? 40 : action ? 12 : large ? 8 : 2,
        action ? 'highlight' : large ? 'background' : undefined
      );
    vote(
      resolved.get('color')?.value ?? '',
      tag === 'h1' ? 28 : tag === 'body' ? 22 : 3,
      /^h[1-3]$|^body$/.test(tag) ? 'text' : undefined
    );
    const font =
      resolved.get('font-family')?.value ??
      resolved
        .get('font')
        ?.value.match(
          /\d(?:px|rem|em|%)(?:\s*\/\s*[\d.]+(?:px|rem|em|%)?)?\s+(.+)$/
        )?.[1];
    const family = font
      ?.split(',')
      .map(matchFont)
      .find(
        (value) =>
          value && !/^(inherit|initial|unset|revert|revert-layer)$/i.test(value)
      );
    if (family && tag === 'h1' && !fonts.heading) fonts.heading = family;
    if (family && (tag === 'body' || (!fonts.body && tag === 'html')))
      fonts.body = family;
    for (const value of [background, resolved.get('background-image')]) {
      for (const ref of value?.value.matchAll(
        /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi
      ) ?? []) {
        const url = absolute(ref[1] ?? '', value?.url ?? base);
        if (url && !excluded.test(url.pathname))
          backgrounds.push({ url, alt: '' });
      }
    }
  }
  vote(page.theme, 7, 'highlight');
  for (const [key, value] of variables)
    vote(
      value,
      2,
      /(?:accent|primary|brand)/.test(key) ? 'highlight' : undefined
    );
  const values = [...palette].sort((a, b) => b[1].weight - a[1].weight);
  const selected: typeof values = [];
  for (const value of values) {
    if (!selected.some(([hex]) => similar(hex, value[0]))) selected.push(value);
    if (selected.length === 6) break;
  }
  const strongest = (
    job: 'background' | 'highlight' | 'text',
    ok: (hex: string) => boolean
  ) =>
    selected
      .filter(([hex, entry]) => entry[job] > 0 && ok(hex))
      .sort((a, b) => b[1][job] - a[1][job])[0]?.[0];
  const background = strongest('background', () => true);
  const text = strongest(
    'text',
    (hex) => !background || brandContrast(hex, background) >= 4.5
  );
  const highlight = strongest(
    'highlight',
    (hex) => hex !== background && hex !== text
  );
  if (!fonts.heading && fonts.body) fonts.heading = fonts.body;
  for (const family of new Set([fonts.heading, fonts.body])) {
    if (
      !design &&
      family &&
      !google.has(family) &&
      !freeLocal.has(family) &&
      !generic.test(family)
    )
      fonts.note += `${family} was declared on the site. ${/serif|roman|garamond|baskerville/i.test(family) ? 'Source Serif 4' : /mono|code/i.test(family) ? 'IBM Plex Mono' : 'Inter'} is a suggested free substitute. `;
  }
  return {
    fonts,
    photos: [...page.photos, ...backgrounds],
    colours: selected.map(([hex]): BrandKit['colours'][number] => ({
      hex,
      name: nameOf(hex),
      job:
        hex === background
          ? 'background'
          : hex === text
            ? 'text'
            : hex === highlight
              ? 'highlight'
              : 'unused',
    })),
  };
}

export function inspectBrandImage(data: Buffer, svgAllowed: boolean) {
  try {
    const { width, height, type } = imageSize(data);
    if (
      !width ||
      !height ||
      width > 16000 ||
      height > 16000 ||
      width * height > 45_000_000
    )
      return null;
    const mime = (
      {
        jpg: 'image/jpeg',
        png: 'image/png',
        webp: 'image/webp',
        gif: 'image/gif',
        avif: 'image/avif',
        svg: 'image/svg+xml',
      } as Record<string, string>
    )[type ?? ''];
    if (!mime || (type === 'svg' && (!svgAllowed || data.byteLength > 120_000)))
      return null;
    return { width, height, mime };
  } catch {
    return null;
  }
}
