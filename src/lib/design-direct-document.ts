import { designRootTags } from './color-schemes.js';
import { designImageAttribute } from './design-image';
import { designLink } from './design-manual';

export const editNode = 'data-unfold-editor-node';
export const editImage = 'data-unfold-editor-image';
export const editHref = 'data-unfold-editor-href';
export const editTouched = 'data-unfold-editor-touched';
export const editableSelector = `:is(h1,h2,h3,h4,h5,h6,p,button,a,img)[${editNode}]`;

export function directSnapshot(doc: Document) {
  const body = doc.body.cloneNode(true) as HTMLElement;
  for (const node of body.querySelectorAll(
    '[contenteditable],[data-unfold-editor-active]'
  )) {
    node.removeAttribute('contenteditable');
    node.removeAttribute('data-unfold-editor-active');
  }
  for (const image of body.querySelectorAll(`img[${editImage}]`))
    image.removeAttribute('src');
  return body.innerHTML;
}

// Apply only changed elements to the source tree. The rendered frame's embedded
// src, CSP, transient styles and placeholders aren't the saved document.
export function directSource(
  source: string,
  prepared: HTMLTemplateElement,
  initial: string,
  current: string
) {
  const baseline = document.createElement('template');
  const draft = document.createElement('template');
  baseline.innerHTML = initial;
  draft.innerHTML = current;
  const tree = prepared.content.cloneNode(true) as DocumentFragment;
  const sourceNodes = [...tree.querySelectorAll('*')];
  const find = (root: ParentNode, index: string) =>
    root.querySelector(`[${editNode}="${index}"]`);
  let texts = 0;
  let images = 0;
  const changed = [
    ...draft.content.querySelectorAll(`${editableSelector}[${editTouched}]`),
  ];
  for (const node of changed) {
    const index = node.getAttribute(editNode) ?? '';
    const original = find(baseline.content, index);
    const target = sourceNodes[Number(index)];
    if (!target || !original) continue;
    const href = node.getAttribute(editHref);
    if (node.localName === 'img' && target instanceof HTMLImageElement) {
      const url = node.getAttribute(editImage);
      const fit = (node as HTMLElement).style.getPropertyValue('object-fit');
      if (
        url === original.getAttribute(editImage) &&
        node.getAttribute('alt') === original.getAttribute('alt') &&
        fit === (original as HTMLElement).style.getPropertyValue('object-fit')
      )
        continue;
      images++;
      if (url) target.setAttribute(designImageAttribute, url);
      target.removeAttribute('src');
      target.removeAttribute('srcset');
      target.setAttribute('alt', node.getAttribute('alt') ?? '');
      if (fit === 'cover' || fit === 'contain')
        target.style.setProperty('object-fit', fit, 'important');
      continue;
    }
    const copyChanged = node.innerHTML !== original.innerHTML;
    const linkChanged = href !== original.getAttribute(editHref);
    if (!copyChanged && !linkChanged) continue;
    texts++;
    if (linkChanged) {
      const attr = target.localName === 'button' ? 'data-design-href' : 'href';
      const url = designLink(href ?? '');
      if (url) target.setAttribute(attr, url);
      else target.removeAttribute(attr);
    }
    if (copyChanged) {
      const copy = node.cloneNode(true) as HTMLElement;
      for (const child of copy.querySelectorAll('*')) {
        const oldIndex = child.getAttribute(editNode);
        const old =
          oldIndex === null ? undefined : sourceNodes[Number(oldIndex)];
        if (child.localName === 'img' && old) {
          // Keep inline images in formatted text as source images.
          child.replaceWith(old);
          continue;
        }
        if (child.localName === 'a') {
          const url = designLink(
            child.getAttribute('href') ?? child.getAttribute(editHref) ?? ''
          );
          if (url) child.setAttribute('href', url);
          else child.removeAttribute('href');
        }
        for (const { name } of [...child.attributes])
          if (
            name.startsWith('data-unfold-editor-') ||
            name === 'contenteditable'
          )
            child.removeAttribute(name);
      }
      target.replaceChildren(...copy.childNodes);
    }
  }
  if (!texts && !images) return { html: '', texts, images };
  // Preserve the source roots, styles and metadata, including saved theme CSS.
  const roots = designRootTags(source);
  const head = document.createElement('div');
  const body = document.createElement('div');
  for (const node of [...tree.childNodes]) {
    const metadata =
      node instanceof Element &&
      ['title', 'meta', 'link', 'base', 'style'].includes(node.localName);
    (metadata ? head : body).appendChild(node);
  }
  return {
    html: `<!doctype html>\n${roots.html ?? '<html lang="en">'}<head>${head.innerHTML}</head>${roots.body ?? '<body>'}${body.innerHTML}</body></html>`,
    texts,
    images,
  };
}
