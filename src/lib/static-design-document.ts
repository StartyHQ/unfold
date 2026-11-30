import {
  designImageAttribute,
  type EmbeddedDesignImage,
} from './design-image.ts';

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
  'svg',
  'template',
  'video',
]);

export function designImageReference(source: string) {
  const input = document.createElement('template');
  input.innerHTML = source;
  return (
    input.content
      .querySelector(`img[${designImageAttribute}]`)
      ?.getAttribute(designImageAttribute) ?? null
  );
}

export function staticDesignDocument(
  source: string,
  image?: EmbeddedDesignImage & { reference: string }
) {
  const input = document.createElement('template');
  input.innerHTML = source;
  const output = document.createElement('div');
  const styles: string[] = [];
  let title = 'Sightline design';
  let imagePlaced = false;

  function copy(node: Node, parent: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ''));
      return;
    }
    if (
      !(node instanceof Element) ||
      node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    )
      return;
    const tag = node.localName;
    if (tag === 'title') {
      title = node.textContent?.trim().slice(0, 140) || title;
      return;
    }
    if (tag === 'style') {
      styles.push((node.textContent ?? '').replace(/<(?=\/style)/gi, '\\3c '));
      return;
    }
    if (discard.has(tag)) return;
    const isImage = tag === 'img';
    if (
      isImage &&
      (!image ||
        imagePlaced ||
        node.getAttribute(designImageAttribute) !== image.reference)
    )
      return;
    const kept = tags.has(tag) || isImage ? document.createElement(tag) : null;
    if (kept) {
      for (const { name, value } of node.attributes) {
        if (attributes.has(name) || /^aria-[a-z-]+$/.test(name))
          kept.setAttribute(name, value);
      }
      if (tag === 'button') kept.setAttribute('type', 'button');
      if (isImage && image) {
        imagePlaced = true;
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
  const escapedTitle = document.createElement('span');
  escapedTitle.textContent = title;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapedTitle.innerHTML}</title>
<style>img{max-width:100%;height:auto}
${styles.join('\n')}</style>
</head>
<body>${output.innerHTML}</body>
</html>`;
}
