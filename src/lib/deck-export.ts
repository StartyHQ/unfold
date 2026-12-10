import { deckWidth, deckHeight } from './deck.ts';
import { deckDocument, type readDeck } from './deck-document.ts';
import { captureSlide, downloadDesignFile } from './design-export.ts';
import { snapshotPagesPdf } from './design-export-files.ts';
import { loadDesignImage } from './design-image.ts';

export async function exportDeck(
  title: string,
  deck: NonNullable<ReturnType<typeof readDeck>>,
  format: 'pdf' | 'png' | 'html',
  active?: string
) {
  const slides =
    format === 'png'
      ? deck.slides.filter(({ id }) => id === active)
      : deck.slides;
  if (!slides.length) throw new Error('No slides');
  const assets = new Map<string, string>();
  const filename =
    title
      .replace(/[^a-z0-9-]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 70) || 'presentation';
  for (const { image } of slides) {
    if (image && !assets.has(image))
      assets.set(
        image,
        (await loadDesignImage(image, AbortSignal.timeout(25_000))).data
      );
  }
  if (format === 'html') {
    downloadDesignFile(
      new Blob([deckDocument(title, deck.look, slides, { assets })], {
        type: 'text/html;charset=utf-8',
      }),
      `${filename}.html`
    );
    return;
  }
  const pages = [];
  for (const slide of slides) {
    const html = deckDocument(title, deck.look, [slide], {
      active: slide.id,
      notes: false,
      assets,
    });
    const image = await captureSlide(
      { html, width: deckWidth, viewportHeight: deckHeight },
      format === 'png' ? 'image/png' : 'image/jpeg'
    );
    if (format === 'png') {
      downloadDesignFile(image, `${filename}-slide.png`);
      return;
    }
    pages.push({ jpeg: image, width: deckWidth, height: deckHeight });
  }
  downloadDesignFile(snapshotPagesPdf(pages), `${filename}.pdf`);
}
