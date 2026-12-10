// These serializers take the same sanitized, self-contained document as the
// design preview. They do not regenerate the design or request its assets.
const reactNames: Record<string, string> = {
  class: 'className',
  colspan: 'colSpan',
  datetime: 'dateTime',
  rowspan: 'rowSpan',
  tabindex: 'tabIndex',
};
const voidTags = new Set(['br', 'hr', 'img']);
const js = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c');

export function reactDesignSource(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  function jsx(node: Node, depth: number): string {
    if (node.nodeType === Node.TEXT_NODE)
      return node.textContent ? `{${js(node.textContent)}}` : '';
    if (!(node instanceof Element)) return '';
    const tag = node.localName;
    const attributes = Array.from(node.attributes, ({ name, value }) => {
      if (name === 'open') return ' open';
      // Preserve custom properties, fallback declarations and !important.
      if (name === 'style')
        return ` ref={node => { node?.setAttribute("style", ${js(value)}); }}`;
      return ` ${reactNames[name] ?? name}={${js(value)}}`;
    }).join('');
    if (voidTags.has(tag)) return `<${tag}${attributes} />`;
    const children = Array.from(node.childNodes, (child) =>
      jsx(child, depth + 1)
    ).filter(Boolean);
    const inner = node.childElementCount
      ? `\n${children.map((child) => `${'  '.repeat(depth + 1)}${child}`).join('\n')}\n${'  '.repeat(depth)}`
      : children.join('');
    return `<${tag}${attributes}>${inner}</${tag}>`;
  }

  const markup = Array.from(
    doc.body.childNodes,
    (node) => `      ${jsx(node, 3)}`
  ).join('\n');
  doc.body.replaceChildren();
  const shell = '<!doctype html>\n' + doc.documentElement.outerHTML;
  return `"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";

// Import UnfoldDesign into a React app. Edit DesignContent below.
// The frame keeps this design's original CSS separate from the rest of your app.
const documentShell = ${js(shell)};

export function DesignContent() {
  return (
    <>
${markup}
    </>
  );
}

export default function UnfoldDesign() {
  const [body, setBody] = useState(null);
  return (
    <>
      <iframe
        title={${js(doc.title)}}
        sandbox="allow-same-origin"
        referrerPolicy="no-referrer"
        srcDoc={documentShell}
        style={{ display: "block", width: "100%", height: "100vh", border: 0 }}
        onLoad={event => setBody(event.currentTarget.contentDocument?.body ?? null)}
      />
      {body && createPortal(<DesignContent />, body)}
    </>
  );
}
`;
}

export function snapshotSvg(png: string, width: number, height: number) {
  if (!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(png))
    throw new Error('Invalid PNG');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>Unfold design snapshot</title>
  <image width="${width}" height="${height}" href="${png}"/>
</svg>`;
}

// A one-page, image-only PDF. The JPEG goes in a PDF image stream as-is.
// Keep offsets in bytes, not string lengths.
export function snapshotPdf(jpeg: Blob, width: number, height: number) {
  return snapshotPagesPdf([{ jpeg, width, height }]);
}

export function snapshotPagesPdf(
  pages: readonly { jpeg: Blob; width: number; height: number }[]
) {
  if (!pages.length) throw new Error('No pages to export');
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  const offsets: number[] = [0];
  let size = 0;
  function write(part: string | Blob) {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    parts.push(bytes);
    size += bytes instanceof Blob ? bytes.size : bytes.byteLength;
  }
  function object(...body: (string | Blob)[]) {
    write(`${offsets.push(size) - 1} 0 obj\n`);
    for (const part of body) write(part);
    write('\nendobj\n');
  }

  write('%PDF-1.4\n%âãÏÓ\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] /Count ${pages.length} >>`
  );
  pages.forEach(({ jpeg, width, height }, i) => {
    const scale = Math.min(0.75, 14400 / Math.max(width, height));
    const w = (width * scale).toFixed(3);
    const h = (height * scale).toFixed(3);
    object(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Design ${4 + 3 * i} 0 R >> >> /Contents ${5 + 3 * i} 0 R >>`
    );
    object(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`,
      jpeg,
      '\nendstream'
    );
    const paint = `q\n${w} 0 0 ${h} 0 0 cm\n/Design Do\nQ\n`;
    object(`<< /Length ${paint.length} >>\nstream\n${paint}endstream`);
  });

  const start = size;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1))
    write(`${String(offset).padStart(10, '0')} 00000 n \n`);
  write(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
  );
  return new Blob(parts, { type: 'application/pdf' });
}
