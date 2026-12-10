import {
  designImageAttribute,
  type EmbeddedDesignImage,
} from './design-image.ts';
import type { DesignImagePlacement } from './design-studio.ts';
import { designRootTags } from './color-schemes.js';
import { designLink } from './design-manual.ts';

// An AI reply is untrusted. Parse it inertly and rebuild only presentational
// markup. The only img we emit uses decoded bytes from an approved tool file.
const tags = new Set(
  'a abbr article aside b blockquote br button caption cite code dd details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i kbd li main mark meter nav ol p pre progress s samp section small span strong sub summary sup table tbody td th thead time tr u ul'.split(
    ' '
  )
);
const attributes = new Set(
  'class colspan datetime dir id lang max min open role rowspan scope style tabindex title value'.split(
    ' '
  )
);
const discard = new Set([
  'audio',
  'canvas',
  'embed',
  'iframe',
  'math',
  'noscript',
  'object',
  'script',
  'template',
  'video',
]);
const svgNamespace = 'http://www.w3.org/2000/svg';
const staticSvg = new Set(
  'svg g defs symbol use path circle rect ellipse line polyline polygon text tspan title desc linearGradient radialGradient stop clipPath mask pattern filter feFlood feGaussianBlur feOffset feComposite feColorMatrix feMerge feMergeNode feDiffuseLighting feSpecularLighting feDistantLight fePointLight feSpotLight'.split(
    ' '
  )
);
const canonicalSvgTag = new Map(
  Array.from(staticSvg, (tag) => [tag.toLowerCase(), tag])
);
const svgAttributes = new Set(
  'viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr d points transform gradientTransform gradientUnits spreadMethod offset fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stop-color stop-opacity color clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits opacity display visibility vector-effect text-anchor dominant-baseline dx dy patternUnits patternContentUnits patternTransform filter filterUnits primitiveUnits in in2 result stdDeviation operator type values flood-color flood-opacity lighting-color surfaceScale diffuseConstant specularConstant specularExponent azimuth elevation z'.split(
    ' '
  )
);
const rootsOf = new WeakMap<
  HTMLTemplateElement,
  { html?: string; body?: string }
>();

function parseDesign(source: string, dom: Document) {
  const input = dom.createElement('template');
  input.innerHTML = source;
  rootsOf.set(input, designRootTags(source));
  return input;
}

function imageReference(node: Element) {
  return (
    node.getAttribute(designImageAttribute) ??
    node.getAttribute('src') ??
    ''
  ).trim();
}

function discarded(node: Element) {
  for (let parent: Element | null = node; parent; parent = parent.parentElement)
    if (
      discard.has(parent.localName) ||
      parent.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    )
      return true;
  return false;
}

export function designImageReferences(input: HTMLTemplateElement) {
  return [
    ...new Set(
      Array.from(input.content.querySelectorAll('img'), (node) =>
        discarded(node) ? '' : imageReference(node)
      ).filter(Boolean)
    ),
  ];
}

export type DesignImageEdit = {
  placements: DesignImagePlacement[];
  newImages: ReadonlySet<string>;
};

// Replay image-only replies against the last full design. A reply may fill
// only an empty slot and only with a real file from that turn.
export function prepareDesignImages(
  source: string,
  edits: readonly DesignImageEdit[],
  approved: ReadonlySet<string>,
  ready?: ReadonlyMap<string, EmbeddedDesignImage>,
  dom: Document = document
) {
  const input = parseDesign(source, dom);
  let missed = 0;
  const used = new Set(designImageReferences(input));
  for (const { placements, newImages } of edits) {
    // A later attempt may successfully fill a slot an earlier turn missed.
    // Keep feedback about the latest edit, not old failed attempts.
    missed = placements.length ? 0 : 1;
    for (const { selector, url, alt } of placements) {
      if (!url || !newImages.has(url) || used.has(url)) {
        missed++;
        continue;
      }
      let slot: Element | undefined;
      try {
        const matches = input.content.querySelectorAll(selector);
        if (matches.length === 1) slot = matches[0];
      } catch {
        // An invalid selector is an unfilled slot, not a broken preview.
      }
      if (!slot || discarded(slot)) {
        missed++;
        continue;
      }
      const isImage = slot.localName === 'img';
      const emptyContainer =
        ['div', 'span', 'figure'].includes(slot.localName) &&
        Array.from(slot.querySelectorAll('*')).every(
          (child) =>
            discarded(child) ||
            (['span', 'i'].includes(child.localName) &&
              !child.hasAttribute('role') &&
              !child.hasAttribute('tabindex'))
        ) &&
        /^(?:(?:(?:hero |product |card )?(?:image|photo|picture|illustration)(?: placeholder| slot| goes here)?|placeholder)(?: \d+)?[.!]?)?$/i.test(
          slot.textContent?.trim() ?? ''
        );
      if (!(isImage ? !approved.has(imageReference(slot)) : emptyContainer)) {
        missed++;
        continue;
      }
      if (ready && !ready.has(url)) continue;
      const img = isImage ? slot : dom.createElement('img');
      img.setAttribute(designImageAttribute, url);
      img.setAttribute('alt', alt);
      if (!isImage) {
        img.setAttribute(
          'style',
          'display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit'
        );
        slot.replaceChildren(img);
      }
      used.add(url);
    }
  }
  return { input, missed };
}

