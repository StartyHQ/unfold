import { cn } from 'cn';
import { useEffect, useState } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { DesignElementTarget } from '@/lib/design-studio';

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
  scrollable,
  waiting,
  editing,
  target,
  onTarget,
  onReady,
  measure,
}: {
  html: string;
  width: number;
  viewportHeight: number;
  scale: number;
  workbench: boolean;
  scrollable: boolean;
  waiting: boolean;
  editing: boolean;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
  onReady: (ready: boolean) => void;
  measure: (node: HTMLDivElement | null) => void | (() => void);
}) {
  const [sheet, setSheet] = useState<{ doc: Document; html: string } | null>(
    null
  );
  const [items, setItems] = useState<ReturnType<typeof choices>>([]);
  const doc = workbench && !waiting && sheet?.html === html ? sheet.doc : null;
  const position = target?.path;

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
        <div className="mb-2 grid shrink-0 gap-2 rounded-lg border border-foreground/10 p-2 text-sm sm:grid-cols-[minmax(0,16rem)_1fr] sm:items-center">
          <Select
            items={list}
            value={position ?? null}
            onValueChange={(value) => {
              const entry = list.find((item) => item.value === value);
              if (!entry) return;
              onTarget(entry.target);
              doc
                .querySelector(entry.value)
                ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}
          >
            <SelectTrigger
              aria-label="Select an HTML element"
              size="sm"
              className="w-full min-w-0"
            >
              <SelectValue placeholder="Select an HTML element" />
            </SelectTrigger>
            <SelectContent className="max-w-[min(24rem,calc(100vw-2rem))]">
              {list.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  <span className="truncate">{label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p role="status" className="text-xs text-muted-foreground">
            {target
              ? 'Describe the change in the prompt. Sightline will make a new version.'
              : 'Click an element in the preview or choose one here.'}
          </p>
        </div>
      ) : null}
      <div
        ref={measure}
        className={cn(
          'overflow-hidden rounded-lg',
          workbench ? 'relative min-h-90 grow' : 'bg-muted'
        )}
      >
        <div
          className={
            workbench
              ? 'absolute inset-0 overflow-auto focus-visible:inset-ring-2 focus-visible:inset-ring-ring'
              : 'contents'
          }
          role={scrollable ? 'region' : undefined}
          aria-label={scrollable ? 'Scroll zoomed design' : undefined}
          tabIndex={scrollable ? 0 : undefined}
        >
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
                key={workbench ? 'editor' : 'preview'}
                title="Generated HTML design preview"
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
                    const elements = choices(doc);
                    setSheet({ doc, html });
                    setItems(elements);
                    onReady(elements.length > 0);
                  } else {
                    setSheet(null);
                    setItems([]);
                    onReady(false);
                  }
                }}
                className={cn(
                  'absolute top-0 left-0 block max-w-none origin-top-left border-0 bg-card',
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
