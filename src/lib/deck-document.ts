import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import {
  deckHeight,
  deckWidth,
  lookSchema,
  slideSchema,
  type DeckLook,
  type Slide,
} from './deck.ts';

const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const elements = (node: Tree.ParentNode) =>
  node.childNodes.filter((child): child is Tree.Element => 'tagName' in child);
const attr = (node: Tree.Element, name: string) =>
  node.attrs.find((a) => a.name === name)?.value;
const find = (node: Tree.ParentNode | undefined, tag: string) =>
  node && elements(node).find((child) => child.tagName === tag);
const text = (node: Tree.Node | undefined): string =>
  !node
    ? ''
    : 'value' in node
      ? node.value
      : 'childNodes' in node
        ? node.childNodes.map(text).join('')
        : '';

export function readDeck(html: string) {
  const root = find(parse(html), 'html');
  const head = find(root, 'head');
  const stage = find(find(root, 'body'), 'main');
  if (!stage) return null;
  try {
    const look = lookSchema.parse(JSON.parse(attr(stage, 'data-look') ?? ''));
    const slides = elements(stage)
      .filter((node) => node.tagName === 'section')
      .map((node) => {
        const content = find(node, 'div');
        const points = find(content, 'ul');
        const photo = find(node, 'img');
        return slideSchema.parse({
          id: attr(node, 'data-slide-id'),
          layout: attr(node, 'data-layout'),
          title: text(find(content, 'h1')),
          points: points ? elements(points).map(text) : [],
          notes: text(find(node, 'aside')),
          image: photo && attr(photo, 'data-sightline-image'),
          alt: photo && attr(photo, 'alt'),
        });
      });
    if (
      !slides.length ||
      slides.length > 20 ||
      new Set(slides.map(({ id }) => id)).size !== slides.length
    )
      return null;
    return { title: text(find(head, 'title')), look, slides };
  } catch {
    return null;
  }
}

export function deckDocument(
  title: string,
  look: DeckLook,
  slides: readonly Slide[],
  options: {
    active?: string;
    notes?: boolean;
    assets?: ReadonlyMap<string, string>;
    editor?: boolean;
  } = {}
) {
  const safe = lookSchema.parse(look);
  const edit = options.editor
    ? ' contenteditable="true" spellcheck="true"'
    : '';
  const rules = `:root{--bg:${safe.bg};--fg:${safe.ink};--accent:${safe.accent};--muted:color-mix(in srgb,var(--fg) 75%,var(--bg));--card:color-mix(in srgb,var(--accent) 9%,var(--bg));--heading:${safe.heading},sans-serif;--body:${safe.body},sans-serif}
    *{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--bg)}.deck{margin:0;padding:0}
    .slide{position:relative;width:${deckWidth}px;height:${deckHeight}px;overflow:hidden;display:flex;flex-direction:column;justify-content:center;padding:100px 128px;color:var(--fg);background:var(--bg);font:42px/1.22 var(--body)}
    .slide::before{content:"";position:absolute;left:128px;top:76px;width:94px;height:10px;background:var(--accent)}
    .slide-copy{position:relative;z-index:1;min-width:0;max-width:100%}
    h1{margin:0 0 48px;font:700 76px/1.08 var(--heading);letter-spacing:-.035em;overflow-wrap:anywhere}
    ul{list-style:none;margin:0;padding:0;display:grid;gap:20px}li{margin:0;color:var(--muted);overflow-wrap:anywhere}
    [data-layout=title] h1,[data-layout=closing] h1{font-size:96px;max-width:1520px}
    [data-layout=list] li,[data-layout=image] li{border-inline-start:8px solid var(--accent);padding-inline-start:28px}
    [data-layout=cards] ul,[data-layout=numbers] ul,[data-layout=timeline] ul{grid-auto-columns:minmax(0,1fr);grid-auto-flow:column}
    [data-layout=cards] li,[data-layout=numbers] li,[data-layout=timeline] li{padding:32px;font-size:36px;background:var(--card);border-block-start:8px solid var(--accent)}
    [data-layout=numbers] li{font-size:40px;font-weight:700;color:var(--fg)}
    [data-layout=quote] li{font-size:55px;font-style:italic}
    .has-image .slide-copy{max-width:55%}.slide-photo{position:absolute;right:100px;top:150px;width:39%;height:780px;object-fit:cover;border-radius:24px}
    .has-image h1{font-size:68px}.has-image li{font-size:36px}.has-image ul{grid-auto-flow:row;grid-auto-columns:auto}.has-image [contenteditable]{max-width:100%}
    .slide.compact h1{font-size:64px;margin-bottom:32px}.slide.compact li{font-size:28px}.slide.compact ul{gap:12px}
    [contenteditable]:empty::before{content:"Add a point";opacity:.7}
    ${options.notes === false ? '' : '[data-speaker-notes]{display:none!important}'}
    [contenteditable]:focus{outline:4px solid var(--accent);outline-offset:8px}
    ${options.active ? '.slide{display:none}.slide[data-active]{display:flex}html,body{overflow:hidden}' : ''}
    @page{size:1920px 1080px;margin:0}@media print{.slide{break-after:page}.slide:last-child{break-after:auto}*{print-color-adjust:exact}}`;
  const sections = slides
    .map((slide) => {
      const src = slide.image && options.assets?.get(slide.image);
      const embedded =
        src && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src)
          ? src
          : '';
      const points =
        options.editor && slide.points.length < 4
          ? [...slide.points, '']
          : slide.points;
      const compact =
        slide.title.length > 82 ||
        slide.points.reduce((sum, point) => sum + point.length, 0) > 265;
      return `<section class="slide${slide.image ? ' has-image' : ''}${compact ? ' compact' : ''}" data-slide-id="${slide.id}" data-layout="${slide.layout}"${options.active === slide.id ? ' data-active' : ''}><div class="slide-copy"><h1${edit}>${esc(slide.title)}</h1><ul>${points.map((point) => `<li${edit}>${esc(point)}</li>`).join('')}</ul></div>${slide.image ? `<img class="slide-photo" width="749" height="780" data-sightline-image="${esc(slide.image)}"${embedded ? ` src="${embedded}"` : ''} alt="${esc(slide.alt || 'Slide image')}">` : ''}${options.notes === false ? '' : `<aside data-speaker-notes hidden>${esc(slide.notes)}</aside>`}</section>`;
    })
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(title)}</title><style>${rules}</style></head><body><main class="deck" data-look="${esc(JSON.stringify(safe))}">${sections}</main></body></html>`;
}

export function publicDeck(html: string, title: string) {
  const deck = readDeck(html);
  if (!deck) return null;
  return deckDocument(title, deck.look, deck.slides, { notes: false });
}
