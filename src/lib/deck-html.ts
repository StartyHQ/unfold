import { parseFragment, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import { z } from 'zod';
import type { DeckLook, Slide } from './deck.ts';
import {
  discard,
  staticSvg,
  staticTags,
  svgAttributes,
} from './static-html-policy.ts';
import icons from './deck-icons.json' with { type: 'json' };

export const slideClasses =
  'kicker display lead card stat stat-value badge icon-tile photo photo-bleed steps step timeline compare quote divider bg-accent bg-image split copy stack grid-2 grid-3 grid-4 feature row panel caption table-label mosaic align-start center';
const classes = new Set(slideClasses.split(' '));
const svg = 'http://www.w3.org/2000/svg';
const htm = 'http://www.w3.org/1999/xhtml';
export const escapeDeck = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const attr = (node: Tree.Element, name: string) =>
  node.attrs.find((a) => a.name === name)?.value;
export const deckIconNames = Object.keys(icons).join(', ');
const iconMap: Readonly<Record<string, string>> = icons;

const chart = z.object({
  type: z.enum(['bar', 'line', 'donut']),
  labels: z.array(z.string().max(40)).min(2).max(8),
  values: z.array(z.number().min(-1e12).max(1e12)).min(2).max(8),
  unit: z
    .string()
    .regex(/^[\p{L}%$€£¥ ]{0,10}$/u)
    .optional(),
});
export function sourceNumbers(source: string) {
  return [
    ...new Set(
      (source.match(/[-−]?\d[\d,.]*/g) ?? [])
        .map((value) =>
          Number(value.replaceAll(',', '').replace('−', '-').replace(/\.$/, ''))
        )
        .filter(Number.isFinite)
    ),
  ].slice(0, 100);
}
export function publicChartValues(html: string, source: readonly number[]) {
  const values = new Set<number>();
  function scan(node: Tree.Node) {
    if ('tagName' in node && node.tagName === 'figure') {
      parseChart(attr(node, 'data-chart') ?? '', source)?.values.forEach(
        (value) => values.add(value)
      );
    }
    if ('childNodes' in node) node.childNodes.forEach(scan);
  }
  scan(parseFragment(html));
  return [...values];
}
function parseChart(raw: string, source: readonly number[]) {
  try {
    const result = chart.safeParse(JSON.parse(raw));
    if (
      result.success &&
      result.data.labels.length === result.data.values.length &&
      result.data.values.every((value) => source.includes(value)) &&
      (result.data.type !== 'donut' ||
        (result.data.values.every((v) => v >= 0) &&
          result.data.values.some((v) => v > 0)))
    )
      return result.data;
  } catch {
    /* invalid chart */
  }
  return null;
}
function chartSvg(data: z.infer<typeof chart>) {
  const { values, labels, type, unit = '' } = data;
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const y = (value: number) => 350 - ((value - min) * 280) / (max - min || 1);
  const width = 940 / values.length;
  const x = (i: number) => 90 + width * (i + 0.5);
  const legend = labels
    .map(
      (label, i) =>
        `<text x="${x(i)}" y="397" text-anchor="middle">${escapeDeck(label.slice(0, 18))}</text>`
    )
    .join('');
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const body =
    type === 'donut'
      ? (() => {
          const total = values.reduce((sum, v) => sum + v, 0);
          let offset = 0;
          return values
            .map((v, i) => {
              const size = (v * 100) / total;
              const ring = `<circle cx="309" cy="215" r="137" pathLength="100" fill="none" stroke="var(--accent)" stroke-opacity="${1 - i * 0.09}" stroke-width="56" stroke-dasharray="${Math.max(0, size - 1)} ${100 - Math.max(0, size - 1)}" stroke-dashoffset="${-offset}" transform="rotate(-90 309 215)"/>`;
              offset += size;
              return `${ring}<text x="580" y="${58 + i * 44}">${escapeDeck(labels[i]!)} · ${v}${escapeDeck(unit)}</text>`;
            })
            .join('');
        })()
      : `<line x1="65" x2="1050" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)" stroke-width="3"/>${type === 'line' ? `<polyline points="${points}" fill="none" stroke="var(--accent)" stroke-width="7"/>` : ''}${values
          .map(
            (v, i) =>
              (type === 'bar'
                ? `<rect x="${x(i) - width * 0.27}" y="${Math.min(y(0), y(v))}" width="${width * 0.54}" height="${Math.max(3, Math.abs(y(v) - y(0)))}" rx="8" fill="var(--accent)"/>`
                : `<circle cx="${x(i)}" cy="${y(v)}" r="9" fill="var(--accent)"/>`) +
              `<text x="${x(i)}" y="${y(v) - 20}" text-anchor="middle">${v}${escapeDeck(unit)}</text>`
          )
          .join('')}${legend}`;
  return `<svg viewBox="0 0 1110 420" role="img" aria-label="${escapeDeck(labels.map((label, i) => `${label}: ${values[i]}${unit}`).join('; '))}" fill="var(--ink)" font-size="24">${body}</svg>`;
}

type CleanOptions = {
  slide?: Pick<Slide, 'image' | 'alt' | 'chartSource'>;
  assets?: ReadonlyMap<string, string>;
  render?: boolean;
  editor?: boolean;
  writing?: boolean;
};
export function cleanSlideHtml(html: string, options: CleanOptions = {}) {
  const root = parseFragment(html.slice(0, 40_000));
  let unknown = false;
  let words = '';
  let slots = 0;
  const write = (node: Tree.Node, depth: number, inTable = false): string => {
    if (depth > 30) return '';
    if ('value' in node) {
      if (!inTable) words += ` ${node.value}`;
      return escapeDeck(node.value);
    }
    if (!('tagName' in node)) return '';
    const { tagName: tag, namespaceURI } = node;
    if (
      discard.has(tag) ||
      ['style', 'link', 'meta', 'aside', 'form'].includes(tag) ||
      node.attrs.some(
        ({ name }) =>
          name === 'data-speaker-notes' || name === 'data-editor-only'
      )
    )
      return '';
    if (namespaceURI !== svg && namespaceURI !== htm) return '';
    if (namespaceURI === svg && !staticSvg.has(tag)) return '';
    if (namespaceURI === htm && !staticTags.has(tag) && tag !== 'img')
      return '';
    let supplied = (attr(node, 'class') ?? '').split(/\s+/).filter(Boolean);
    if (supplied.some((value) => !classes.has(value))) unknown = true;
    supplied = supplied.filter((value) => classes.has(value));
    const klass = supplied.length ? ` class="${supplied.join(' ')}"` : '';
    const slot = attr(node, 'data-slot');
    const attrs = node.attrs
      .filter(
        ({ name, value }) =>
          (['colspan', 'rowspan'].includes(name) && /^[1-8]$/.test(value)) ||
          (namespaceURI === svg &&
            !name.startsWith('on') &&
            svgAttributes.has(name) &&
            value.length <= 5000 &&
            !/url\s*\(|[\\;{}]/i.test(value))
      )
      .map(({ name, value }) => ` ${name}="${escapeDeck(value)}"`)
      .join('');
    if (
      tag === 'img' ||
      (tag === 'div' && attr(node, 'data-picture-pending') !== undefined)
    ) {
      if (slot !== '1' || slots++) return '';
      if (!options.render) return `<img${klass} data-slot="1">`;
      const ref = options.slide?.image;
      const data = ref && options.assets?.get(ref);
      return data &&
        /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(data)
        ? `<img${klass} data-slot="1" width="960" height="840" data-sightline-image="${escapeDeck(ref)}" src="${data}" alt="${escapeDeck(options.slide?.alt ?? 'Slide illustration')}">`
        : options.writing || ref || options.editor
          ? `<div${klass} data-picture-pending${options.editor ? ' data-slot="1"' : ''}>${options.writing ? 'Making image…' : ''}</div>`
          : '';
    }
    const name = attr(node, 'data-icon');
    if ((tag === 'i' || tag === 'span') && name) {
      if (!Object.hasOwn(iconMap, name)) return '';
      return options.render
        ? `<span${klass} aria-hidden="true"${options.editor ? ` data-icon="${name}"` : ''}>${iconMap[name]}</span>`
        : `<i${klass} data-icon="${name}"></i>`;
    }
    const spec = attr(node, 'data-chart');
    if (tag === 'figure' && spec !== undefined) {
      const data = parseChart(spec, options.slide?.chartSource ?? []);
      return options.render
        ? `<figure${klass}${options.editor ? ` data-chart="${data ? escapeDeck(JSON.stringify(data)) : ''}"` : ''}>${data ? chartSvg(data) : '<div class="panel">Chart · [X]</div>'}</figure>`
        : `<figure${klass} data-chart="${data ? escapeDeck(JSON.stringify(data)) : ''}"></figure>`;
    }
    if (['br', 'hr'].includes(tag)) return `<${tag}${klass}>`;
    const children = node.childNodes
      .filter(
        (child) =>
          namespaceURI !== svg ||
          !('namespaceURI' in child) ||
          child.namespaceURI === svg
      )
      .map((child) => write(child, depth + 1, inTable || tag === 'table'))
      .join('');
    const editable =
      options.editor &&
      /^(h[1-6]|p|li|blockquote|td|th|figcaption|small|strong|span)$/.test(
        tag
      ) &&
      !node.childNodes.some(
        (child) =>
          'tagName' in child &&
          /^(h[1-6]|p|li|blockquote|td|th|figcaption|small|strong|span|i)$/.test(
            child.tagName
          )
      )
        ? ' contenteditable="true" spellcheck="true"'
        : '';
    return `<${tag}${klass}${attrs}${editable}>${children}</${tag}>`;
  };
  const clean = root.childNodes.map((node) => write(node, 0)).join('');
  return {
    html: clean,
    unknown,
    slots,
    wordCount: words.trim().split(/\s+/).filter(Boolean).length,
  };
}

export function sectionProposal(
  html: string,
  source: number[],
  maxWords: number,
  picture: boolean
) {
  const roots = parseFragment(html).childNodes.filter(
    (node): node is Tree.Element => 'tagName' in node
  );
  const first = roots[0];
  const title = first && attr(first, 'data-title')?.trim();
  if (
    roots.length !== 1 ||
    first?.tagName !== 'section' ||
    !title ||
    title.length > 120
  )
    return null;
  const raw = html.match(
    /^\s*<section\b(?:"[^"]*"|'[^']*'|[^'">])*>([\s\S]*)<\/section>\s*$/i
  )?.[1];
  if (!raw) return null;
  const clean = cleanSlideHtml(raw, { slide: { chartSource: source } });
  return clean.unknown ||
    clean.wordCount > maxWords ||
    !clean.wordCount ||
    (picture ? clean.slots !== 1 : clean.slots !== 0)
    ? null
    : { title, html: clean.html };
}

