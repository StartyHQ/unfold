import { useMutation } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { readDeck } from '@/lib/deck-document';
import { exportDeck } from '@/lib/deck-export';
import { viewSharedDesign } from '@/lib/design-shares.functions';
import { errorMessage, PublicError } from '@/lib/public-error';
import { DeckPresenter } from './deck-presenter';
import { SlidePreview } from './deck-preview';

type Mode = 'slideshow' | 'all' | 'present';
export function DeckShareView({
  share,
  shareKey,
  mode,
  slideNumber,
  onChange,
}: {
  share: { title: string; html: string; allowDownload: boolean };
  shareKey: string;
  mode: Mode;
  slideNumber: number;
  onChange: (mode: Mode, index: number) => void;
}) {
  const deck = readDeck(share.html);
  const count = deck?.slides.length ?? 0;
  const index = Math.max(0, Math.min(count - 1, slideNumber - 1));
  const slide = deck?.slides[index];
  const download = useMutation({
    mutationFn: async () => {
      const latest = await viewSharedDesign({ data: shareKey });
      const fresh =
        latest?.kind === 'deck' && latest.allowDownload
          ? readDeck(latest.html)
          : null;
      if (!fresh || !latest)
        throw new PublicError(
          'The owner has turned off downloads for this link.'
        );
      await exportDeck(latest.title, fresh, 'pdf');
    },
  });
  useEffect(() => {
    if (mode !== 'slideshow') return;
    function onKey(event: KeyboardEvent) {
      if (
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        (event.target as Element)?.closest?.(
          'input,textarea,select,[contenteditable]'
        )
      )
        return;
      const next =
        event.key === 'ArrowRight'
          ? index + 1
          : event.key === 'ArrowLeft'
            ? index - 1
            : null;
      if (next !== null && next >= 0 && next < count) {
        event.preventDefault();
        onChange('slideshow', next);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, index, mode, onChange]);
  if (!deck || !slide)
    return (
      <main className="p-6">
        <h1>{share.title}</h1>
        <p role="alert">These slides couldn’t be opened.</p>
      </main>
    );
  return (
    <main className="mx-auto w-full max-w-[90rem] flex-1 px-3 py-5 sm:px-8">
      {mode === 'present' && (
        <DeckPresenter
          title={share.title}
          look={deck.look}
          slides={deck.slides}
          index={index}
          onIndex={(next) => onChange('present', next)}
          onExit={() => onChange('slideshow', index)}
        />
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight wrap-anywhere sm:text-2xl">
            {share.title}
          </h1>
          <span className="rounded-full border px-2 py-1 text-xs text-muted-foreground">
            View only
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant={mode === 'slideshow' ? 'secondary' : 'ghost'}
            size="sm"
            aria-pressed={mode === 'slideshow'}
            onClick={() => onChange('slideshow', index)}
          >
            Slideshow
          </Button>
          <Button
            variant={mode === 'all' ? 'secondary' : 'ghost'}
            size="sm"
            aria-pressed={mode === 'all'}
            onClick={() => onChange('all', index)}
          >
            All slides
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange('present', index)}
          >
            <Play /> Present
          </Button>
          {share.allowDownload && (
            <Button
              variant="outline"
              size="sm"
              loading={download.isPending}
              onClick={() => download.mutate()}
            >
              Download PDF
            </Button>
          )}
        </div>
      </div>
      {download.isError && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {errorMessage(download.error)}
        </p>
      )}
      {mode === 'all' ? (
        <ol className="grid grid-cols-1 items-stretch gap-3 min-[440px]:grid-cols-2 lg:grid-cols-3">
          {deck.slides.map((item, i) => (
            <li className="min-w-0" key={item.id}>
              <button
                type="button"
                onClick={() => onChange('slideshow', i)}
                className="block w-full overflow-hidden rounded-lg border bg-card text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <SlidePreview slide={item} look={deck.look} />
                <span className="block truncate p-2 text-xs">
                  {i + 1}. {item.title}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mx-auto max-w-[66rem] space-y-3">
          <SlidePreview
            slide={slide}
            look={deck.look}
            className="rounded-lg ring-1 ring-border"
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous slide"
              disabled={index === 0}
              onClick={() => onChange('slideshow', index - 1)}
            >
              <ChevronLeft />
            </Button>
            <p
              aria-live="polite"
              className="text-sm text-muted-foreground tabular-nums"
            >
              {index + 1} / {count}{' '}
              <span className="hidden sm:inline">· Use ← → to move</span>
            </p>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next slide"
              disabled={index === count - 1}
              onClick={() => onChange('slideshow', index + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <ol className="flex items-start gap-2 overflow-x-auto p-1">
            {deck.slides.map((item, i) => (
              <li key={item.id} className="w-24 shrink-0">
                <button
                  type="button"
                  onClick={() => onChange('slideshow', i)}
                  aria-label={`Slide ${i + 1}: ${item.title}`}
                  aria-current={i === index ? 'true' : undefined}
                  className="block w-full overflow-hidden rounded-md border focus-visible:outline-2 focus-visible:outline-ring aria-[current=true]:border-primary"
                >
                  <SlidePreview slide={item} look={deck.look} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="mt-5 text-center text-xs text-muted-foreground">
        Made with Unfold
      </p>
    </main>
  );
}
