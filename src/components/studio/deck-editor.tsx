import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowLeft, Play, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useFileUpload } from '@/hooks/use-file-upload';
import { deckLayouts, deckThemes, newSlideId, type Slide } from '@/lib/deck';
import { readDeck } from '@/lib/deck-document';
import {
  getDeckVersion,
  deckWorkspaceQuery,
  renameDeck,
  restoreDeck,
  reviseDeck,
  saveDeckEdit,
  themeDeck,
  undoDeck,
  type getDeckWorkspace,
} from '@/lib/decks.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage, PublicError } from '@/lib/public-error';
import { presentations } from '@/lib/products';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import { CreditGuide } from './credit-guide';
import { DeckSelect } from './deck-controls';
import { SlidePreview } from './deck-preview';
import { DeckPresenter } from './deck-presenter';
import { DeckExportMenu } from './deck-export-menu';
import { DeckShareDialog } from './deck-share-dialog';

type Versions = Awaited<ReturnType<typeof getDeckWorkspace>>['versions'];
type Manual = Parameters<typeof saveDeckEdit>[0]['data']['summary'];
type RevisionMode = Parameters<typeof reviseDeck>[0]['data']['mode'];
const layouts = deckLayouts.map(([value, label]) => ({ value, label }));
const placeholder: Record<Slide['layout'], string[]> = {
  title: ['Add a subtitle'],
  list: ['Add a point'],
  cards: ['First idea', 'Second idea', 'Third idea'],
  numbers: ['Add a key number'],
  image: ['Add a caption or a point'],
  timeline: ['First milestone', 'Next milestone'],
  quote: ['Add a quote'],
  closing: ['Add a next step'],
};