export function deckSystem(look: DeckLook, fonts = '') {
  return `${fonts}:root{--bg:${look.bg};--ink:${look.ink};--fg:var(--ink);--accent:${look.accent};--surface:color-mix(in srgb,var(--ink) 8%,var(--bg));--card:var(--surface);--muted:color-mix(in srgb,var(--ink) 80%,var(--bg));--line:color-mix(in srgb,var(--ink) 32%,var(--bg));--tint:var(--surface);--on-accent:var(--bg);--heading:${look.heading},sans-serif;--body:${look.body},sans-serif;--font-display:${look.pair ? 'DeckDisplay,' : ''}var(--heading);--font-body:${look.pair ? 'DeckBody,' : ''}var(--body);--radius:${look.radius ?? 24}px;--space:${look.space ?? 42}px;--step--1:27px;--step-0:34px;--step-1:42px;--step-2:53px;--step-3:66px;--step-4:83px;--step-5:104px;--step-6:143px}`;
}

export function starterSlide(
  title: string,
  layout: Slide['layout'],
  points: string[]
) {
  const heading = `<h1 class="display">${escapeDeck(title)}</h1>`;
  const text = points.map((point) => `<p>${escapeDeck(point)}</p>`);
  switch (layout) {
    case 'cards':
      return {
        composition: 'icon-cards',
        html: `${heading}<div class="grid-3">${text.map((item) => `<article class="card">${item}</article>`).join('')}</div>`,
      } as const;
    case 'numbers':
      return {
        composition: 'figures',
        html: `${heading}<div class="grid-3">${text.map((item) => `<article class="stat">${item}</article>`).join('')}</div>`,
      } as const;
    case 'image':
      return {
        composition: 'photo-split',
        html: `<div class="split"><div class="copy">${heading}${text.join('')}</div><img class="photo" data-slot="1"></div>`,
      } as const;
    case 'timeline':
      return {
        composition: 'timeline',
        html: `${heading}<div class="timeline">${text.map((item) => `<div class="step">${item}</div>`).join('')}</div>`,
      } as const;
    case 'quote':
      return {
        composition: 'quotation',
        html: `${heading}<blockquote class="quote">${text.join('')}</blockquote>`,
      } as const;
    case 'closing':
      return {
        composition: 'divider-slide',
        html: `<div class="stack bg-accent">${heading}${text.join('')}</div>`,
      } as const;
    default:
      return {
        composition: 'statement',
        html: `${heading}<div class="stack">${text.join('')}</div>`,
      } as const;
  }
}

