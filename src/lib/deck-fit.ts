import { deckDocument, type readDeck } from './deck-document';
import { loadDeckFonts } from './deck-fonts';
export type FitAdjustment = { id: string; fit: 0.95 | 0.9 | 0.85 };

function spill(section: Element, stage: Element) {
  const bounds = section.getBoundingClientRect();
  return [...stage.querySelectorAll('*')].some((node) => {
    if (
      node.namespaceURI === 'http://www.w3.org/2000/svg' &&
      node.localName !== 'svg'
    )
      return false;
    const box = node.getBoundingClientRect();
    return (
      box.height > 0 &&
      box.width > 0 &&
      (box.bottom > bounds.bottom + 2 ||
        box.right > bounds.right + 2 ||
        box.top < bounds.top - 2 ||
        box.left < bounds.left - 2)
    );
  });
}

export async function measureDeckFit(
  deck: NonNullable<ReturnType<typeof readDeck>>,
  signal: AbortSignal
) {
  const adjustments: FitAdjustment[] = [];
  const overflow: string[] = [];
  if (!deck.slides.some(({ html }) => html !== undefined))
    return { adjustments, overflow };
  const fonts = await loadDeckFonts(deck.look.pair, signal);
  const frame = document.createElement('iframe');
  frame.title = 'Checking presentation fit';
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.tabIndex = -1;
  frame.style.cssText =
    'position:fixed;left:-12000px;top:0;width:1920px;height:1080px;pointer-events:none;border:0';
  try {
    await new Promise<void>((resolve, reject) => {
      signal.throwIfAborted();
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
      });
      frame.addEventListener('load', () => resolve(), { once: true });
      frame.srcdoc = deckDocument(deck.title, deck.look, deck.slides, {
        fonts,
        render: true,
        notes: false,
      });
      document.body.appendChild(frame);
    });
    const doc = frame.contentDocument;
    if (!doc) return { adjustments, overflow };
    await doc.fonts.ready;
    signal.throwIfAborted();
    for (const section of doc.querySelectorAll('[data-v="2"][data-slide-id]')) {
      const stage = section.querySelector<HTMLElement>('.stage-content');
      const id = section.getAttribute('data-slide-id');
      if (!stage || !id) continue;
      const original = Number(section.getAttribute('data-fit') ?? 1);
      let chosen: FitAdjustment['fit'] | undefined;
      for (const candidate of [0.95, 0.9, 0.85] as const) {
        if (!spill(section, stage)) break;
        if (candidate >= original) continue;
        stage.style.setProperty('--fit', String(candidate));
        chosen = candidate;
      }
      if (chosen) adjustments.push({ id, fit: chosen });
      if (spill(section, stage)) overflow.push(id);
    }
    return { adjustments, overflow };
  } finally {
    frame.remove();
  }
}
