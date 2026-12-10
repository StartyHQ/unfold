import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  cleanSectionMarkup,
  duplicateSection,
  editImage,
  editNode,
  rekeySection,
  sectionChange,
  sectionMoved,
} from '@/lib/design-direct-document';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { draftDesignSection } from '@/lib/design-sections.functions';
import {
  addSectionIdeas,
  editableSections,
  editSectionIdeas,
  sectionRequest,
} from '@/lib/design-sections';
import { errorMessage, PublicError } from '@/lib/public-error';
import {
  prepareDesignImages,
  staticDesignDocument,
} from '@/lib/static-design-document';
import { useRouteContext } from '@tanstack/react-router';

const sectionActive = 'data-unfold-editor-section-active';

function sectionLabel(node: HTMLElement, index: number) {
  return (
    node.querySelector('h1,h2,h3,h4')?.textContent?.trim() ||
    node.getAttribute('aria-label') ||
    `Section ${index + 1}`
  ).slice(0, 65);
}

export function SectionTools({
  doc,
  frame,
  chat,
  base,
  busy,
  onChange,
  onBusy,
}: {
  doc: Document;
  frame: HTMLIFrameElement;
  chat: string;
  base: string;
  busy: boolean;
  onChange: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [selected, setSelected] = useState<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<{
    mode: 'add' | 'revise';
    node: HTMLElement | null;
    side: 'before' | 'after';
  } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState('');
  const [position, setPosition] = useState({
    left: 12,
    top: 96,
    before: 0,
    after: 0,
  });
  const toolbar = useRef<HTMLDivElement>(null);
  const client = useQueryClient();
  const { viewer } = useRouteContext({ from: '__root__' });
  const sections = editableSections(doc.body);
  const node = selected && sections.includes(selected) ? selected : null;
  const siblings = node
    ? sections.filter((other) => other.parentNode === node.parentNode)
    : [];
  const previous = node ? siblings[siblings.indexOf(node) - 1] : undefined;
  const next = node ? siblings[siblings.indexOf(node) + 1] : undefined;
  const items = sections.map((section, index) => ({
    value: section.getAttribute(editNode) ?? '',
    label: sectionLabel(section, index),
  }));

  const draft = useMutation({
    mutationFn: (data: Parameters<typeof draftDesignSection>[0]['data']) =>
      draftDesignSection({ data }),
    onError: (error) => setError(errorMessage(error)),
    onSettled: () => {
      onBusy(false);
      if (viewer?.id)
        void client.invalidateQueries({
          queryKey: designAccessQuery(viewer.id).queryKey,
        });
    },
  });

  function currentKey() {
    return `section-${crypto.randomUUID().slice(0, 12)}`;
  }
  function move(down: boolean) {
    const neighbor = down ? next : previous;
    if (!node || !neighbor || busy) return;
    neighbor.parentNode?.insertBefore(
      node,
      down ? neighbor.nextSibling : neighbor
    );
    node.setAttribute(sectionMoved, '');
    onChange();
  }
  function remove() {
    if (!node || busy) return;
    setSelected(next ?? previous ?? null);
    node.remove();
    onChange();
  }

  const focusSection = useEffectEvent((event: Event) => {
    if (dialog || busy) return;
    const target = event.target as Element | null;
    const nodes = editableSections(doc.body);
    const found = [...nodes]
      .reverse()
      .find((section) => target && section.contains(target));
    if (found) setSelected(found);
  });
  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (
      !node ||
      busy ||
      dialog ||
      target?.isContentEditable ||
      target?.closest?.('input, textarea, select')
    )
      return;
    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      ['ArrowUp', 'ArrowDown'].includes(event.key)
    ) {
      event.preventDefault();
      move(event.key === 'ArrowDown');
    } else if (
      event.key === 'Delete' ||
      (event.key === 'Backspace' && !event.metaKey && !event.ctrlKey)
    ) {
      if (
        target?.ownerDocument !== doc &&
        target?.id !== 'design-section-picker' &&
        !toolbar.current?.contains(target)
      )
        return;
      event.preventDefault();
      remove();
    }
  });
  useEffect(() => {
    const hit = (event: Event) => focusSection(event);
    const key = (event: KeyboardEvent) => keyDown(event);
    doc.addEventListener('pointerover', hit);
    doc.addEventListener('click', hit, true);
    doc.addEventListener('keydown', key);
    window.addEventListener('keydown', key);
    return () => {
      doc.removeEventListener('pointerover', hit);
      doc.removeEventListener('click', hit, true);
      doc.removeEventListener('keydown', key);
      window.removeEventListener('keydown', key);
    };
  }, [doc]);
  useEffect(() => {
    if (!node) return;
    node.setAttribute(sectionActive, '');
    let animation: number;
    const place = () => {
      const boundary = frame.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      const scale = boundary.width / Math.max(1, frame.offsetWidth);
      const width = toolbar.current?.offsetWidth ?? 190;
      const top = boundary.top + rect.top * scale;
      const left = Math.max(
        8,
        Math.min(
          innerWidth - width - 8,
          boundary.left + rect.right * scale - width
        )
      );
      const proposed = {
        left,
        top: Math.max(
          8,
          Math.min(innerHeight - 48, Math.max(boundary.top, top) + 4)
        ),
        before:
          top > Math.max(32, boundary.top + 8) && top < innerHeight - 24
            ? top
            : 0,
        after:
          boundary.top + rect.bottom * scale <
            Math.min(innerHeight - 24, boundary.bottom - 8) &&
          boundary.top + rect.bottom * scale > Math.max(32, boundary.top + 12)
            ? boundary.top + rect.bottom * scale
            : 0,
      };
      setPosition((old) =>
        old.left === proposed.left &&
        old.top === proposed.top &&
        old.before === proposed.before &&
        old.after === proposed.after
          ? old
          : proposed
      );
      animation = requestAnimationFrame(place);
    };
    place();
    return () => {
      cancelAnimationFrame(animation);
      node.removeAttribute(sectionActive);
    };
  }, [node, frame]);

  function open(mode: 'add' | 'revise', side: 'before' | 'after' = 'after') {
    setError('');
    setPrompt('');
    setDialog({ mode, side, node });
  }
  function submit(description: string) {
    if (!dialog || busy || draft.isPending) return;
    const target = dialog.node;
    const context = [
      doc.title,
      ...[...doc.head.querySelectorAll('style')]
        .slice(0, 12)
        .map((style) => style.textContent ?? ''),
    ]
      .join('\n')
      .slice(0, 16_000);
    const request = sectionRequest.safeParse({
      chat,
      base,
      mode: dialog.mode,
      description,
      context,
      target: target
        ? cleanSectionMarkup(target).outerHTML.slice(0, 23_000)
        : '',
    });
    if (!request.success) {
      setError('Describe what you want in at least two characters.');
      return;
    }
    const operation = dialog;
    setError('');
    onBusy(true);
    draft.mutate(request.data, {
      onSuccess: ({ html }) => {
        try {
          const { input } = prepareDesignImages(html, [], new Set());
          const rendered = new DOMParser().parseFromString(
            staticDesignDocument(input, new Map(), true),
            'text/html'
          );
          const section = rendered.body.firstElementChild;
          if (!section || (target && !doc.body.contains(target)))
            throw new PublicError(
              'The selected section changed. Choose a section and try again.'
            );
          let replacement = doc.importNode(section, true) as HTMLElement;
          const expectedRoot =
            operation.mode === 'add'
              ? 'section'
              : target?.parentNode === doc.body
                ? target.localName
                : undefined;
          if (expectedRoot && replacement.localName !== expectedRoot) {
            const wrapper = doc.createElement(expectedRoot);
            for (const { name, value } of replacement.attributes)
              wrapper.setAttribute(name, value);
            while (replacement.firstChild)
              wrapper.appendChild(replacement.firstChild);
            replacement = wrapper;
          }
          const instance = currentKey();
          rekeySection(replacement, instance);
          if (operation.mode === 'revise' && target) {
            const previousKind = target.getAttribute(sectionChange);
            replacement.setAttribute(
              editNode,
              target.getAttribute(editNode) ?? instance
            );
            replacement.setAttribute(sectionChange, previousKind ?? 'revised');
            if (target.hasAttribute(sectionMoved))
              replacement.setAttribute(sectionMoved, '');
            if (target.id) replacement.id = target.id;
          } else {
            replacement.setAttribute(sectionChange, 'added');
          }
          const loaded = new Map(
            [
              ...doc.body.querySelectorAll<HTMLImageElement>(
                `img[${editImage}][src]`
              ),
            ].map((img) => [
              img.getAttribute(editImage),
              img.getAttribute('src') ?? '',
            ])
          );
          for (const img of replacement.querySelectorAll<HTMLImageElement>(
            `img[${editImage}]`
          )) {
            const src = loaded.get(img.getAttribute(editImage));
            if (src) img.setAttribute('src', src);
          }
          if (operation.mode === 'revise' && target)
            target.parentNode?.replaceChild(replacement, target);
          else if (!target)
            (doc.body.querySelector('main') ?? doc.body).appendChild(
              replacement
            );
          else
            target.parentNode?.insertBefore(
              replacement,
              operation.side === 'before' ? target : target.nextSibling
            );
          setSelected(replacement);
          onChange();
          setDialog(null);
        } catch (error) {
          setError(errorMessage(error));
        }
      },
    });
  }

  return (
    <>
      <Select
        items={items}
        value={node?.getAttribute(editNode) ?? null}
        disabled={busy || !items.length}
        onValueChange={(value) => {
          const found = sections.find(
            (section) => section.getAttribute(editNode) === value
          );
          if (found) {
            setSelected(found);
            found.scrollIntoView({ block: 'nearest' });
          }
        }}
      >
        <SelectTrigger
          id="design-section-picker"
          size="sm"
          aria-label="Choose section"
        >
          <SelectValue placeholder="Sections" />
        </SelectTrigger>
        <SelectContent className="max-w-[min(22rem,calc(100vw-2rem))]">
          {items.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => open('add')}
      >
        <Plus /> Add section
      </Button>
      {node &&
        !dialog &&
        createPortal(
          <>
            <div
              ref={toolbar}
              role="group"
              aria-label="Section tools"
              className="fixed z-35 flex items-center gap-0.5 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
              style={{ left: position.left, top: position.top }}
            >
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={!previous || busy}
                onClick={() => move(false)}
                aria-label="Move section up"
                title="Move up · Option+↑"
              >
                <ArrowUp />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={!next || busy}
                onClick={() => move(true)}
                aria-label="Move section down"
                title="Move down · Option+↓"
              >
                <ArrowDown />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  const copy = duplicateSection(node, currentKey());
                  node.parentNode?.insertBefore(copy, node.nextSibling);
                  setSelected(copy);
                  onChange();
                }}
                aria-label="Duplicate section"
                title="Duplicate"
              >
                <Copy />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={busy}
                onClick={remove}
                aria-label="Delete section"
                title="Delete section"
              >
                <Trash2 />
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => open('revise')}
                aria-label="Ask AI about this section"
              >
                Ask AI
              </Button>
            </div>
            {(['before', 'after'] as const)
              .filter((side) => position[side])
              .map((side) => (
                <div
                  key={side}
                  className="fixed z-35 -translate-y-1/2"
                  style={{ left: position.left, top: position[side] }}
                >
                  <Button
                    size="icon-sm"
                    variant="outline"
                    disabled={busy}
                    aria-label={`Add section ${side}`}
                    title={`Add section ${side}`}
                    onClick={() => open('add', side)}
                  >
                    <Plus />
                  </Button>
                </div>
              ))}
          </>,
          document.body
        )}
      <Dialog
        open={Boolean(dialog)}
        onOpenChange={(next) => {
          if (!next && !draft.isPending) setDialog(null);
        }}
      >
        <DialogContent
          showCloseButton={!draft.isPending}
          className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-md"
        >
          <DialogHeader className="pr-8">
            <DialogTitle>
              {dialog?.mode === 'revise'
                ? 'Ask AI about this section'
                : 'Add a section'}
            </DialogTitle>
            <DialogDescription>
              Uses one credit and adds the result to your unsaved edits.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-1">
            {(dialog?.mode === 'revise'
              ? editSectionIdeas
              : addSectionIdeas
            ).map((idea) => (
              <Button
                key={idea}
                size="sm"
                variant="outline"
                disabled={busy || draft.isPending}
                onClick={() => submit(idea)}
              >
                {idea}
              </Button>
            ))}
            {dialog?.mode === 'revise' && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy || draft.isPending}
                onClick={() => {
                  setPrompt('Translate into ');
                  document.getElementById('section-brief')?.focus();
                }}
              >
                Translate
              </Button>
            )}
          </div>
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              submit(prompt);
            }}
          >
            <label htmlFor="section-brief" className="text-xs font-medium">
              {dialog?.mode === 'revise'
                ? 'Describe the change'
                : 'Describe a section'}
            </label>
            <Textarea
              id="section-brief"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              maxLength={1200}
              rows={3}
              disabled={draft.isPending}
            />
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              className="justify-self-end"
              loading={draft.isPending}
              disabled={prompt.trim().length < 2}
            >
              {dialog?.mode === 'revise' ? 'Revise section' : 'Create section'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
