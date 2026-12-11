import { useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { useCallback, useState, type ReactEventHandler } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { deckHeight, deckWidth, type DeckLook, type Slide } from '@/lib/deck';
import { deckDocument, readDeck } from '@/lib/deck-document';
import { loadDesignImage } from '@/lib/design-image';
import { loadDeckFonts } from '@/lib/deck-fonts';
import { replaySlide } from '@/lib/deck-writing';

const deckImageQuery = (url?: string) => ({
  queryKey: ['deck-image', url],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    loadDesignImage(url!, signal),
  enabled: Boolean(url),
  staleTime: Infinity,
  retry: false as const,
});

export function SlidePreview({
  slide,
  look,
  editable = false,
  onLoad,
  writing = false,
  replay = false,
  className,
}: {
  slide: Slide;
  look: DeckLook;
  editable?: boolean;
  className?: string;
  writing?: boolean;
  replay?: boolean;
  onLoad?: ReactEventHandler<HTMLIFrameElement>;
}) {
  const [scale, setScale] = useState(0);
  const image = useQuery(deckImageQuery(slide.image));
  const pair = look.pair;
  const fonts = useQuery({
    queryKey: ['deck-fonts', pair],
    queryFn: ({ signal }) => loadDeckFonts(pair, signal),
    enabled: Boolean(pair),
    staleTime: Infinity,
    retry: false,
  });
  const observe = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / deckWidth);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const loaded =
    slide.image && image.data
      ? new Map([[slide.image, image.data.data]])
      : undefined;
  const visible = image.isError ? { ...slide, image: undefined } : slide;
  return (
    <div
      ref={observe}
      className={cn(
        'relative aspect-video w-full overflow-hidden bg-card',
        className
      )}
    >
      {scale > 0 &&
      (!slide.image || !image.isPending || writing) &&
      (!look.pair || !fonts.isPending) ? (
        <iframe
          title={
            editable ? `Edit ${slide.title || 'slide'}` : slide.title || 'Slide'
          }
          referrerPolicy="no-referrer"
          sandbox={editable || replay ? 'allow-same-origin' : ''}
          srcDoc={deckDocument(slide.title, look, [visible], {
            active: slide.id,
            notes: false,
            assets: loaded,
            editor: editable,
            fonts: fonts.data,
            writing,
          })}
          width={deckWidth}
          height={deckHeight}
          className={cn(
            'absolute inset-0 max-w-none origin-top-left border-0',
            { 'pointer-events-none': !editable }
          )}
          style={{ scale }}
          tabIndex={editable ? undefined : -1}
          aria-hidden={!editable || undefined}
          onLoad={
            replay
              ? (event) => {
                  replaySlide(event.currentTarget);
                  onLoad?.(event);
                }
              : onLoad
          }
        />
      ) : (
        <Skeleton className="absolute inset-0 size-full" />
      )}
    </div>
  );
}

export function DeckCover({ html }: { html: string }) {
  const deck = readDeck(html);
  const slide = deck?.slides[0];
  return slide && deck ? <SlidePreview slide={slide} look={deck.look} /> : null;
}
