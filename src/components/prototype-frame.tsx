import { cn } from 'cn';
import { Maximize, Minimize } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { designLink } from '@/lib/design-manual';
import { lockDesignScroll } from '@/lib/lock-design-scroll';

type FrameProps = {
  html: string;
  width: number;
  height: number;
  scrollLocked: boolean;
  device: 'desktop' | 'mobile';
  onClose: () => void;
} & (
  | { fill?: false }
  | { fill: true; title: string; busy: boolean; imagesFailed: boolean }
);

export function PrototypeFrame(props: FrameProps) {
  const { html, width, height, device, fill, scrollLocked, onClose } = props;
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [doc, setDoc] = useState<Document | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const phone = device === 'mobile';
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, size.width / width);
  const frameHeight =
    fill && scale
      ? Math.floor(
          Math.min(
            phone || scrollLocked ? height : Infinity,
            size.height / scale
          )
        )
      : height;

  const toggleFullscreen = useCallback(async () => {
    const node = root.current;
    if (!node) return;
    if (document.fullscreenElement === node) {
      await document.exitFullscreen();
    } else if (expanded) {
      setExpanded(false);
    } else {
      try {
        if (!document.fullscreenEnabled) throw new Error();
        await node.requestFullscreen();
      } catch {
        if (node.isConnected) setExpanded(true);
      }
    }
  }, [expanded]);

  useEffect(() => {
    if (!fill) return;
    const node = root.current;
    node?.focus({ preventScroll: true });
    const onFullscreen = () =>
      setFullscreen(document.fullscreenElement === node);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, [fill]);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const blocked = (event: Event) => event.preventDefault();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function click(event: MouseEvent) {
      const target = event.target as Node | null;
      const element =
        target?.nodeType === 1 ? (target as Element) : target?.parentElement;
      const link = element?.closest('a[href]');
      if (!link) {
        if (element?.closest('form')) event.preventDefault();
        return;
      }
      event.preventDefault();
      if (event.type === 'auxclick' && event.button !== 1) return;
      const href = designLink(link.getAttribute('href') ?? '');
      if (href.startsWith('#') && !scrollLocked) {
        try {
          doc
            ?.getElementById(decodeURIComponent(href.slice(1)))
            ?.scrollIntoView({
              behavior: reduceMotion.matches ? 'instant' : 'smooth',
              block: 'start',
            });
        } catch {
          // A malformed fragment is inert.
        }
      } else if (/^https?:\/\//i.test(href) && URL.canParse(href)) {
        window.open(href, '_blank', 'noopener,noreferrer');
      } else if (/^(mailto|tel):/i.test(href)) {
        window.location.href = href;
      }
    }

    function keyboard(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (document.fullscreenElement === node || fullscreen || expanded) {
          if (
            !event.repeat &&
            (document.fullscreenElement === node || expanded)
          )
            void toggleFullscreen();
        } else if (!event.repeat) {
          onClose();
        }
        return;
      }
      const target = event.target as Element | null;
      if (
        target?.closest?.('input, textarea, select, [contenteditable="true"]')
      )
        return;
      if (fill && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        if (!event.repeat) void toggleFullscreen();
        return;
      }
      if (!doc?.defaultView) return;
      const page = doc.defaultView.innerHeight * 0.85;
      const step = {
        ArrowUp: -40,
        ArrowDown: 40,
        PageUp: -page,
        PageDown: page,
        ' ': event.shiftKey ? -page : page,
      }[event.key];
      if (
        typeof step !== 'number' ||
        (event.key === ' ' && target?.closest?.('button, summary'))
      )
        return;
      event.preventDefault();
      if (!scrollLocked)
        doc.defaultView.scrollBy({ top: step, behavior: 'instant' });
    }

    doc?.addEventListener('click', click, true);
    doc?.addEventListener('auxclick', click, true);
    doc?.addEventListener('submit', blocked, true);
    doc?.addEventListener('keydown', keyboard, true);
    if (fill) node.addEventListener('keydown', keyboard, true);
    return () => {
      doc?.removeEventListener('click', click, true);
      doc?.removeEventListener('auxclick', click, true);
      doc?.removeEventListener('submit', blocked, true);
      doc?.removeEventListener('keydown', keyboard, true);
      node.removeEventListener('keydown', keyboard, true);
    };
  }, [
    doc,
    expanded,
    fill,
    fullscreen,
    onClose,
    scrollLocked,
    toggleFullscreen,
  ]);

  useEffect(() => {
    if (doc && scrollLocked) return lockDesignScroll(doc);
  }, [doc, scrollLocked]);

  const isFull = fullscreen || expanded;
  return (
    <div
      ref={root}
      tabIndex={fill ? -1 : undefined}
      className={cn('min-h-0', {
        'flex h-dvh flex-col overflow-hidden bg-background text-foreground focus:outline-none':
          fill,
        'fixed inset-0 z-50': expanded,
        'flex flex-col': !fill,
      })}
    >
      {props.fill && (
        <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b bg-card px-3 sm:px-6">
          <h1
            className="min-w-0 flex-1 truncate text-sm font-medium"
            title={props.title}
          >
            {props.title}
          </h1>
          {!expanded && (
            <>
              <Button variant="ghost" size="sm" onClick={onClose}>
                Design
              </Button>
              <span className="shrink-0 rounded-full border px-2 py-1 text-xs text-muted-foreground">
                {phone ? 'Phone' : 'Desktop'}
              </span>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-pressed={isFull}
            onClick={() => void toggleFullscreen()}
          >
            {isFull ? <Minimize /> : <Maximize />}
            {isFull ? 'Exit full screen' : 'Full screen'}
          </Button>
        </header>
      )}
      <div
        ref={measure}
        className={cn('min-h-0 overscroll-contain', {
          'grid flex-1 justify-items-center overflow-hidden': fill,
          'items-center py-2 min-[406px]:px-2': fill && phone,
          'items-start': fill && !phone,
          'overflow-auto': !fill && !scrollLocked,
          'overflow-clip': !fill && scrollLocked,
        })}
        aria-busy={props.fill && props.busy}
      >
        {scale > 0 && frameHeight > 0 && (
          <div
            className={cn('relative mx-auto overflow-hidden bg-card', {
              'rounded-xl ring-1 ring-border': phone && fill,
            })}
            style={{ width: width * scale, height: frameHeight * scale }}
          >
            {props.fill && props.busy ? (
              <Skeleton className="absolute inset-0 size-full" />
            ) : (
              <iframe
                title="Prototype preview"
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                srcDoc={html}
                width={width}
                height={frameHeight}
                className="absolute top-0 left-0 max-w-none origin-top-left border-0 bg-card"
                style={{ scale }}
                onLoad={(event) => {
                  const loaded = event.currentTarget.contentDocument;
                  setDoc(loaded?.URL === 'about:srcdoc' ? loaded : null);
                }}
              />
            )}
          </div>
        )}
      </div>
      {props.fill && (scrollLocked || props.imagesFailed) && (
        <footer className="shrink-0 px-4 py-2 text-center text-xs text-muted-foreground">
          {scrollLocked && <p>This preview shows the first screen.</p>}
          {props.imagesFailed && (
            <p role="status">Some images couldn’t be loaded.</p>
          )}
        </footer>
      )}
    </div>
  );
}
