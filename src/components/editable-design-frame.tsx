import { cn } from 'cn';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from 'react';

import type { SheetSurfaceDrag } from '@/components/design-workspace-canvas';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { listenCanvasPinch, type StartCanvasPinch } from '@/lib/canvas-pinch';
import type { DesignElementTarget } from '@/lib/design-studio';
import { lockDesignScroll } from '@/lib/lock-design-scroll';

function describe(element: Element): DesignElementTarget | null {
  const path: string[] = [];
  for (
    let node: Element | null = element;
    node && node.localName !== 'body';
    node = node.parentElement
  ) {
    let index = 1;
    for (
      let sibling = node.previousElementSibling;
      sibling;
      sibling = sibling.previousElementSibling
    )
      if (sibling.localName === node.localName) index++;
    path.unshift(`${node.localName}:nth-of-type(${index})`);
  }
  const selector = ['body', ...path].join(' > ');
  if (!path.length || selector.length > 480) return null;
  const name =
    element.getAttribute('aria-label') ||
    element.getAttribute('alt') ||
    element.textContent ||
    '';
  const text = name.replace(/\s+/g, ' ').trim().slice(0, 72);
  const id = element.id.trim().slice(0, 32);
  return {
    path: selector,
    label: `${element.localName}${id ? ` #${id}` : ''}${text ? `: ${text}` : ''}`,
  };
}

