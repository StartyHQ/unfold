import { designRootTags } from './color-schemes.js';
import { designImageAttribute } from './design-image';
import { designLink } from './design-manual';
import { editableSections, type SectionChanges } from './design-sections';

export const editNode = 'data-unfold-editor-node';
export const editImage = 'data-unfold-editor-image';
export const editHref = 'data-unfold-editor-href';
export const editTouched = 'data-unfold-editor-touched';
export const editableSelector = `:is(h1,h2,h3,h4,h5,h6,p,button,a,img)[${editNode}]`;
export const sectionChange = 'data-unfold-editor-section-change';
export const sectionMoved = 'data-unfold-editor-section-moved';

export function cleanSectionMarkup(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
    const image = element.getAttribute(editImage);
    if (image !== null && element.localName === 'img') {
      element.removeAttribute('src');
      if (image) element.setAttribute(designImageAttribute, image);
    }
    const link = element.getAttribute(editHref);
    if (link !== null) {
      const attr = element.localName === 'button' ? 'data-design-href' : 'href';
      const url = designLink(link);
      if (url) element.setAttribute(attr, url);
      else element.removeAttribute(attr);
    }
    for (const { name } of [...element.attributes])
      if (name.startsWith('data-unfold-editor-') || name === 'contenteditable')
        element.removeAttribute(name);
  }
  return copy;
}

export function rekeySection(root: HTMLElement, key: string, keepRoot = false) {
  for (const [i, node] of [
    root,
    ...root.querySelectorAll<HTMLElement>('*'),
  ].entries())
    if (!keepRoot || i !== 0) node.setAttribute(editNode, `${key}-${i}`);
}

export function duplicateSection(node: HTMLElement, key: string) {
  const copy = node.cloneNode(true) as HTMLElement;
  rekeySection(copy, key);
  const ids = new Map<string, string>();
  const nodes = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  for (const item of nodes) {
    if (!item.id) continue;
    const old = item.id;
    item.id = `${old}-${key}`;
    ids.set(old, item.id);
  }
  for (const item of nodes) {
    for (const attr of ['href', editHref, 'xlink:href']) {
      const value = item.getAttribute(attr) ?? '';
      const replacement = value.startsWith('#')
        ? ids.get(value.slice(1))
        : undefined;
      if (replacement) item.setAttribute(attr, `#${replacement}`);
    }
    for (const attr of [
      'aria-labelledby',
      'aria-describedby',
      'aria-controls',
      'for',
    ]) {
      const value = item.getAttribute(attr);
      if (value)
        item.setAttribute(
          attr,
          value
            .split(/\s+/)
            .map((id) => ids.get(id) ?? id)
            .join(' ')
        );
    }
    for (const { name, value } of [...item.attributes]) {
      if (value.includes('url(#'))
        item.setAttribute(
          name,
          value.replace(/url\(#([^)]+)\)/g, (full: string, id: string) =>
            ids.has(id) ? `url(#${ids.get(id)})` : full
          )
        );
    }
  }
  copy.removeAttribute(sectionMoved);
  copy.setAttribute(sectionChange, 'duplicated');
  return copy;
}

export function directSnapshot(doc: Document) {
  const body = doc.body.cloneNode(true) as HTMLElement;
  for (const node of body.querySelectorAll(
    '[contenteditable],[data-unfold-editor-active],[data-unfold-editor-section-active]'
  )) {
    node.removeAttribute('contenteditable');
    node.removeAttribute('data-unfold-editor-active');
    node.removeAttribute('data-unfold-editor-section-active');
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
  const sections: SectionChanges = {
    added: 0,
    moved: 0,
    duplicated: 0,
    deleted: 0,
    revised: 0,
  };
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
  const oldSections = editableSections(baseline.content);
  const newSections = editableSections(draft.content);
  const keyOf = (node: Element) => node.getAttribute(editNode) ?? '';
  const sourceOf = (node: Element) => {
    const key = keyOf(node);
    return /^\d+$/.test(key) ? sourceNodes[Number(key)] : undefined;
  };
  const existing = new Set(newSections.map(keyOf));
  const originals = new Set(oldSections.map(keyOf));
  const oldSurvivors = oldSections
    .filter((node) => existing.has(keyOf(node)))
    .map(keyOf);
  const newSurvivors = newSections
    .filter((node) => originals.has(keyOf(node)))
    .map(keyOf);
  for (const node of oldSections) {
    if (existing.has(keyOf(node))) continue;
    sourceOf(node)?.remove();
    sections.deleted++;
  }
  for (const node of newSections) {
    const change = node.getAttribute(sectionChange);
    if (change === 'added' || change === 'duplicated' || change === 'revised')
      sections[change]++;
    if (
      node.hasAttribute(sectionMoved) &&
      oldSurvivors.indexOf(keyOf(node)) !== newSurvivors.indexOf(keyOf(node)) &&
      originals.has(keyOf(node))
    )
      sections.moved++;
  }
  if (Object.values(sections).some(Boolean)) {
    const parents = new Set(newSections.map((node) => node.parentNode));
    const sectionSet = new Set(newSections);
    // Reorder only section nodes. Non-section siblings and the original
    // source wrappers stay mounted in their source tree.
    for (const parent of parents) {
      if (!parent || !('children' in parent)) continue;
      const sourceParent =
        parent === draft.content ? tree : sourceOf(parent as Element);
      if (!sourceParent) continue;
      const children = [...(parent as ParentNode).children];
      const insertions = new Map<Element, Element>();
      for (const child of children) {
        if (!sectionSet.has(child as HTMLElement)) continue;
        const old = sourceOf(child);
        const fresh = child.hasAttribute(sectionChange)
          ? cleanSectionMarkup(child as HTMLElement)
          : old;
        if (!fresh) continue;
        old?.remove();
        insertions.set(child, fresh);
      }
      let anchor: Element | null = null;
      for (const child of children.reverse()) {
        const insertion = insertions.get(child);
        if (insertion) {
          sourceParent.insertBefore(insertion, anchor);
          anchor = insertion;
        } else {
          const staticNode = sourceOf(child);
          if (staticNode?.parentNode === sourceParent) anchor = staticNode;
        }
      }
    }
  }
  if (!texts && !images && !Object.values(sections).some(Boolean))
    return { html: '', texts, images, sections };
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
    sections,
  };
}
