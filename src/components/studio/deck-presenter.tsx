import { ChevronLeft, ChevronRight, Maximize, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { DeckLook, Slide } from '@/lib/deck';
import { requestFrameFullscreen } from '@/lib/frame-fullscreen';
import { SlidePreview } from './deck-preview';

export function DeckPresenter({
  title,
  look,
  slides,
  index,
  onIndex,
  onExit,
  privateView = false,
}: {
  title: string;
  look: DeckLook;
  slides: readonly Slide[];
  index: number;
  onIndex: (next: number) => void;
  onExit: () => void;
  privateView?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<number | null>(null);
  const requested = useRef(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [presenter, setPresenter] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [controls, setControls] = useState(true);
  const move = useCallback(
    (next: number) => onIndex(Math.max(0, Math.min(slides.length - 1, next))),
    [onIndex, slides.length]
  );
  const showControls = useCallback(() => {
    setControls(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setControls(false), 2000);
  }, []);
  const full = useCallback(() => {
    if (!root.current) return;
    if (document.fullscreenElement === root.current)
      void document.exitFullscreen().catch(() => {});
    else void requestFrameFullscreen(root.current, showControls);
  }, [showControls]);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    if (!requested.current) {
      requested.current = true;
      previousFocus.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      void requestFrameFullscreen(node, showControls);
    }
    node.focus({ preventScroll: true });
    const revealTimer = window.setTimeout(showControls, 0);
    start.current ??= Date.now();
    const tick = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start.current!) / 1000)),
      1000
    );
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(timer.current);
      window.clearInterval(tick);
      if (document.fullscreenElement === node)
        void document.exitFullscreen().catch(() => {});
      if (previousFocus.current?.isConnected)
        previousFocus.current.focus({ preventScroll: true });
    };
  }, [showControls]);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const keyboard = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const key = event.key;
      if (key === ' ' && (event.target as HTMLElement).closest('button'))
        return;
      if (key === 'ArrowRight' || key === 'PageDown' || key === ' ')
        move(index + 1);
      else if (key === 'ArrowLeft' || key === 'PageUp') move(index - 1);
      else if (key === 'Home') move(0);
      else if (key === 'End') move(slides.length - 1);
      else if (key.toLowerCase() === 'n' && privateView)
        setPresenter((value) => !value);
      else if (key === 'Escape') {
        if (document.fullscreenElement === root.current)
          void document.exitFullscreen().catch(() => {});
        else onExit();
      } else if (key === 'Tab') {
        const buttons = root.current?.querySelectorAll<HTMLButtonElement>(
          'button:not(:disabled)'
        );
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (
          event.shiftKey &&
          (event.target === first || event.target === root.current)
        ) {
          last?.focus();
          event.preventDefault();
        } else if (!event.shiftKey && event.target === last) {
          first?.focus();
          event.preventDefault();
        }
        return;
      } else return;
      event.preventDefault();
      showControls();
    };
    node.addEventListener('keydown', keyboard);
    return () => node.removeEventListener('keydown', keyboard);
  }, [index, move, onExit, privateView, showControls, slides.length]);
  const slide = slides[index];
  const next = slides[index + 1];
  if (!slide) return null;
  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex size-full flex-col overflow-hidden bg-black text-white outline-none"
      onPointerMove={showControls}
      onFocus={showControls}
    >
      <header className="flex min-h-12 shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-6">
        <p className="min-w-0 truncate text-sm font-medium">{title}</p>
        <span className="hidden text-xs text-white/75 sm:inline">
          ← → or Space to move{privateView ? ' · N for notes' : ''}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-white"
            aria-label="Toggle full screen"
            onClick={full}
          >
            <Maximize />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-white"
            onClick={onExit}
          >
            <X /> Exit
          </Button>
        </div>
      </header>
      {presenter && privateView ? (
        <div className="grid min-h-0 flex-1 items-start gap-5 overflow-y-auto p-4 lg:grid-cols-[3fr_2fr]">
          <SlidePreview slide={slide} look={look} />
          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-white/75">Only you see this screen</p>
              <output
                aria-label="Presentation timer"
                className="text-xl tabular-nums"
              >
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, '0')}
              </output>
            </div>
            {next && (
              <>
                <p className="text-sm text-white/75">Next slide</p>
                <SlidePreview slide={next} look={look} className="max-w-md" />
              </>
            )}
            <h2 className="text-sm font-semibold text-white/75">
              Speaker notes
            </h2>
            <p className="text-xl leading-relaxed wrap-anywhere whitespace-pre-wrap sm:text-2xl">
              {slide.notes || 'No notes on this slide.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 place-items-center px-2 sm:px-4">
          <SlidePreview
            slide={slide}
            look={look}
            className="max-w-[min(100%,calc((100dvh-7rem)*16/9))]"
          />
        </div>
      )}
      <div
        className="flex min-h-14 shrink-0 flex-wrap items-center justify-center gap-2 px-2 py-1 transition-opacity focus-within:opacity-100 motion-reduce:transition-none"
        style={{ opacity: controls ? 1 : 0 }}
        onPointerEnter={showControls}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white"
          aria-label="Previous slide"
          disabled={index === 0}
          onClick={() => move(index - 1)}
        >
          <ChevronLeft />
        </Button>
        <span className="text-sm tabular-nums" aria-live="polite">
          {index + 1} / {slides.length}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white"
          aria-label="Next slide"
          disabled={index + 1 >= slides.length}
          onClick={() => move(index + 1)}
        >
          <ChevronRight />
        </Button>
        {privateView && (
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={presenter}
            onClick={() => setPresenter(!presenter)}
          >
            Presenter view
          </Button>
        )}
      </div>
    </div>
  );
}
