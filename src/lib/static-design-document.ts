// An AI reply is untrusted. Parse it in an inert template, then rebuild only
// presentational HTML. No URL-bearing attributes, embedded content or handlers
// are copied. The preview is also sandboxed and both versions deny network use.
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

export function staticDesignDocument(source: string) {
  const input = document.createElement('template');
  input.innerHTML = source;
  const output = document.createElement('template');
  const styles: string[] = [];
  let title = 'Sightline design';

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
      styles.push((node.textContent ?? '').replace(/<\/style/gi, ''));
      return;
    }
    if (discard.has(tag)) return;
    const kept = tags.has(tag) ? document.createElement(tag) : null;
    if (kept) {
      for (const { name, value } of node.attributes) {
        if (attributes.has(name) || /^aria-[a-z-]+$/.test(name))
          kept.setAttribute(name, value);
      }
      if (tag === 'button') kept.setAttribute('type', 'button');
      parent.appendChild(kept);
    }
    for (const child of node.childNodes) copy(child, kept ?? parent);
  }

  for (const child of input.content.childNodes) copy(child, output.content);
  const escapedTitle = document.createElement('span');
  escapedTitle.textContent = title;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapedTitle.innerHTML}</title>
<style>${styles.join('\n')}</style>
</head>
<body>${output.innerHTML}</body>
</html>`;
}