export function staticDesignDocument(
  input: HTMLTemplateElement,
  images: ReadonlyMap<string, EmbeddedDesignImage>,
  editor = false,
  publication?: {
    dom: Document;
    urls: ReadonlyMap<string, string>;
    title: string;
  }
) {
  const dom = publication?.dom ?? document;
  const output = dom.createElement('div');
  const styles: string[] = [];
  const repairs: string[] = [];
  let title = 'Unfold design';
  const numbers = new Map(
    editor
      ? [...input.content.querySelectorAll('*')].map((node, index) => [
          node,
          String(index),
        ])
      : []
  );

  function copyAttributes(from: Element, to: Element, svg = false) {
    for (const { name, value } of from.attributes) {
      if (
        attributes.has(name) ||
        /^aria-[a-z-]+$/.test(name) ||
        (svg && svgAttributes.has(name))
      )
        to.setAttribute(name, value);
      if (
        svg &&
        from.localName === 'use' &&
        /^(?:xlink:)?href$/.test(name) &&
        /^#[\w:.-]+$/.test(value)
      )
        to.setAttribute('href', value);
    }
  }

  function rootAttributes(opening?: string) {
    if (!opening) return '';
    const template = dom.createElement('template');
    template.innerHTML = opening.replace(/^<(?:body|html)/i, '<div') + '</div>';
    const node = template.content.firstElementChild;
    const safe = dom.createElement('div');
    if (node) copyAttributes(node, safe);
    return safe.outerHTML.slice(4, -7);
  }

  function copy(node: Node, parent: Node) {
    if (node.nodeType === 3) {
      parent.appendChild(dom.createTextNode(node.textContent ?? ''));
      return;
    }
    if (!isElement(node)) return;
    if (node.namespaceURI === svgNamespace) {
      const tag = publication
        ? canonicalSvgTag.get(node.localName)
        : staticSvg.has(node.localName)
          ? node.localName
          : undefined;
      if (!tag) return;
      const kept = dom.createElementNS(svgNamespace, tag);
      copyAttributes(node, kept, true);
      parent.appendChild(kept);
      for (const child of node.childNodes)
        if (!isElement(child) || child.namespaceURI === svgNamespace)
          copy(child, kept);
      return;
    }
    if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    const tag = node.localName;
    if (tag === 'title') {
      title = node.textContent?.trim().slice(0, 140) || title;
      return;
    }
    if (tag === 'style') {
      const safe = dom.createElement('style');
      const media = node.getAttribute('media');
      if (media) safe.setAttribute('media', media);
      safe.textContent = (node.textContent ?? '').replace(
        /<(?=\/style)/gi,
        '\\3c '
      );
      if (node.hasAttribute('data-unfold-scheme-fixes')) {
        safe.setAttribute('data-unfold-scheme-fixes', '');
        repairs.push(safe.outerHTML);
      } else {
        if (node.hasAttribute('data-unfold-scheme-fonts'))
          safe.setAttribute('data-unfold-scheme-fonts', '');
        if (node.hasAttribute('data-unfold-scheme-surface'))
          safe.setAttribute('data-unfold-scheme-surface', '');
        styles.push(safe.outerHTML);
      }
      return;
    }
    if (discard.has(tag)) return;
    const isImage = tag === 'img';
    const image = isImage ? images.get(imageReference(node)) : undefined;
    const publicUrl = isImage
      ? publication?.urls.get(imageReference(node))
      : undefined;
    if (isImage && !image && !publicUrl && !editor) return;
    const kept = tags.has(tag) || isImage ? dom.createElement(tag) : null;
    if (kept) {
      copyAttributes(node, kept);
      if (editor) {
        const number = numbers.get(node);
        if (number !== undefined)
          kept.setAttribute('data-unfold-editor-node', number);
        const href =
          node.getAttribute('href') ?? node.getAttribute('data-design-href');
        if ((tag === 'a' || tag === 'button') && href)
          kept.setAttribute('data-unfold-editor-href', href);
        if (isImage) {
          kept.setAttribute('data-unfold-editor-image', imageReference(node));
          kept.setAttribute('alt', node.getAttribute('alt') ?? '');
        }
      }
      if (tag === 'button') kept.setAttribute('type', 'button');
      if (tag === 'a' && publication) {
        const href = designLink(
          node.getAttribute('href') ??
            node.getAttribute('data-design-href') ??
            ''
        );
        if (href.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(href)) {
          kept.setAttribute('href', href);
          if (/^https?:/i.test(href)) {
            kept.setAttribute('target', '_blank');
            kept.setAttribute('rel', 'noopener noreferrer');
          }
        }
      }
      if (publicUrl) {
        kept.setAttribute('src', publicUrl);
        kept.setAttribute('alt', node.getAttribute('alt') ?? '');
        kept.setAttribute('decoding', 'async');
        for (const attr of ['width', 'height']) {
          const dimension = node.getAttribute(attr) ?? '';
          if (/^[1-9]\d{0,4}$/.test(dimension))
            kept.setAttribute(attr, dimension);
        }
      }
      if (isImage && image) {
        kept.setAttribute('src', image.data);
        kept.setAttribute(
          'alt',
          node.getAttribute('alt') ?? 'Generated illustration'
        );
        kept.setAttribute('width', String(image.width));
        kept.setAttribute('height', String(image.height));
      }
      parent.appendChild(kept);
    }
    for (const child of node.childNodes) copy(child, kept ?? parent);
  }

  for (const child of input.content.childNodes) copy(child, output);
  const escapedTitle = dom.createElement('span');
  escapedTitle.textContent = publication?.title ?? title;
  const roots = rootsOf.get(input);
  const root = rootAttributes(roots?.html);
  return `<!doctype html>
<html${root.includes(' lang=') ? '' : ' lang="en"'}${root}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${publication ? 'https:' : 'data:'}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapedTitle.innerHTML}</title>
<style>img{max-width:100%;height:auto}</style>
${styles.join('\n')}
${repairs.join('\n')}
</head>
<body${rootAttributes(roots?.body)}>${output.innerHTML}</body>
</html>`;
}

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}
