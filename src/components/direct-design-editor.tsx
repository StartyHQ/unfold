import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { SectionTools } from '@/components/section-tools';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCapabilityJob } from '@/hooks/use-capability-job';
import { useFileUpload } from '@/hooks/use-file-upload';
import {
  directSnapshot,
  directSource,
  editableSelector,
  editHref,
  editImage,
  editNode,
  editTouched,
} from '@/lib/design-direct-document';
import { loadDesignImage } from '@/lib/design-image';
import {
  directHistory,
  recordDirectHistory,
  stepDirectHistory,
} from '@/lib/design-direct-history';
import {
  editImageJobsQuery,
  finishEditImage,
  generateEditImage,
} from '@/lib/design-manual.functions';
import { designLink, editSummary } from '@/lib/design-manual';
import type { SectionChanges } from '@/lib/design-sections';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { creditCosts } from '@/lib/pricing-plans';
import { errorMessage, PublicError } from '@/lib/public-error';
import { useRouteContext } from '@tanstack/react-router';

const activeAttr = 'data-unfold-editor-active';
const imageTypes = 'image/jpeg,image/png,image/webp';

export type DirectSave = {
  html: string;
  texts: number;
  images: number;
  sections?: SectionChanges;
  uploads: string[];
};

export function DirectDesignEditor({
  doc,
  frame,
  chat,
  base,
  source,
  prepared,
  assets,
  onDirty,
  onSave,
  onClose,
  onBusy,
}: {
  doc: Document;
  frame: HTMLIFrameElement;
  chat: string;
  base: string;
  source: string;
  prepared: HTMLTemplateElement;
  assets: ReadonlyMap<string, string>;
  onDirty: (dirty: boolean) => void;
  onSave: (edit: DirectSave) => Promise<unknown>;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [initial] = useState(() => directSnapshot(doc));
  const history = useRef(directHistory(initial));
  const embedded = useRef(new Map<string, string>());
  const uploads = useRef(new Map<string, string>());
  const [historyState, setHistoryState] = useState({
    undo: false,
    redo: false,
    texts: 0,
    images: 0,
    sections: undefined as SectionChanges | undefined,
  });
  const [selected, setSelected] = useState<HTMLElement | null>(null);
  const active = useRef<HTMLElement | null>(null);
  const selection = useRef<Range | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [position, setPosition] = useState({ left: 12, top: 120, width: 0 });
  const panel = useRef<HTMLDivElement>(null);
  const upload = useFileUpload();
  const [applyingImage, setApplyingImage] = useState(false);
  const [draftingSection, setDraftingSection] = useState(false);
  const save = useMutation({
    mutationFn: onSave,
    onError: (error) => setError(errorMessage(error)),
  });
  const busy =
    save.isPending || upload.isPending || applyingImage || draftingSection;

  function sync() {
    const state = history.current;
    const { texts, images, sections } = directSource(
      source,
      prepared,
      initial,
      state.current
    );
    setHistoryState({
      undo: Boolean(state.past.length),
      redo: Boolean(state.future.length),
      texts,
      images,
      sections,
    });
    onDirty(Boolean(editSummary(texts, images, sections)));
  }
  function record(node: HTMLElement) {
    node.setAttribute(editTouched, '');
    if (recordDirectHistory(history.current, directSnapshot(doc))) sync();
  }
  function clearFocus() {
    active.current?.removeAttribute(activeAttr);
    active.current?.removeAttribute('contenteditable');
    active.current = null;
    selection.current = null;
    setLink(null);
    setSelected(null);
  }
  function moveHistory(redo: boolean) {
    if (busy) return;
    const next = stepDirectHistory(history.current, redo);
    if (next === null) return;
    const key = active.current?.getAttribute(editNode);
    clearFocus();
    doc.body.innerHTML = next;
    for (const img of doc.body.querySelectorAll<HTMLImageElement>(
      `img[${editImage}]`
    )) {
      const src = embedded.current.get(img.getAttribute(editImage) ?? '');
      if (src) img.setAttribute('src', src);
    }
    if (key) {
      const node = doc.body.querySelector<HTMLElement>(
        `[${editNode}="${key}"]`
      );
      if (node) select(node, true);
    }
    sync();
  }

  function select(node: HTMLElement, focus = false) {
    if (active.current === node) return;
    clearFocus();
    setError('');
    active.current = node;
    node.setAttribute(activeAttr, '');
    if (node.localName !== 'img') {
      node.setAttribute('contenteditable', 'true');
      node.focus({ preventScroll: true });
      if (
        focus ||
        !doc.getSelection()?.anchorNode ||
        !node.contains(doc.getSelection()?.anchorNode ?? null)
      ) {
        const range = doc.createRange();
        range.selectNodeContents(node);
        range.collapse(false);
        doc.getSelection()?.removeAllRanges();
        doc.getSelection()?.addRange(range);
      }
    }
    setSelected(node);
  }

  const choose = useEffectEvent((event: MouseEvent) => {
    const target = (event.target as Element | null)?.closest?.<HTMLElement>(
      editableSelector
    );
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    if (target) {
      if (active.current === target) {
        if (!target.isContentEditable && target.localName !== 'img') {
          target.setAttribute('contenteditable', 'true');
          target.focus({ preventScroll: true });
        }
      } else {
        select(target);
        if (target.localName !== 'img' && event.detail > 0) {
          const caret = doc.caretPositionFromPoint?.(
            event.clientX,
            event.clientY
          );
          if (caret && target.contains(caret.offsetNode)) {
            doc.getSelection()?.collapse(caret.offsetNode, caret.offset);
          }
        }
      }
    } else clearFocus();
  });
  const change = useEffectEvent(() => {
    if (active.current?.isContentEditable && !busy) record(active.current);
  });
  const shortcuts = useEffectEvent((event: KeyboardEvent, outside: boolean) => {
    const node = event.target as HTMLElement | null;
    if (
      outside &&
      node?.id !== 'design-replacement-alt' &&
      /^(input|textarea)$/i.test(node?.localName ?? '')
    )
      return;
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      ['z', 'y'].includes(event.key.toLowerCase())
    ) {
      const redo = event.shiftKey || event.key.toLowerCase() === 'y';
      if (!(redo ? history.current.future : history.current.past).length)
        return;
      event.preventDefault();
      moveHistory(redo);
    } else if (!outside && event.key === 'Escape' && active.current) {
      event.preventDefault();
      clearFocus();
    } else if (
      !outside &&
      event.key === 'Enter' &&
      active.current?.isContentEditable
    ) {
      event.preventDefault();
      active.current.blur();
    }
  });
  useEffect(() => {
    const style = doc.createElement('style');
    const probe = document.createElement('span');
    probe.className = 'text-primary';
    document.body.appendChild(probe);
    const color = window.getComputedStyle(probe).color;
    probe.remove();
    style.textContent = `[data-unfold-editor-section-active]{outline:1px dashed ${color}!important;outline-offset:-1px}${editableSelector}:hover,[${activeAttr}]{outline:2px solid ${color}!important;outline-offset:2px}${editableSelector}:not(img){cursor:text!important}${editableSelector}:is(img){cursor:pointer!important}`;
    doc.head.appendChild(style);
    for (const img of doc.body.querySelectorAll<HTMLImageElement>(
      `img[${editImage}]`
    )) {
      const src = img.getAttribute('src');
      if (src) embedded.current.set(img.getAttribute(editImage) ?? '', src);
    }
    const click = (event: MouseEvent) => choose(event);
    const input = () => change();
    const key = (event: KeyboardEvent) => shortcuts(event, false);
    const pageKey = (event: KeyboardEvent) => shortcuts(event, true);
    const blockSubmit = (event: Event) => event.preventDefault();
    const remember = () => {
      const value = doc.getSelection();
      if (
        value?.rangeCount &&
        active.current?.contains(value.getRangeAt(0).commonAncestorContainer)
      )
        selection.current = value.getRangeAt(0).cloneRange();
    };
    const plainPaste = (event: ClipboardEvent) => {
      if (!active.current?.isContentEditable) return;
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (
        text &&
        doc.execCommand('insertText', false, text.replace(/\r?\n/g, ' '))
      )
        change();
    };
    const blur = (event: FocusEvent) => {
      if (event.target === active.current)
        active.current?.removeAttribute('contenteditable');
    };
    doc.addEventListener('click', click, true);
    doc.addEventListener('submit', blockSubmit, true);
    doc.addEventListener('input', input);
    doc.addEventListener('keydown', key);
    doc.addEventListener('selectionchange', remember);
    doc.addEventListener('paste', plainPaste);
    doc.addEventListener('drop', blockSubmit, true);
    doc.addEventListener('focusout', blur);
    window.addEventListener('keydown', pageKey);
    return () => {
      style.remove();
      doc.removeEventListener('click', click, true);
      doc.removeEventListener('submit', blockSubmit, true);
      doc.removeEventListener('input', input);
      doc.removeEventListener('keydown', key);
      doc.removeEventListener('selectionchange', remember);
      doc.removeEventListener('paste', plainPaste);
      doc.removeEventListener('drop', blockSubmit, true);
      doc.removeEventListener('focusout', blur);
      window.removeEventListener('keydown', pageKey);
    };
  }, [doc]);

  useEffect(() => {
    if (!selected) return;
    let request: number;
    function place() {
      if (!selected) return;
      const rect = frame.getBoundingClientRect();
      const node = selected.getBoundingClientRect();
      const scale = rect.width / frame.offsetWidth;
      const width = Math.min(
        selected.localName === 'img' ? 320 : 290,
        window.innerWidth - 24
      );
      const height = panel.current?.offsetHeight ?? 46;
      const below = rect.top + node.bottom * scale + 8;
      const above = rect.top + node.top * scale - height - 8;
      const next = {
        width,
        left: Math.max(
          12,
          Math.min(
            window.innerWidth - width - 12,
            rect.left + node.left * scale
          )
        ),
        top: Math.max(
          12,
          Math.min(
            window.innerHeight - height - 12,
            below + height < window.innerHeight - 12 ? below : above
          )
        ),
      };
      setPosition((was) =>
        was.left === next.left &&
        was.top === next.top &&
        was.width === next.width
          ? was
          : next
      );
      request = requestAnimationFrame(place);
    }
    place();
    return () => cancelAnimationFrame(request);
  }, [selected, frame]);

  function format(
    command: 'bold' | 'italic' | 'removeFormat' | 'createLink',
    value?: string
  ) {
    const node = active.current;
    if (!node || node.localName === 'img') return;
    const range = selection.current;
    node.setAttribute('contenteditable', 'true');
    node.focus({ preventScroll: true });
    const current = doc.getSelection();
    if (!current) return;
    if (
      range &&
      node.contains(range.commonAncestorContainer) &&
      !range.collapsed
    ) {
      current.removeAllRanges();
      current.addRange(range);
    } else {
      const all = doc.createRange();
      all.selectNodeContents(node);
      current.removeAllRanges();
      current.addRange(all);
    }
    doc.execCommand(command, false, value);
    record(node);
  }

  async function applyImage(url: string, node: HTMLElement) {
    setApplyingImage(true);
    try {
      const loaded = await loadDesignImage(url, new AbortController().signal);
      if (!node.isConnected || frame.contentDocument !== doc) return;
      embedded.current.set(url, loaded.data);
      node.setAttribute(editImage, url);
      node.setAttribute('src', loaded.data);
      if (!node.hasAttribute('width'))
        node.setAttribute('width', String(loaded.width));
      if (!node.hasAttribute('height'))
        node.setAttribute('height', String(loaded.height));
      record(node);
    } catch {
      throw new PublicError(
        'That image couldn’t be loaded. Try a different JPEG, PNG, or WebP.'
      );
    } finally {
      setApplyingImage(false);
    }
  }

  const options = [...doc.body.querySelectorAll<HTMLElement>(editableSelector)]
    .filter((node) => node.getClientRects().length)
    .slice(0, 250)
    .map((node) => ({
      value: node.getAttribute(editNode) ?? '',
      label: `${node.localName.toUpperCase()} · ${(node.getAttribute('alt') || node.textContent?.trim() || 'Untitled').slice(0, 60)}`,
    }));
  const changeLabel = editSummary(
    historyState.texts,
    historyState.images,
    historyState.sections
  );

  return (
    <>
      <div className="mb-2 flex shrink-0 flex-wrap items-center gap-1.5 rounded-lg border bg-card p-1.5">
        <SectionTools
          doc={doc}
          frame={frame}
          chat={chat}
          base={base}
          busy={busy}
          onBusy={(next) => {
            if (next) clearFocus();
            setDraftingSection(next);
            onBusy(next);
          }}
          onChange={() => {
            clearFocus();
            if (recordDirectHistory(history.current, directSnapshot(doc)))
              sync();
          }}
        />
        <Select
          items={options}
          value={selected?.getAttribute(editNode) ?? null}
          onValueChange={(value) => {
            if (value == null) return;
            const node = doc.body.querySelector<HTMLElement>(
              `[${editNode}="${value}"]`
            );
            if (node) {
              node.scrollIntoView({ block: 'nearest' });
              select(node, true);
            }
          }}
        >
          <SelectTrigger size="sm" aria-label="Choose text or image">
            <SelectValue placeholder="Choose element" />
          </SelectTrigger>
          <SelectContent className="max-w-[min(22rem,calc(100vw-2rem))]">
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="ghost"
          disabled={!historyState.undo || busy}
          onClick={() => moveHistory(false)}
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!historyState.redo || busy}
          onClick={() => moveHistory(true)}
        >
          Redo
        </Button>
        <span role="status" className="px-1 text-xs text-muted-foreground">
          {changeLabel
            ? `${changeLabel} · Unsaved`
            : 'Select a section, text, or an image to edit.'}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Button size="sm" variant="outline" disabled={busy} onClick={onClose}>
            Discard
          </Button>
          <Button
            size="sm"
            loading={save.isPending}
            disabled={!changeLabel || busy}
            onClick={() => {
              clearFocus();
              setError('');
              const edit = directSource(
                source,
                prepared,
                initial,
                history.current.current
              );
              save.mutate({
                ...edit,
                uploads: [...uploads.current]
                  .filter(([url]) =>
                    edit.html.includes(url.replaceAll('&', '&amp;'))
                  )
                  .map(([, id]) => id),
              });
            }}
          >
            Save as new version
          </Button>
        </div>
        {error && (
          <p role="alert" className="w-full px-1 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      {selected &&
        createPortal(
          <div
            ref={panel}
            aria-label={
              selected.localName === 'img' ? 'Image tools' : 'Text formatting'
            }
            role="group"
            className="fixed z-40 max-h-[min(65dvh,26rem)] overflow-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg"
            style={{
              left: position.left,
              top: position.top,
              width: position.width || undefined,
            }}
          >
            {selected.localName === 'img' ? (
              <ImageTools
                key={selected.getAttribute(editNode)}
                chat={chat}
                assets={assets}
                busy={busy}
                uploadPending={upload.isPending}
                alt={selected.getAttribute('alt') ?? ''}
                fit={
                  selected.style.objectFit ||
                  doc.defaultView?.getComputedStyle(selected).objectFit
                }
                onAlt={(alt) => {
                  selected.setAttribute('alt', alt);
                  record(selected);
                }}
                onFit={(fit) => {
                  selected.style.setProperty('object-fit', fit, 'important');
                  record(selected);
                }}
                onClose={clearFocus}
                onPick={async (url) => applyImage(url, selected)}
                onUpload={async (file) => {
                  if (
                    !imageTypes.split(',').includes(file.type) ||
                    file.size > 8 * 1024 * 1024
                  )
                    throw new PublicError(
                      'Choose a JPEG, PNG, or WebP image under 8 MB.'
                    );
                  const uploaded = await upload.mutateAsync(file);
                  await applyImage(uploaded.url, selected);
                  uploads.current.set(uploaded.url, uploaded.fileId);
                }}
                shape={
                  selected.clientWidth > selected.clientHeight * 1.6
                    ? 'landscape_16_9'
                    : selected.clientWidth > selected.clientHeight * 1.12
                      ? 'landscape_4_3'
                      : selected.clientHeight > selected.clientWidth * 1.12
                        ? 'portrait_4_3'
                        : 'square_hd'
                }
              />
            ) : (
              <>
                <div
                  className="flex flex-wrap items-center gap-0.5"
                  role="group"
                  aria-label="Format selected text"
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => format('bold')}
                  >
                    Bold
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => format('italic')}
                  >
                    Italic
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() =>
                      setLink(selected.getAttribute(editHref) ?? '')
                    }
                  >
                    Link
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => {
                      format('removeFormat');
                      if (!['a', 'button'].includes(selected.localName)) {
                        doc.execCommand('unlink');
                        record(selected);
                      }
                    }}
                  >
                    Clear
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="ml-auto"
                    aria-label="Close text tools"
                    onClick={clearFocus}
                  >
                    <X />
                  </Button>
                </div>
                {link !== null && (
                  <form
                    className="mt-1 flex items-center gap-1.5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const safe = designLink(link);
                      if (link.trim() && !safe) {
                        setError(
                          'Enter a valid link, such as https://example.com.'
                        );
                        return;
                      }
                      if (['a', 'button'].includes(selected.localName)) {
                        if (safe) selected.setAttribute(editHref, safe);
                        else selected.removeAttribute(editHref);
                        record(selected);
                      } else if (safe) format('createLink', safe);
                      setLink(null);
                      setError('');
                    }}
                  >
                    <Input
                      aria-label="Link URL"
                      placeholder="https:// or #section"
                      value={link}
                      onChange={(event) => setLink(event.target.value)}
                    />
                    <Button type="submit" size="sm">
                      Apply
                    </Button>
                  </form>
                )}
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

