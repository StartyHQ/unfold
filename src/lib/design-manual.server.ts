import { parse, serialize, type DefaultTreeAdapterTypes } from 'parse5';
import { designImageAttribute } from './design-image.ts';
import { designLink } from './design-manual.ts';

export function cleanManualDesign(html: string, approved: ReadonlySet<string>) {
  const doc = parse(html);
  const used = new Set<string>();
  type Parent = DefaultTreeAdapterTypes.ParentNode;
  function clean(parent: Parent) {
    parent.childNodes = parent.childNodes.filter((node) => {
      if (!('tagName' in node)) return true;
      if (
        ['script', 'iframe', 'object', 'embed', 'base', 'template'].includes(
          node.tagName
        )
      )
        return false;
      if (
        node.tagName === 'meta' &&
        node.attrs.some(({ name }) => name === 'http-equiv')
      )
        return false;
      const raster = node.tagName === 'img';
      const src = raster
        ? (node.attrs.find(({ name }) => name === designImageAttribute)
            ?.value ?? node.attrs.find(({ name }) => name === 'src')?.value)
        : undefined;
      node.attrs = node.attrs.filter(({ name, value }) => {
        if (
          name.startsWith('on') ||
          name === 'contenteditable' ||
          (name.startsWith('data-unfold-') &&
            !(
              node.tagName === 'style' &&
              /^data-unfold-scheme-(?:fonts|surface|fixes)$/.test(name)
            ))
        )
          return false;
        if (
          [
            'src',
            'srcset',
            'srcdoc',
            'poster',
            'action',
            'formaction',
            designImageAttribute,
          ].includes(name)
        )
          return false;
        if (name === 'href' || name === 'data-design-href')
          return (
            Boolean(designLink(value)) &&
            (!node.namespaceURI.endsWith('/svg') || value.startsWith('#'))
          );
        return true;
      });
      if (raster && src && approved.has(src)) {
        node.attrs.push({ name: designImageAttribute, value: src });
        used.add(src);
      } else if (raster && src) {
        node.attrs.push({ name: designImageAttribute, value: 'unavailable' });
      }
      clean(node);
      return true;
    });
  }
  clean(doc);
  return { html: serialize(doc), images: [...used] };
}