export const deckBaseV2 = `
.slide[data-v="2"]{display:block;padding:0;background:var(--bg);color:var(--ink);font:var(--step-0)/1.24 var(--font-body)}
.slide[data-v="2"]::before{display:none}
.stage-content{position:absolute;inset:0;display:grid;align-content:center;gap:var(--space);padding:96px;transform:scale(var(--fit,1));transform-origin:center}
.stage-content :is(h1,h2,h3,h4,p,ul,ol,figure,blockquote){margin:0}
.stage-content :is(h1,h2,h3,.display){font-family:var(--font-display);font-weight:700;letter-spacing:-.045em;line-height:1.04;max-width:none;text-wrap:balance}
.stage-content :is(h1,.display){font-size:var(--step-5)}
.stage-content h2{font-size:var(--step-3)}.stage-content h3{font-size:var(--step-1)}
.stage-content .lead{font-size:var(--step-1);max-width:28ch;color:inherit}
.stage-content :is(.kicker,.caption,.badge){font-size:var(--step--1)}
.stage-content .kicker{letter-spacing:.11em;font-weight:700;color:var(--accent)}
.stage-content .split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.92fr);align-items:center;gap:calc(var(--space) * 1.6)}
.stage-content .split :is(h1,.display){font-size:var(--step-4)}
.stage-content :is(.copy,.stack,.timeline,.steps){display:grid;gap:var(--space);align-content:center}
.stage-content :is(.grid-2,.grid-3,.grid-4,.mosaic){display:grid;gap:var(--space);align-items:stretch}
.stage-content :is(.grid-2,.mosaic){grid-template-columns:repeat(2,minmax(0,1fr))}
.stage-content .grid-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.stage-content .grid-4{grid-template-columns:repeat(4,minmax(0,1fr))}
.stage-content :is(.card,.panel,.stat){display:grid;align-content:start;gap:20px;border:2px solid var(--line);border-radius:var(--radius);background:var(--surface);padding:36px}
.stage-content .stat-value{font:700 var(--step-6)/1 var(--font-display);letter-spacing:-.055em;color:var(--accent)}
.stage-content .row{display:flex;align-items:center;gap:28px}.stage-content .row>svg,.stage-content span>svg{flex:none;width:52px;height:52px}
.stage-content .icon-tile{display:grid;place-items:center;width:80px;height:80px;background:var(--surface);border:2px solid var(--line);border-radius:var(--radius);color:var(--ink);flex:none}
.stage-content .icon-tile svg{width:50px;height:50px}
.stage-content .photo{display:block;width:100%;height:640px;object-fit:cover;border-radius:var(--radius);background:var(--surface)}
.stage-content :is(.grid-2,.mosaic,.grid-3,.grid-4) .photo{height:390px}
.stage-content .photo-bleed{position:absolute;inset:0;width:100%;height:100%;border-radius:0;object-fit:cover}
.stage-content [data-picture-pending]{display:grid;place-items:center;background:var(--surface);color:var(--muted)}
.stage-content [data-picture-pending]:not(:empty){align-content:center;gap:18px}
.stage-content [data-picture-pending]:not(:empty)::before{content:"";width:52px;height:52px;border:5px solid var(--line);border-top-color:var(--accent);border-radius:50%}
@media(prefers-reduced-motion:no-preference){.stage-content [data-picture-pending]:not(:empty)::before{animation:deck-picture 1.1s linear infinite}}
@keyframes deck-picture{to{transform:rotate(360deg)}}
.stage-content .bg-image{position:absolute;inset:0;display:grid;align-content:end;gap:26px;padding:96px;background:linear-gradient(90deg,#121212e8,#12121259 70%,#12121225);color:white}
.stage-content .bg-image :is(.display,.lead,.kicker){max-width:1150px;color:inherit}
.stage-content .bg-accent{background:var(--ink);color:var(--bg);padding:64px;border-radius:var(--radius)}
.stage-content .steps{grid-auto-columns:minmax(0,1fr);grid-auto-flow:column}
.stage-content .steps .step:not(:last-child){position:relative}
.stage-content .steps .step:not(:last-child)::after{content:"";position:absolute;top:-4px;left:100%;width:var(--space);height:4px;background:var(--line)}
.stage-content :is(.step,.timeline>*){border-top:4px solid var(--accent);padding:24px 0;display:grid;align-content:start;gap:18px}
.stage-content .timeline{grid-template-columns:repeat(2,minmax(0,1fr))}
.stage-content .compare,.stage-content table{width:100%;border-collapse:collapse;font-size:var(--step--1);text-align:left}
.stage-content :is(th,td){padding:20px 24px;border-bottom:2px solid var(--line)}
.stage-content th{background:var(--surface);font-weight:700}
.stage-content figure[data-chart],.stage-content figure>svg{width:min(100%,1400px);max-height:570px}
.stage-content .quote{font:var(--step-4)/1.09 var(--font-display);max-width:27ch;border-inline-start:7px solid var(--accent);padding-inline-start:42px}
.stage-content .divider{height:3px;background:var(--line);border:0}.stage-content .center{text-align:center;justify-items:center}
.stage-content .align-start{align-items:start}.stage-content>*{min-width:0;overflow-wrap:anywhere}
.stage-content .split:not(:has(img,[data-picture-pending])):has(>.copy:only-child){grid-template-columns:minmax(0,1fr)}
.slide[data-v="2"][data-active]{display:block}
.slide[data-v="2"][data-single]:not([data-active]){display:none}`;