export function DeckEditor({
  chat,
  viewerId,
  title,
  latest,
  versions,
}: {
  chat: string;
  viewerId: string;
  title: string;
  latest: string;
  versions: Versions;
}) {
  const [history, setHistory] = useState<{ id: number; html: string } | null>(
    null
  );
  const [renameOpen, setRenameOpen] = useState(false);
  const [name, setName] = useState(title);
  const deck = readDeck(history?.html ?? latest);
  const base = versions.at(-1)?.id ?? 0;
  const [selected, setSelected] = useState('');
  const current =
    deck?.slides.find(({ id }) => id === selected) ?? deck?.slides[0];
  const active = deck?.slides.findIndex(({ id }) => id === current?.id) ?? 0;
  const [present, setPresent] = useState(false);
  const [edit, setEdit] = useState(false);
  const [imageDraft, setImageDraft] = useState<{
    url: string;
    id?: string;
  } | null>(null);
  const [alt, setAlt] = useState('');
  const [notesDraft, setNotesDraft] = useState<{
    id: string;
    notes: string;
  } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [whole, setWhole] = useState(false);
  const [addPrompt, setAddPrompt] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [problem, setProblem] = useState('');
  const frame = useRef<Document | null>(null);
  const dragging = useRef<string | null>(null);
  const uploader = useFileUpload();
  const client = useQueryClient();
  const refresh = async () => {
    await client.invalidateQueries({
      queryKey: deckWorkspaceQuery(viewerId, chat).queryKey,
    });
    void client.invalidateQueries({
      queryKey: presentationProjectsQuery(viewerId).queryKey,
    });
  };
  const showError = (error: unknown) => setProblem(errorMessage(error));
  const save = useMutation({
    mutationFn: saveDeckEdit,
    onSuccess: async (_result, { data }) => {
      await refresh();
      if (data.summary === 'Edited speaker notes') {
        setNotesDraft((draft) =>
          draft &&
          data.slides.find(({ id }) => id === draft.id)?.notes === draft.notes
            ? null
            : draft
        );
      } else {
        setEdit(false);
        setImageDraft(null);
        toast.add({ title: data.summary, type: 'success' });
      }
    },
    onError: showError,
  });
  const theme = useMutation({
    mutationFn: themeDeck,
    onSuccess: refresh,
    onError: showError,
  });
  const revise = useMutation({
    mutationFn: reviseDeck,
    onSuccess: async (id, { data }) => {
      setSelected(id);
      if (data.mode === 'add') {
        setAddOpen(false);
        setAddPrompt('');
      }
      if (data.mode === 'whole' || data.mode === 'slide') setPrompt('');
      await refresh();
      toast.add({ title: 'Revision saved', type: 'success' });
    },
    onError: showError,
    onSettled: () =>
      client.invalidateQueries({
        queryKey: designAccessQuery(viewerId).queryKey,
      }),
  });
  const read = useMutation({
    mutationFn: getDeckVersion,
    onSuccess: (html, { data }) => setHistory({ html, id: data.base }),
    onError: showError,
  });
  const restore = useMutation({
    mutationFn: restoreDeck,
    onSuccess: async () => {
      await refresh();
      setHistory(null);
    },
    onError: showError,
  });
  const rename = useMutation({
    mutationFn: renameDeck,
    onSuccess: async () => {
      await refresh();
      setRenameOpen(false);
    },
    onError: showError,
  });
  const undo = useMutation({
    mutationFn: undoDeck,
    onSuccess: refresh,
    onError: showError,
  });
  const busy =
    save.isPending ||
    theme.isPending ||
    revise.isPending ||
    read.isPending ||
    restore.isPending ||
    undo.isPending ||
    uploader.isPending;
  const locked = busy || Boolean(history) || edit || notesDraft !== null;
  useEffect(() => {
    if (locked || present) return;
    const key = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key.toLowerCase() !== 'p' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (event.target as Element | null)?.closest?.(
          'input,textarea,[contenteditable],[role=dialog],[role=menu]'
        )
      )
        return;
      event.preventDefault();
      setPresent(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [locked, present]);
  const navigation = useBlocker({
    shouldBlockFn: () => edit || notesDraft !== null,
    enableBeforeUnload: () => edit || notesDraft !== null,
    withResolver: true,
  });
  const saveIt = save.mutate;
  useEffect(() => {
    if (!notesDraft || busy || !deck || history || problem) return;
    const timer = window.setTimeout(
      () =>
        saveIt({
          data: {
            chat,
            base,
            slides: deck.slides.map((slide) =>
              slide.id === notesDraft.id
                ? { ...slide, notes: notesDraft.notes }
                : slide
            ),
            summary: 'Edited speaker notes',
          },
        }),
      700
    );
    return () => clearTimeout(timer);
  }, [base, busy, chat, deck, history, notesDraft, problem, saveIt]);

  if (!deck || !current)
    return (
      <main className="p-4">
        <h1>{title}</h1>
        <p role="alert">This version couldn’t be opened.</p>
        <Button
          variant="outline"
          onClick={() => setHistory(null)}
          disabled={!history}
        >
          Open newest version
        </Button>
      </main>
    );

  const notes =
    notesDraft?.id === current.id ? notesDraft.notes : current.notes;
  const saveSlides = (slides: Slide[], summary: Manual, next?: string) => {
    setProblem('');
    if (next) setSelected(next);
    save.mutate({ data: { chat, base, slides, summary } });
  };
  function requestRevision(
    mode: RevisionMode,
    request: string,
    layout?: Slide['layout']
  ) {
    if (!current || !request.trim() || locked) return;
    setProblem('');
    revise.mutate({
      data: { chat, base, slide: current.id, request, mode, layout },
    });
  }
  function reorder(id: string, index: number) {
    if (!deck || locked || index < 0 || index >= deck.slides.length) return;
    const from = deck.slides.findIndex((slide) => slide.id === id);
    if (from === -1 || from === index) return;
    const rows = [...deck.slides];
    rows.splice(index, 0, ...rows.splice(from, 1));
    saveSlides(rows, 'Reordered slides', id);
  }
  function duplicate(id: string) {
    if (!deck || locked || deck.slides.length >= 20) return;
    const index = deck.slides.findIndex((slide) => slide.id === id);
    const from = deck.slides[index];
    if (!from) return;
    const copy = { ...from, id: newSlideId() };
    saveSlides(
      deck.slides.toSpliced(index + 1, 0, copy),
      'Duplicated slide',
      copy.id
    );
  }
  function addLayout(layout: Slide['layout']) {
    if (!deck || locked || deck.slides.length >= 20) return;
    const slide: Slide = {
      id: newSlideId(),
      layout,
      title: 'Slide title',
      points: placeholder[layout],
      notes: '',
    };
    setAddOpen(false);
    saveSlides(
      deck.slides.toSpliced(active + 1, 0, slide),
      'Added slide',
      slide.id
    );
  }
  function saveDirect() {
    if (!deck || !current || !frame.current) return;
    const doc = frame.current;
    const newTitle = (
      doc.querySelector('h1')?.textContent ?? current.title
    ).trim();
    const points = Array.from(doc.querySelectorAll('li'), (item) =>
      item.textContent.trim()
    ).filter(Boolean);
    if (newTitle.length > 120 || points.some((point) => point.length > 160)) {
      setProblem(
        'Use up to 120 characters for the title and 160 for each point.'
      );
      return;
    }
    const next = {
      ...current,
      title: newTitle,
      points,
      ...(imageDraft ? { image: imageDraft.url || undefined } : {}),
      alt,
    };
    setProblem('');
    save.mutate({
      data: {
        chat,
        base,
        slides: deck.slides.map((slide) =>
          slide.id === current.id ? next : slide
        ),
        summary: imageDraft ? 'Replaced image' : 'Edited slide',
        upload: imageDraft?.id,
      },
    });
  }
  function frameLoaded(event: React.SyntheticEvent<HTMLIFrameElement>) {
    if (!edit) return;
    const doc = event.currentTarget.contentDocument;
    frame.current = doc;
    doc?.addEventListener('paste', (paste) => {
      paste.preventDefault();
      doc.execCommand(
        'insertText',
        false,
        paste.clipboardData?.getData('text/plain') ?? ''
      );
    });
    doc?.addEventListener('keydown', (key) => {
      if (key.key === 'Enter') key.preventDefault();
    });
  }
  function closeEdit() {
    setConfirmLeave(false);
    setEdit(false);
    setImageDraft(null);
    setProblem('');
  }

  return (
    <main className="min-w-0 overflow-y-auto">
      {present && (
        <DeckPresenter
          title={title}
          slides={deck.slides}
          look={deck.look}
          index={active}
          onIndex={(index) => setSelected(deck.slides[index]?.id ?? current.id)}
          onExit={() => setPresent(false)}
          privateView
        />
      )}
      <header className="flex min-h-12 flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Link
          to={presentations.to}
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label="Back to presentations"
        >
          <ArrowLeft />
        </Link>
        <div className="mr-auto flex min-w-0 items-center gap-1">
          <h1 className="min-w-0 truncate text-sm font-semibold">{title}</h1>
          <Dialog
            open={renameOpen}
            onOpenChange={(open) => {
              setRenameOpen(open);
              if (open) {
                setName(title);
                setProblem('');
              }
            }}
          >
            <DialogTrigger render={<Button variant="ghost" size="sm" />}>
              Rename
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Rename presentation</DialogTitle>
              </DialogHeader>
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (name.trim())
                    rename.mutate({ data: { chat, title: name } });
                }}
              >
                <Input
                  aria-label="Presentation title"
                  value={name}
                  maxLength={80}
                  onChange={(event) => setName(event.target.value)}
                />
                {problem && (
                  <p role="alert" className="text-sm text-destructive">
                    {problem}
                  </p>
                )}
                <Button
                  type="submit"
                  loading={rename.isPending}
                  disabled={!name.trim()}
                >
                  Save title
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={!present}
            onClick={() => setPresent(false)}
          >
            Design
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={present}
            disabled={edit || Boolean(notesDraft)}
            onClick={() => setPresent(true)}
          >
            <Play /> Present
          </Button>
          <CreditGuide />
          <DeckShareDialog chat={chat} />
          <DeckExportMenu title={title} deck={deck} active={current.id} />
        </div>
      </header>
      <div className="grid min-w-0 items-start lg:grid-cols-[minmax(140px,212px)_minmax(0,1fr)]">
        <aside
          aria-label="Slides"
          className="min-w-0 border-b bg-card px-2 py-3 lg:sticky lg:top-0 lg:max-h-[calc(100svh-4rem)] lg:overflow-y-auto lg:border-r lg:border-b-0"
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <h2 className="text-xs font-semibold">Slides</h2>
            <Popover open={addOpen} onOpenChange={setAddOpen}>
              <PopoverTrigger
                render={
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={locked || deck.slides.length >= 20}
                  />
                }
              >
                <Plus /> Add slide
              </PopoverTrigger>
              <PopoverContent className="w-[min(20rem,calc(100vw-2rem))] space-y-3">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    requestRevision('add', addPrompt);
                  }}
                  className="space-y-2"
                >
                  <Input
                    aria-label="Describe a new slide"
                    placeholder="Describe a slide to add…"
                    value={addPrompt}
                    onChange={(e) => setAddPrompt(e.target.value)}
                    maxLength={2200}
                  />
                  <Button
                    type="submit"
                    loading={revise.isPending}
                    disabled={!addPrompt.trim() || locked}
                  >
                    Write slide · 1 credit
                  </Button>
                </form>
                <div className="border-t pt-2">
                  <p className="mb-2 text-xs text-muted-foreground">
                    Or pick a layout · Free
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {layouts.slice(0, 6).map(({ value, label }) => (
                      <Button
                        key={value}
                        variant="outline"
                        size="sm"
                        disabled={locked}
                        onClick={() => addLayout(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                {problem && (
                  <p role="alert" className="text-xs text-destructive">
                    {problem}
                  </p>
                )}
              </PopoverContent>
            </Popover>
          </div>
          <ol className="flex items-start gap-2 overflow-x-auto px-1 pb-1 lg:flex-col lg:items-stretch lg:overflow-x-visible">
            {deck.slides.map((slide, index) => (
              <li
                key={slide.id}
                className="w-28 shrink-0 lg:w-full"
                onDragOver={(e) => {
                  if (!locked) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragging.current) reorder(dragging.current, index);
                  dragging.current = null;
                }}
              >
                <ContextMenu>
                  <ContextMenuTrigger
                    render={<button type="button" />}
                    aria-label={`Slide ${index + 1}: ${slide.title}`}
                    aria-current={slide.id === current.id ? 'true' : undefined}
                    className={cn(
                      'block w-full rounded-lg border p-1 text-left focus-visible:outline-2 focus-visible:outline-ring',
                      slide.id === current.id
                        ? 'border-primary bg-accent'
                        : 'hover:bg-accent'
                    )}
                    draggable={!locked}
                    onDragStart={(e) => {
                      dragging.current = slide.id;
                      e.dataTransfer.setData('text/plain', slide.id);
                    }}
                    onDragEnd={() => {
                      dragging.current = null;
                    }}
                    onClick={() => {
                      if (!edit && !notesDraft) setSelected(slide.id);
                    }}
                    onKeyDown={(e) => {
                      if (edit || notesDraft) return;
                      const target = (e.currentTarget as HTMLElement).closest(
                        'li'
                      );
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        const sibling =
                          e.key === 'ArrowUp'
                            ? target?.previousElementSibling
                            : target?.nextElementSibling;
                        (
                          sibling?.querySelector('button') as HTMLElement | null
                        )?.focus();
                        if (sibling)
                          setSelected(
                            deck.slides[index + (e.key === 'ArrowUp' ? -1 : 1)]!
                              .id
                          );
                      }
                      if (
                        (e.metaKey || e.ctrlKey) &&
                        e.key.toLowerCase() === 'd'
                      ) {
                        e.preventDefault();
                        duplicate(slide.id);
                      }
                      if (
                        e.key === 'Delete' &&
                        !locked &&
                        deck.slides.length > 1
                      ) {
                        e.preventDefault();
                        setDeleteId(slide.id);
                      }
                    }}
                  >
                    <SlidePreview
                      slide={slide}
                      look={deck.look}
                      className="rounded-sm"
                    />
                    <span className="block truncate px-1 pt-1 text-xs">
                      {index + 1}. {slide.title}
                    </span>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    <ContextMenuItem
                      disabled={locked || deck.slides.length >= 20}
                      onClick={() => duplicate(slide.id)}
                    >
                      Duplicate
                    </ContextMenuItem>
                    <ContextMenuItem
                      disabled={locked || index === 0}
                      onClick={() => reorder(slide.id, index - 1)}
                    >
                      Move up
                    </ContextMenuItem>
                    <ContextMenuItem
                      disabled={locked || index === deck.slides.length - 1}
                      onClick={() => reorder(slide.id, index + 1)}
                    >
                      Move down
                    </ContextMenuItem>
                    <ContextMenuItem
                      disabled={locked || deck.slides.length >= 20}
                      onClick={() => {
                        setSelected(slide.id);
                        setAddOpen(true);
                      }}
                    >
                      Add slide after
                    </ContextMenuItem>
                    <ContextMenuItem
                      disabled={locked || deck.slides.length === 1}
                      onClick={() => setDeleteId(slide.id)}
                    >
                      Delete
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              </li>
            ))}
          </ol>
        </aside>
        <section className="min-w-0 space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-xs font-medium tabular-nums">
              Slide {active + 1} of {deck.slides.length}
            </p>
            <DeckSelect
              label="Change slide layout, 1 credit"
              value={current.layout}
              choices={layouts.map(({ value, label }) => ({
                value,
                label: `${label} · 1 credit`,
              }))}
              disabled={locked}
              onChange={(value) => {
                if (value !== current.layout)
                  requestRevision(
                    'layout',
                    'Change this slide to the selected layout, keeping its title, points and notes.',
                    value
                  );
              }}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={locked}
              onClick={() => {
                setEdit(true);
                setAlt(current.alt ?? '');
                setProblem('');
              }}
            >
              Edit directly
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={locked || deck.slides.length >= 20}
              onClick={() => duplicate(current.id)}
            >
              Duplicate
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={locked || deck.slides.length === 1}
              onClick={() => setDeleteId(current.id)}
            >
              Delete
            </Button>
            <DeckSelect
              label="Versions"
              value={String(history?.id ?? base)}
              choices={versions
                .map(({ id, summary }, index) => ({
                  value: String(id),
                  label: `Version ${index + 1}${summary ? ` · ${summary}` : ''}`,
                }))
                .reverse()}
              disabled={busy || edit || Boolean(notesDraft)}
              onChange={(value) => {
                setProblem('');
                if (Number(value) === base) setHistory(null);
                else read.mutate({ data: { chat, base: Number(value) } });
              }}
            />
            {history ? (
              <Button
                variant="outline"
                size="sm"
                loading={restore.isPending}
                disabled={busy}
                onClick={() =>
                  restore.mutate({ data: { chat, base, version: history.id } })
                }
              >
                Restore version
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                loading={undo.isPending}
                disabled={
                  locked ||
                  versions.length < 2 ||
                  versions.at(-1)?.scheme !== 'deck-manual'
                }
                onClick={() => {
                  setProblem('');
                  undo.mutate({ data: { chat, base } });
                }}
              >
                Undo
              </Button>
            )}
          </div>
          {edit && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
              <p className="mr-auto text-xs text-muted-foreground">
                Click the title or a point on the slide to edit.
              </p>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setConfirmLeave(true)}
              >
                Discard
              </Button>
              <Button
                loading={save.isPending}
                disabled={busy}
                onClick={saveDirect}
              >
                Save as new version
              </Button>
            </div>
          )}
          <div className="deck-stage grid min-w-0 content-center rounded-xl border p-2 sm:p-5">
            <SlidePreview
              key={`${current.id}:${history?.id ?? base}:${edit}`}
              slide={current}
              look={deck.look}
              editable={edit}
              onLoad={frameLoaded}
              className="mx-auto max-w-[1100px] rounded-lg ring-1 ring-border"
            />
          </div>
          {edit ? (
            <div className="flex flex-wrap items-center gap-2">
              <label
                className="text-xs text-muted-foreground"
                htmlFor="slide-image"
              >
                Slide image
              </label>
              <Input
                id="slide-image"
                type="file"
                className="w-full sm:w-64"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setProblem('');
                  if (file.size > 8 * 1024 * 1024)
                    return showError(
                      new PublicError('Choose an image up to 8 MB.')
                    );
                  try {
                    const upload = await uploader.mutateAsync(file);
                    setImageDraft({ url: upload.url, id: upload.fileId });
                  } catch (error) {
                    showError(error);
                  }
                }}
              />
              {(imageDraft?.url || (imageDraft === null && current.image)) && (
                <>
                  <Input
                    aria-label="Image description"
                    placeholder="Describe the image"
                    maxLength={180}
                    className="w-full sm:w-52"
                    value={alt}
                    onChange={(e) => setAlt(e.target.value)}
                  />
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setImageDraft({ url: '' })}
                  >
                    Remove image
                  </Button>
                </>
              )}
              {imageDraft && (
                <p className="text-xs text-muted-foreground">
                  {imageDraft.url
                    ? 'Replacement will appear after saving.'
                    : 'Image will be removed on save.'}
                </p>
              )}
            </div>
          ) : (
            !history && (
              <form
                className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  requestRevision(whole ? 'whole' : 'slide', prompt);
                }}
              >
                <Input
                  aria-label="Describe a slide edit"
                  placeholder="Turn this into a timeline…"
                  className="min-w-0 flex-1"
                  maxLength={2200}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <Button
                  variant={whole ? 'secondary' : 'ghost'}
                  aria-pressed={whole}
                  onClick={() => setWhole(!whole)}
                  disabled={locked}
                >
                  {whole ? 'Whole deck' : 'This slide'}
                </Button>
                <Button
                  type="submit"
                  loading={revise.isPending}
                  disabled={locked || !prompt.trim()}
                >
                  Revise · 1 credit
                </Button>
              </form>
            )
          )}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                className="text-sm font-medium"
                htmlFor="deck-speaker-notes"
              >
                Speaker notes
              </label>
              {!history && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={locked}
                  onClick={() =>
                    requestRevision(
                      'notes',
                      'Expand the private speaker notes with a concise spoken explanation and a transition.'
                    )
                  }
                >
                  Expand notes · 1 credit
                </Button>
              )}
            </div>
            <Textarea
              id="deck-speaker-notes"
              maxLength={6000}
              value={notes}
              readOnly={Boolean(history) || edit}
              disabled={revise.isPending}
              placeholder="Private notes for presenter view…"
              onChange={(e) => {
                const value = e.target.value;
                setProblem('');
                setNotesDraft(
                  value === current.notes && !save.isPending
                    ? null
                    : { id: current.id, notes: value }
                );
              }}
            />
            <p role="status" className="text-xs text-muted-foreground">
              {notesDraft
                ? save.isPending
                  ? 'Saving speaker notes…'
                  : 'Unsaved speaker notes'
                : 'Notes are never included in a Share link.'}
            </p>
            {notesDraft && problem && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setProblem('');
                  saveSlides(
                    deck.slides.map((slide) =>
                      slide.id === notesDraft.id
                        ? { ...slide, notes: notesDraft.notes }
                        : slide
                    ),
                    'Edited speaker notes'
                  );
                }}
              >
                Retry notes save
              </Button>
            )}
          </div>
          {!history && (
            <section className="space-y-2 border-t pt-3">
              <h2 className="text-sm font-medium">
                Themes{' '}
                <span className="font-normal text-muted-foreground">
                  · Applies to every slide
                </span>
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {deck.look.name}
                </span>
                {deckThemes
                  .filter(({ id }) =>
                    ['cobalt', 'porcelain', 'midnight'].includes(id)
                  )
                  .map(({ id, label }) => (
                    <Button
                      key={id}
                      variant="outline"
                      size="sm"
                      disabled={locked || deck.look.name === label}
                      onClick={() => {
                        setProblem('');
                        theme.mutate({ data: { chat, base, theme: id } });
                      }}
                    >
                      {id === 'porcelain' ? 'Paper' : label}
                    </Button>
                  ))}
                <DeckSelect
                  label="More themes"
                  value=""
                  choices={[
                    { value: '', label: 'More themes' },
                    ...deckThemes.map(({ id, label }) => ({
                      value: id,
                      label,
                    })),
                  ]}
                  disabled={locked}
                  onChange={(value) => {
                    if (value) {
                      setProblem('');
                      theme.mutate({
                        data: {
                          chat,
                          base,
                          theme: value as (typeof deckThemes)[number]['id'],
                        },
                      });
                    }
                  }}
                />
              </div>
              {theme.isPending && (
                <p role="status" className="text-xs text-muted-foreground">
                  Applying theme…
                </p>
              )}
            </section>
          )}
          {problem && (
            <p
              className="rounded-lg border bg-card p-3 text-sm text-destructive"
              role="alert"
            >
              {problem}
            </p>
          )}
        </section>
      </div>
      <AlertDialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this slide?</AlertDialogTitle>
            <AlertDialogDescription>
              You can undo this from the slide toolbar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep slide</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const slides = deck.slides.filter(({ id }) => id !== deleteId);
                if (deleteId && slides.length && !locked)
                  saveSlides(
                    slides,
                    'Deleted slide',
                    deleteId === current.id
                      ? slides[Math.min(active, slides.length - 1)]?.id
                      : undefined
                  );
                setDeleteId(null);
              }}
            >
              Delete slide
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={confirmLeave || navigation.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmLeave(false);
            navigation.reset?.();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Changes that haven’t been saved will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                closeEdit();
                if (navigation.status === 'blocked') navigation.proceed();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