type Shape = Parameters<typeof generateEditImage>[0]['data']['shape'];

function ImageTools({
  chat,
  assets,
  busy,
  uploadPending,
  alt,
  fit,
  shape,
  onAlt,
  onFit,
  onClose,
  onPick,
  onUpload,
}: {
  chat: string;
  assets: ReadonlyMap<string, string>;
  busy: boolean;
  uploadPending: boolean;
  alt: string;
  fit?: string;
  shape: Shape;
  onAlt: (alt: string) => void;
  onFit: (fit: 'cover' | 'contain') => void;
  onClose: () => void;
  onPick: (url: string) => Promise<void>;
  onUpload: (file: File) => Promise<void>;
}) {
  const [picker, setPicker] = useState(false);
  const [generate, setGenerate] = useState(false);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const { viewer } = useRouteContext({ from: '__root__' });
  const access = useQuery(designAccessQuery(viewer?.id ?? '')).data;
  const jobsQuery = editImageJobsQuery(chat);
  const jobs = useQuery(jobsQuery);
  const start = useMutation({
    mutationFn: () => generateEditImage({ data: { chat, description, shape } }),
    onSuccess: (job) => {
      client.setQueryData(jobsQuery.queryKey, (rows) => [job, ...(rows ?? [])]);
      void client.invalidateQueries({
        queryKey: designAccessQuery(viewer?.id ?? '').queryKey,
      });
      setPicker(true);
      setGenerate(false);
      setDescription('');
    },
    onError: (error) => setError(errorMessage(error)),
  });
  const act = (work: Promise<void>) => {
    setError('');
    void work.catch((error: unknown) => setError(errorMessage(error)));
  };
  const images = new Map(assets);
  for (const job of jobs.data ?? [])
    if (job.url) images.set(job.url, job.description);
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Image</span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Close image tools"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <input
          ref={input}
          type="file"
          accept={imageTypes}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) act(onUpload(file));
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          loading={uploadPending}
          onClick={() => input.current?.click()}
        >
          Replace upload
        </Button>
        <Button
          size="sm"
          variant={picker ? 'secondary' : 'ghost'}
          aria-expanded={picker}
          onClick={() => setPicker(!picker)}
        >
          Project Images
        </Button>
        <Button
          size="sm"
          variant={generate ? 'secondary' : 'ghost'}
          aria-expanded={generate}
          onClick={() => setGenerate(!generate)}
        >
          Generate new · {creditCosts.revision} credit
        </Button>
      </div>
      {generate && (
        <form
          className="grid gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            setError('');
            if (description.trim().length >= 3) start.mutate();
          }}
        >
          <label
            htmlFor="design-replacement-brief"
            className="grid gap-1 text-xs"
          >
            Describe the replacement
            <Input
              id="design-replacement-brief"
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <Button
            type="submit"
            size="sm"
            loading={start.isPending}
            disabled={
              description.trim().length < 3 ||
              (access?.remaining ?? Infinity) < creditCosts.revision
            }
          >
            Generate image
          </Button>
          {(access?.remaining ?? Infinity) < creditCosts.revision && (
            <p className="text-xs text-muted-foreground">
              No credits left this month.
            </p>
          )}
        </form>
      )}
      {picker && (
        <div className="grid gap-1 rounded-md border p-1">
          {jobs.isPending && (
            <p role="status" className="p-1 text-xs text-muted-foreground">
              Finding project images…
            </p>
          )}
          {jobs.isError && (
            <Button
              size="sm"
              variant="ghost"
              loading={jobs.isFetching}
              onClick={() => void jobs.refetch()}
            >
              Retry project images
            </Button>
          )}
          {!jobs.isPending &&
            !images.size &&
            !jobs.data?.some((job) => !job.url) && (
              <p className="p-1 text-xs text-muted-foreground">
                No project images yet. Upload or generate one.
              </p>
            )}
          <div className="grid max-h-40 gap-1 overflow-y-auto">
            {[...images].map(([url, description], index) => (
              <Button
                key={url}
                size="sm"
                variant="ghost"
                disabled={busy}
                className="justify-start overflow-hidden"
                onClick={() => act(onPick(url))}
              >
                <img
                  src={url}
                  alt=""
                  width={32}
                  height={20}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-5 w-8 shrink-0 rounded-sm object-cover"
                />
                <span className="truncate">
                  {description && description !== 'Saved project image'
                    ? description
                    : `Project image ${index + 1}`}
                </span>
              </Button>
            ))}
          </div>
          {jobs.data
            ?.filter((job) => !job.url)
            .map((job) => (
              <PendingImage key={job.jobId} chat={chat} {...job} />
            ))}
        </div>
      )}
      <label htmlFor="design-replacement-alt" className="grid gap-1 text-xs">
        Alt text
        <Input
          id="design-replacement-alt"
          value={alt}
          maxLength={500}
          onChange={(event) => onAlt(event.target.value)}
        />
      </label>
      <div
        className="flex items-center gap-1"
        role="group"
        aria-label="Image fit"
      >
        <span className="mr-1 text-xs">Fit</span>
        <Button
          size="sm"
          variant={fit === 'cover' ? 'secondary' : 'ghost'}
          aria-pressed={fit === 'cover'}
          onClick={() => onFit('cover')}
        >
          Cover
        </Button>
        <Button
          size="sm"
          variant={fit === 'contain' ? 'secondary' : 'ghost'}
          aria-pressed={fit === 'contain'}
          onClick={() => onFit('contain')}
        >
          Contain
        </Button>
      </div>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function PendingImage({
  chat,
  jobId,
  description,
}: {
  chat: string;
  jobId: string;
  description: string;
}) {
  const job = useCapabilityJob(jobId);
  const client = useQueryClient();
  const finish = useMutation({
    mutationFn: () => finishEditImage({ data: { chat, jobId } }),
    onSuccess: (url) =>
      client.setQueryData(editImageJobsQuery(chat).queryKey, (rows) =>
        rows?.map((row) => (row.jobId === jobId ? { ...row, url } : row))
      ),
  });
  const receive = useEffectEvent(() => finish.mutate());
  useEffect(() => {
    if (job.data?.status === 'done') receive();
  }, [job.data?.status]);
  if (job.isError || finish.isError)
    return (
      <Button
        size="sm"
        variant="ghost"
        loading={job.isFetching || finish.isPending}
        onClick={() => (job.isError ? void job.refetch() : finish.mutate())}
      >
        Retry image result
      </Button>
    );
  if (job.data?.failed)
    return (
      <p className="truncate p-1 text-xs text-muted-foreground">
        Couldn’t generate: {description}
      </p>
    );
  return (
    <p role="status" className="truncate p-1 text-xs text-muted-foreground">
      Generating: {description}
    </p>
  );
}
