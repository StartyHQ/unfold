import {
  reactDesignSource,
  snapshotPdf,
  snapshotSvg,
} from './design-export-files.ts';
import { PublicError } from './public-error.ts';

export type ExportFormat = 'html' | 'jsx' | 'png' | 'jpg' | 'svg' | 'pdf';
export type DesignExport = {
  html: string;
  width: number;
  viewportHeight: number;
};

async function capture(
  { html, width, viewportHeight }: DesignExport,
  fixed = false
) {
  const { default: render, Html2CanvasConfig } =
    await import('html2canvas-pro');
  // This frame can be inspected without giving the live preview any extra
  // permissions. Its Window loads images under the same offline CSP.
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = 'Export rendering';
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-12000px;top:0;border:0;pointer-events:none;width:${width}px;height:${viewportHeight}px`;
  try {
    const signal = AbortSignal.timeout(30_000);
    await new Promise<void>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      frame.addEventListener(
        'load',
        () => {
          signal.removeEventListener('abort', abort);
          resolve();
        },
        { once: true }
      );
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    const doc = frame.contentDocument;
    const frameWindow = frame.contentWindow;
    if (!doc?.body || !frameWindow)
      throw new PublicError(
        'This browser couldn’t render a snapshot. Try HTML + CSS instead.'
      );
    await doc.fonts.ready;
    const height = fixed
      ? viewportHeight
      : Math.max(
          viewportHeight,
          doc.body.scrollHeight,
          doc.documentElement.scrollHeight
        );
    // Keep one full page within common browser canvas limits. Tall pages
    // render at reduced density rather than silently cropping.
    const scale = fixed
      ? 1
      : Math.min(2, 8192 / height, Math.sqrt(12_000_000 / (width * height)));
    if (!Number.isFinite(scale) || scale < 0.25)
      throw new PublicError(
        'This design is too tall for an image snapshot. Try HTML + CSS instead.'
      );
    // Keep the output canvas in this document. Encoding from a canvas owned
    // by a detached iframe can leave the toBlob callback waiting indefinitely.
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    return await render(
      doc.documentElement,
      {
        canvas,
        width,
        height,
        windowWidth: width,
        windowHeight: viewportHeight,
        scrollX: 0,
        scrollY: 0,
        scale,
        logging: false,
        backgroundColor: 'white',
        allowTaint: false,
        imageTimeout: 8000,
        signal,
      },
      new Html2CanvasConfig({ window: frameWindow })
    );
  } finally {
    frame.remove();
  }
}

function imageBlob(
  canvas: HTMLCanvasElement,
  type: 'image/png' | 'image/jpeg'
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (blob?.size && blob.type === type) resolve(blob);
        else reject(new Error('Image encoding failed'));
      },
      type,
      0.94
    )
  );
}

export async function designExportFile(
  format: ExportFormat,
  design: DesignExport
) {
  if (format === 'html')
    return new Blob([design.html], { type: 'text/html;charset=utf-8' });
  if (format === 'jsx')
    return new Blob([reactDesignSource(design.html)], {
      type: 'text/plain;charset=utf-8',
    });
  const canvas = await capture(design);
  try {
    if (format === 'png') return await imageBlob(canvas, 'image/png');
    if (format === 'svg')
      return new Blob(
        [
          snapshotSvg(
            canvas.toDataURL('image/png'),
            canvas.width,
            canvas.height
          ),
        ],
        { type: 'image/svg+xml;charset=utf-8' }
      );
    const jpeg = await imageBlob(canvas, 'image/jpeg');
    return format === 'jpg'
      ? jpeg
      : snapshotPdf(jpeg, canvas.width, canvas.height);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function captureSlide(
  design: DesignExport,
  type: 'image/png' | 'image/jpeg'
) {
  const canvas = await capture(design, true);
  try {
    return await imageBlob(canvas, type);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function downloadDesignFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
