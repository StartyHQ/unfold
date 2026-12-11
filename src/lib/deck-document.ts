import { parse, serialize, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import {
  deckHeight,
  deckWidth,
  lookSchema,
  slideSchema,
  type DeckLook,
  type Slide,
} from './deck.ts';
import {
  cleanSlideHtml,
  deckBaseV2,
  deckSystem,
  publicChartValues,
} from './deck-html.ts';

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
    const system =
      head &&
      elements(head).find(
        (node) =>
          node.tagName === 'style' &&
          attr(node, 'data-deck-system') !== undefined
      );
    const look = lookSchema.parse(
      JSON.parse(
        (system && attr(system, 'data-look')) ?? attr(stage, 'data-look') ?? ''
      )
    );
    const slides = elements(stage)
      .filter((node) => node.tagName === 'section')
      .map((node) => {
        if (attr(node, 'data-v') === '2') {
          const content = find(node, 'div');
          return slideSchema.parse({
            id: attr(node, 'data-slide-id'),
            title: attr(node, 'data-title'),
            layout: attr(node, 'data-legacy-layout') ?? 'list',
            composition: attr(node, 'data-layout'),
            points: [],
            notes: text(find(node, 'aside')),
            html: content ? serialize(content) : '',
            image: attr(node, 'data-image-ref'),
            alt: attr(node, 'data-image-alt'),
            fit: attr(node, 'data-fit')
              ? Number(attr(node, 'data-fit'))
              : undefined,
            chartSource: JSON.parse(attr(node, 'data-chart-source') ?? '[]'),
          });
        }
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
          imagePlacement: attr(node, 'data-image-placement'),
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
    render?: boolean;
    fonts?: string;
    writing?: boolean;
  } = {}
) {
  const safe = lookSchema.parse(look);
  const edit = options.editor
    ? ' contenteditable="true" spellcheck="true"'
    : '';
  const premium = safe.edition
    ? `
    :root{--muted:var(--fg);--line:color-mix(in srgb,var(--fg) 26%,var(--bg));--tint:color-mix(in srgb,var(--accent) 7%,var(--bg))}
    .slide{padding:112px 124px;font-size:40px;line-height:1.3}
    .slide::before{left:124px;top:76px;width:56px;height:7px}
    .slide h1{font-size:82px;line-height:1.01;margin-bottom:52px;max-width:1420px;text-wrap:balance}
    .slide h1:last-child,.slide h1:has(+ ul:empty){margin-bottom:0}
    .slide ul{gap:0}
    .slide li{max-width:1300px}
    .slide[data-layout=title] h1,.slide[data-layout=closing] h1{font-size:112px;letter-spacing:-.055em;max-width:1380px}
    .slide:is([data-layout=title],[data-layout=closing]) li{max-width:920px;margin-bottom:16px}
    .slide:not(.has-image)[data-layout=closing]{background:var(--fg);color:var(--bg)}
    .slide:not(.has-image)[data-layout=closing] li{color:var(--bg)}
    .slide:not(.has-image)[data-layout=closing]::before{background:var(--bg)}
    .slide:is([data-layout=list],[data-layout=image]) li{padding:22px 0;border:0;border-top:2px solid var(--line)}
    .slide:is([data-layout=cards],[data-layout=numbers],[data-layout=timeline]) ul{gap:32px}
    .slide:is([data-layout=cards],[data-layout=numbers],[data-layout=timeline]) li{padding:28px 0;background:none;border:0;border-top:3px solid var(--line);font-size:35px;font-weight:400}
    .slide[data-layout=cards] li{padding:32px;background:var(--tint);border:0;border-top:4px solid var(--accent)}
    .slide[data-layout=timeline] ul{counter-reset:step}
    .slide[data-layout=timeline] li:before{counter-increment:step;content:counter(step,decimal-leading-zero);display:block;font:700 30px/1.1 var(--body);color:var(--fg);margin-bottom:26px}
    .slide[data-layout=quote] li{font:italic 48px/1.22 var(--heading);padding-left:32px;border-left:6px solid var(--accent);margin-bottom:18px}
    .slide-number{display:block;color:var(--fg);font:700 86px/.98 var(--heading);letter-spacing:-.045em;margin-bottom:16px}
    .deck[data-edition=precision] .slide:not(.has-image)::before{width:calc(100% - 248px);height:3px}
    .deck[data-edition=precision] .slide h1{letter-spacing:-.052em}
    .deck[data-edition=immersive] .slide:not(.has-image)[data-layout=title]{background:var(--tint)}
    .deck[data-edition=immersive] .slide[data-layout=cards] li{border:0;border-inline-start:5px solid var(--accent)}
    .deck[data-edition=editorial] .slide h1{font-weight:500}
    .slide.has-image .slide-copy{width:49%;max-width:none}
    .slide.has-image h1{font-size:72px;text-wrap:wrap;margin-bottom:36px}
    .slide.has-image[data-layout=title] h1{font-size:96px}
    .slide.has-image li{font-size:34px;margin:0 0 14px;padding:0;border:0;background:none}
    .slide.has-image ul{gap:0}
    .slide.has-image .slide-number{font-size:48px}
    .slide .slide-photo{inset:106px 110px auto auto;width:42%;height:868px;border-radius:0;object-position:center}
    .slide[data-image-placement=bleed] .slide-photo{inset:0 0 0 auto;width:46%;height:100%}
    .slide[data-image-placement=left] .slide-photo{right:auto;left:110px}
    .slide[data-image-placement=left] .slide-copy{align-self:flex-end}
    .slide[data-image-placement=left]::before{left:auto;right:840px}
    .slide.compact h1,.slide.has-image.compact h1{font-size:62px;margin-bottom:30px}
    .slide.compact li,.slide.has-image.compact li{font-size:30px}
    .slide.dense h1,.slide.has-image.dense h1{font-size:52px;margin-bottom:24px}
    .slide.dense li,.slide.has-image.dense li{font-size:26px}
  `
    : '';
  const rules = `*{box-sizing:border-box}html,body{margin:0;padding:0;background:var(--bg)}.deck{margin:0;padding:0}
    .slide:not([data-v]){--muted:color-mix(in srgb,var(--fg) 75%,var(--bg));--card:color-mix(in srgb,var(--accent) 9%,var(--bg))}
    .deck[data-edition] .slide:not([data-v]){--muted:var(--fg);--tint:color-mix(in srgb,var(--accent) 7%,var(--bg));--line:color-mix(in srgb,var(--fg) 26%,var(--bg))}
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
    ${premium}
    [contenteditable]:empty::before{content:"Add a point";opacity:.7}
    ${options.notes === false ? '' : '[data-speaker-notes]{display:none!important}'}
    [contenteditable]:focus{outline:4px solid var(--accent);outline-offset:8px}
    ${options.active ? '.slide{display:none}.slide[data-active]{display:flex}html,body{overflow:hidden}' : ''}
    @page{size:1920px 1080px;margin:0}@media print{.slide{break-after:page}.slide:last-child{break-after:auto}*{print-color-adjust:exact}}`;
  const sections = slides
    .map((slide) => {
      if (slide.html !== undefined && slide.composition) {
        const content = cleanSlideHtml(slide.html, {
          slide,
          assets: options.assets,
          editor: options.editor,
          writing: options.writing,
          render: Boolean(
            options.render || options.active || options.assets || options.editor
          ),
        });
        const stored =
          !options.active &&
          !options.render &&
          !options.editor &&
          !options.assets;
        const fit = slide.fit ?? 1;
        return `<section class="slide" data-v="2" data-slide-id="${slide.id}" data-title="${esc(slide.title)}" data-layout="${slide.composition}" data-legacy-layout="${slide.layout}"${stored && slide.image ? ` data-image-ref="${esc(slide.image)}" data-image-alt="${esc(slide.alt ?? '')}"` : ''}${stored && slide.chartSource?.length ? ` data-chart-source="${esc(JSON.stringify(slide.chartSource))}"` : ''}${fit !== 1 ? ` data-fit="${fit}"` : ''}${options.active ? ' data-single' : ''}${options.active === slide.id ? ' data-active' : ''}><div class="stage-content"${fit !== 1 ? ` style="--fit:${fit}"` : ''}>${content.html}</div>${options.notes === false ? '' : `<aside data-speaker-notes hidden>${esc(slide.notes)}</aside>`}</section>`;
      }
      const src = slide.image && options.assets?.get(slide.image);
      const embedded =
        src && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src)
          ? src
          : '';
      const points =
        options.editor && slide.points.length < 4
          ? [...slide.points, '']
          : slide.points;
      const size = slide.points.reduce((sum, point) => sum + point.length, 0);
      const compact = slide.title.length > 82 || size > 265;
      const dense = Boolean(
        safe.edition && (size > 420 || (slide.title.length > 100 && size > 320))
      );
      const placement =
        slide.imagePlacement &&
        slideSchema.shape.imagePlacement.parse(slide.imagePlacement);
      const pointMarkup = (point: string) => {
        if (safe.edition && slide.layout === 'numbers') {
          const match =
            /^([−+-]?(?:[$£€¥])?\d[\d,.]*(?:[%×xKMB])?)(\s+.+)$/u.exec(point);
          if (match && match[1]!.length <= 12)
            return `<span class="slide-number">${esc(match[1]!)}</span>${esc(match[2]!)}`;
        }
        return esc(point);
      };
      return `<section class="slide${slide.image ? ' has-image' : ''}${compact ? ' compact' : ''}${dense ? ' dense' : ''}" data-slide-id="${slide.id}" data-layout="${slide.layout}"${slide.image && placement ? ` data-image-placement="${placement}"` : ''}${options.active === slide.id ? ' data-active' : ''}><div class="slide-copy"><h1${edit}>${esc(slide.title)}</h1><ul>${points.map((point) => `<li${edit}>${pointMarkup(point)}</li>`).join('')}</ul></div>${slide.image ? `<img class="slide-photo" width="${placement === 'bleed' ? 883 : safe.edition ? 806 : 749}" height="${placement === 'bleed' ? 1080 : safe.edition ? 868 : 780}" data-sightline-image="${esc(slide.image)}"${embedded ? ` src="${embedded}"` : ''} alt="${esc(slide.alt || 'Slide image')}">` : ''}${options.notes === false ? '' : `<aside data-speaker-notes hidden>${esc(slide.notes)}</aside>`}</section>`;
    })
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(title)}</title><style>${rules}${deckBaseV2}</style><style data-deck-system data-look="${esc(JSON.stringify(safe))}">${deckSystem(safe, options.fonts)}</style></head><body><main class="deck"${safe.edition ? ` data-edition="${safe.edition}"` : ''}>${sections}</main></body></html>`;
}

export function publicDeck(html: string, title: string) {
  const deck = readDeck(html);
  if (!deck) return null;
  return deckDocument(
    title,
    deck.look,
    deck.slides.map((slide) => ({
      ...slide,
      chartSource: slide.html
        ? publicChartValues(slide.html, slide.chartSource ?? [])
        : undefined,
    })),
    { notes: false }
  );
}