function choices(doc: Document) {
  const elements: DesignElementTarget[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
  for (
    let node = walker.nextNode();
    node && elements.length < 250;
    node = walker.nextNode()
  ) {
    const element = node as Element;
    if (
      !element.getClientRects().length ||
      element.checkVisibility?.({ visibilityProperty: true }) === false
    )
      continue;
    const target = describe(element);
    if (target) elements.push(target);
  }
  return elements.map(({ path, label }, index) => ({
    value: path,
    label: `${index + 1}. ${label}`,
    target: { path, label },
  }));
}

export function EditableDesignFrame({
  html,
  width,
  viewportHeight,
  scale,
  workbench,
  waiting,
  editing,
  direct,
  onDirectDocument,
  surfaceDrag,
  target,
  onTarget,
  onReady,
  measure,
  scrollLocked,
  iframeRef,
}: {
  html: string;
  width: number;
  viewportHeight: number;
  scale: number;
  workbench: boolean;
  waiting: boolean;
  editing: boolean;
  direct?: boolean;
  onDirectDocument?: (doc: Document, frame: HTMLIFrameElement) => void;
  surfaceDrag?: SheetSurfaceDrag;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
  onReady: (ready: boolean) => void;
  scrollLocked: boolean;
  iframeRef?: RefObject<HTMLIFrameElement | null>;
  measure?: (node: HTMLDivElement | null) => void | (() => void);
}) {
  const [sheet, setSheet] = useState<{ doc: Document; html: string } | null>(
    null
  );
  const [items, setItems] = useState<ReturnType<typeof choices>>([]);
  const frame = useRef<HTMLIFrameElement>(null);
  const bindFrame = useCallback(
    (node: HTMLIFrameElement | null) => {
      frame.current = node;
      if (iframeRef) iframeRef.current = node;
    },
    [iframeRef]
  );
  const doc = workbench && !waiting && sheet?.html === html ? sheet.doc : null;
  const position = target?.path;
  const canDragSurface = !!surfaceDrag && !editing && !direct;
  const dragSheet = useEffectEvent(
    (phase: 'begin' | 'move' | 'finish' | 'cancel', event: PointerEvent) =>
      // Frame-relative coordinates drift as the scaled sheet follows the mouse.
      surfaceDrag?.[phase]({
        pointerId: event.pointerId,
        isPrimary: event.isPrimary,
        button: event.button,
        clientX: event.screenX,
        clientY: event.screenY,
      })
  );
  const selectSheet = useEffectEvent(() => surfaceDrag?.select());
  const pinch: StartCanvasPinch = useEffectEvent((first) =>
    surfaceDrag?.startPinch?.(first)
  );

  useEffect(() => {
    if (doc && scrollLocked) return lockDesignScroll(doc);
  }, [doc, scrollLocked]);

  useEffect(() => {
    const iframe = frame.current;
    if (!doc || !iframe) return;
    return listenCanvasPinch(
      doc,
      ({ clientX, clientY }) => {
        const rect = iframe.getBoundingClientRect();
        return {
          x: rect.left + clientX * (rect.width / width),
          y: rect.top + clientY * (rect.height / viewportHeight),
        };
      },
      (first) => pinch(first)
    );
  }, [doc, width, viewportHeight]);

  useEffect(() => {
    if (!doc || !canDragSurface) return;
    const root = doc.documentElement;
    let active: PointerEvent | null = null;
    let suppressClick = false;
    function down(event: PointerEvent) {
      suppressClick = false;
      // Wheel and touch scrolling stays native, including nested scroll areas.
      if (event.pointerType !== 'mouse' || active) return;
      const target = event.target as Element | null;
      if (
        !target?.setPointerCapture ||
        event.clientX >= root.clientWidth ||
        event.clientY >= root.clientHeight ||
        !dragSheet('begin', event)
      )
        return;
      active = event;
      target.setPointerCapture(event.pointerId);
    }
    function move(event: PointerEvent) {
      if (active?.pointerId === event.pointerId) dragSheet('move', event);
    }
    function finish(event: PointerEvent) {
      if (active?.pointerId !== event.pointerId) return;
      suppressClick = dragSheet('finish', event) === true;
      active = null;
    }
    function cancel(event: PointerEvent) {
      if (active?.pointerId !== event.pointerId) return;
      dragSheet('cancel', event);
      active = null;
    }
    function click(event: MouseEvent) {
      if (suppressClick && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        selectSheet();
      }
      suppressClick = false;
    }
    function select(event: Event) {
      if (active) event.preventDefault();
    }
    doc.addEventListener('pointerdown', down);
    doc.addEventListener('pointermove', move);
    doc.addEventListener('pointerup', finish);
    doc.addEventListener('pointercancel', cancel);
    doc.addEventListener('lostpointercapture', cancel);
    doc.addEventListener('click', click, true);
    doc.addEventListener('selectstart', select);
    return () => {
      if (active) cancel(active);
      doc.removeEventListener('pointerdown', down);
      doc.removeEventListener('pointermove', move);
      doc.removeEventListener('pointerup', finish);
      doc.removeEventListener('pointercancel', cancel);
      doc.removeEventListener('lostpointercapture', cancel);
      doc.removeEventListener('click', click, true);
      doc.removeEventListener('selectstart', select);
    };
  }, [canDragSurface, doc]);

  useEffect(() => {
    if (!editing || !doc) return;
    const cursor = doc.createElement('style');
    cursor.textContent = 'body, body * { cursor: crosshair !important; }';
    doc.head.appendChild(cursor);
    function pick(event: MouseEvent) {
      event.preventDefault();
      event.stopPropagation();
      const element = event.target as Element | null;
      if (!element || !doc?.body.contains(element)) return;
      const selected = describe(element);
      if (selected) onTarget(selected);
    }
    doc.addEventListener('click', pick, true);
    return () => {
      doc.removeEventListener('click', pick, true);
      cursor.remove();
    };
  }, [doc, editing, onTarget]);

  useEffect(() => {
    if (!editing || !doc || !position) return;
    const selected = doc.querySelector<HTMLElement>(position);
    if (!selected) return;
    // A transient outline in the frame, never in the source or the exports.
    const old = selected.style.getPropertyValue('outline');
    const priority = selected.style.getPropertyPriority('outline');
    const ring = getComputedStyle(document.documentElement).getPropertyValue(
      '--ring'
    );
    selected.style.setProperty(
      'outline',
      `3px solid ${ring.trim()}`,
      'important'
    );
    return () => {
      if (old) selected.style.setProperty('outline', old, priority);
      else selected.style.removeProperty('outline');
    };
  }, [doc, editing, position]);

  const list =
    target && !items.some(({ value }) => value === target.path)
      ? [...items, { value: target.path, label: target.label, target }]
      : items;

  return (
    <>
      {editing && doc ? (
        <div className="absolute right-0 bottom-full z-10 mb-1 flex items-center gap-2">
          <Select
            items={list}
            value={position ?? null}
            onValueChange={(value) => {
              const entry = list.find((item) => item.value === value);
              if (!entry) return;
              onTarget(entry.target);
              if (!scrollLocked)
                doc
                  .querySelector(entry.value)
                  ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}
          >
            <SelectTrigger
              aria-label="Select an HTML element"
              size="sm"
              className="bg-card"
            >
              <SelectValue>{() => 'Choose element'}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-w-[min(24rem,calc(100vw-2rem))]">
              {list.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  <span className="truncate">{label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <div
        ref={measure}
        className={cn(
          'overflow-hidden',
          workbench ? 'relative' : 'rounded-lg bg-muted'
        )}
      >
        <div className="contents">
          <div
            className={cn(
              'relative mx-auto',
              workbench ? 'overflow-hidden' : 'max-w-full'
            )}
            style={{ width: width * scale, height: viewportHeight * scale }}
          >
            {waiting ? (
              <Skeleton className="size-full" />
            ) : (
              <iframe
                ref={bindFrame}
                key={workbench ? 'editor' : 'preview'}
                title="Generated HTML design preview"
                data-boo-canvas
                // The editable frame is readable by its parent, but cannot run
                // scripts, submit forms, navigate the top page or load remote content.
                sandbox={workbench ? 'allow-same-origin' : ''}
                referrerPolicy="no-referrer"
                srcDoc={html}
                onLoad={(event) => {
                  const doc = workbench
                    ? event.currentTarget.contentDocument
                    : null;
                  if (doc?.URL === 'about:srcdoc' && doc.body) {
                    // Keep scrolling inside the preview at its edges without
                    // adding workspace-only styles to the exported HTML.
                    const scroll = doc.createElement('style');
                    scroll.textContent =
                      'html, body { overscroll-behavior: contain !important; touch-action: pan-x pan-y !important; }';
                    doc.head.appendChild(scroll);
                    const elements = choices(doc);
                    setSheet({ doc, html });
                    setItems(elements);
                    onReady(elements.length > 0);
                    if (direct) onDirectDocument?.(doc, event.currentTarget);
                  } else {
                    setSheet(null);
                    setItems([]);
                    onReady(false);
                  }
                }}
                className={cn(
                  'absolute top-0 left-0 block max-w-none origin-top-left border-0 bg-card',
                  workbench && 'touch-pan-x touch-pan-y',
                  editing && 'cursor-crosshair'
                )}
                style={{
                  width,
                  height: viewportHeight,
                  transform: `scale(${scale})`,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
