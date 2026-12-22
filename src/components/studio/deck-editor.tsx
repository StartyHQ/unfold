import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowLeft, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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
import { useCapabilityJob } from '@/hooks/use-capability-job';
import {
  deckLayouts,
  deckRevisionCost,
  deckThemes,
  lookForTheme,
  newSlideId,
  type Slide,
} from '@/lib/deck';
import { readDeck } from '@/lib/deck-document';
import { cleanSlideHtml, starterSlide } from '@/lib/deck-html';
import { measureDeckFit } from '@/lib/deck-fit';
import { compositionInfo } from '@/lib/deck-compositions';
import {
  getDeckVersion,
  deckWorkspaceQuery,
  renameDeck,
  restoreDeck,
  reviseDeck,
  saveDeckEdit,
  saveDeckFit,
  themeDeck,
  undoDeck,
  type getDeckWorkspace,
} from '@/lib/decks.functions';
import {
  editImageJobsQuery,
  finishEditImage,
  generateEditImage,
} from '@/lib/design-manual.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage, PublicError } from '@/lib/public-error';
import { presentations } from '@/lib/products';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import { EditorShell, EditorTools } from './editor-shell';
import { DeckSelect } from './deck-controls';
import { SlidePreview } from './deck-preview';
import { DeckPresenter } from './deck-presenter';
import { DeckExportMenu } from './deck-export-menu';
import { DeckShareDialog } from './deck-share-dialog';
import { DeckConversation } from './deck-conversation';

type Versions = Awaited<ReturnType<typeof getDeckWorkspace>>['versions'];
type Outline = Awaited<ReturnType<typeof getDeckWorkspace>>['outline'];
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
  outline,
  chatOpen,
  chatToggle,
}: {
  chat: string;
  viewerId: string;
  title: string;
  latest: string;
  versions: Versions;
  outline: Outline;
  chatOpen: boolean;
  chatToggle: ReactNode;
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
  const [toolMode, setToolMode] = useState<'edit' | 'style' | 'play' | null>(
    null
  );
  const [trying, setTrying] = useState<(typeof deckThemes)[number]['id']>();
  const [edit, setEdit] = useState(false);
  const [imageDraft, setImageDraft] = useState<{
    url: string;
    id?: string;
  } | null>(null);
  const [alt, setAlt] = useState('');
  const [imageBrief, setImageBrief] = useState('');
  const [jobOverride, setJobOverride] = useState('');
  const [fitResult, setFitResult] = useState<{ html: string; ids: string[] }>({
    html: '',
    ids: [],
  });
  const [notesDraft, setNotesDraft] = useState<{
    id: string;
    notes: string;
  } | null>(null);
  const [scope, setScope] = useState<RevisionMode>('slide');
  const [notesOpen, setNotesOpen] = useState(false);
  const [chatProblem, setChatProblem] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [problem, setProblem] = useState('');
  const frame = useRef<Document | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const dragging = useRef<string | null>(null);
  const uploader = useFileUpload();
  const client = useQueryClient();
  const imageJobs = useQuery({
    ...editImageJobsQuery(chat),
    enabled: edit,
  });
  const jobId =
    jobOverride || imageJobs.data?.find(({ url }) => !url)?.jobId || null;
  const imageJob = useCapabilityJob(edit ? jobId : null);
  const startImage = useMutation({
    mutationFn: generateEditImage,
    onSuccess: (job) => {
      setJobOverride(job.jobId);
      setImageBrief('');
      void client.invalidateQueries({
        queryKey: editImageJobsQuery(chat).queryKey,
      });
      void client.invalidateQueries({
        queryKey: designAccessQuery(viewerId).queryKey,
      });
    },
    onError: (error) => setProblem(errorMessage(error)),
  });
  const finishImage = useMutation({
    mutationFn: finishEditImage,
    onSuccess: () => {
      setJobOverride('');
      void client.invalidateQueries({
        queryKey: editImageJobsQuery(chat).queryKey,
      });
    },
    onError: (error) => setProblem(errorMessage(error)),
  });
  const finishedImage = useRef('');
  const collectImage = finishImage.mutate;
  useEffect(() => {
    if (
      edit &&
      jobId &&
      imageJob.data?.status === 'done' &&
      finishedImage.current !== jobId
    ) {
      finishedImage.current = jobId;
      collectImage({ data: { chat, jobId } });
    }
  }, [edit, jobId, imageJob.data?.status, chat, collectImage]);
  const versionHtml = history?.html ?? latest;
  const versionId = history?.id ?? base;
  useEffect(() => {
    const parsed = readDeck(versionHtml);
    if (!parsed || !versionId || edit) return;
    const controller = new AbortController();
    void measureDeckFit(parsed, controller.signal)
      .then(async ({ adjustments, overflow }) => {
        if (controller.signal.aborted) return;
        if (adjustments.length) {
          const saved = await saveDeckFit({
            data: { chat, base: versionId, adjustments },
          });
          if (controller.signal.aborted) return;
          if (saved && versionId !== base)
            setHistory({ id: versionId, html: saved });
          else if (saved)
            void client.invalidateQueries({
              queryKey: deckWorkspaceQuery(viewerId, chat).queryKey,
            });
        }
        setFitResult({ html: versionHtml, ids: overflow });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [versionHtml, versionId, base, edit, chat, viewerId, client]);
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
      if (data.mode === 'add' && deck?.slides.length === 19) setScope('slide');
      await refresh();
      toast.add({ title: 'Revision saved', type: 'success' });
    },
    onError: (error) => setChatProblem(errorMessage(error)),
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
      points: [],
      notes: '',
      ...starterSlide('Slide title', layout, placeholder[layout]),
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
      doc.querySelector('.stage-content :is(h1,h2,.display), .slide-copy h1')
        ?.textContent ?? current.title
    ).trim();
    const points =
      current.html === undefined
        ? Array.from(doc.querySelectorAll('li'), (item) =>
            item.textContent.trim()
          ).filter(Boolean)
        : [];
    if (newTitle.length > 120 || points.some((point) => point.length > 160)) {
      setProblem(
        'Use up to 120 characters for the title and 160 for each point.'
      );
      return;
    }
    const stage = doc.querySelector('.stage-content')?.cloneNode(true);
    let html = current.html;
    if (stage && stage.nodeType === 1) {
      const content = stage as Element;
      for (const img of content.querySelectorAll('img'))
        img.removeAttribute('src');
      for (const node of content.querySelectorAll('[data-chart], [data-icon]'))
        node.replaceChildren();
      const cleaned = cleanSlideHtml(content.innerHTML, { slide: current });
      html =
        imageDraft?.url && !cleaned.slots
          ? `<div class="split"><div class="copy">${cleaned.html}</div><img class="photo" data-slot="1"></div>`
          : cleaned.html;
      if (html.length > 40_000)
        return setProblem('This slide has too much content to save.');
    }
    const next = {
      ...current,
      title: newTitle,
      points,
      ...(imageDraft ? { image: imageDraft.url || undefined } : {}),
      alt,
      html,
      fit: html !== current.html ? undefined : current.fit,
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
  function beginDirect(focusImage = false) {
    setEdit(true);
    setAlt(current?.alt ?? '');
    setProblem('');
    if (focusImage) requestAnimationFrame(() => imageInput.current?.focus());
  }

  const header = (
    <>
      <div className="flex min-w-0 items-center gap-1">
        <Link
          to="/studio"
          search={{ product: presentations.id }}
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label="Back to presentations"
        >
          <ArrowLeft />
        </Link>
        {chatToggle}
        <div className="mr-auto flex min-w-0 items-center gap-1">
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
              <h1 className="min-w-0 truncate text-sm font-semibold">
                {title}
              </h1>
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
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <DeckShareDialog chat={chat} />
        <DeckExportMenu title={title} deck={deck} active={current.id} />
      </div>
    </>
  );
  const strip = (
    <aside
      aria-label="Slides"
      className="min-w-0 rounded-lg border bg-card p-2"
    >
      <ol className="flex items-start gap-2 overflow-x-auto px-1 py-1">
        {deck.slides.map((slide, index) => (
          <li
            key={slide.id}
            className="w-28 shrink-0"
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
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    const target = e.currentTarget.closest('li');
                    const before = e.key === 'ArrowLeft';
                    const sibling = before
                      ? target?.previousElementSibling
                      : target?.nextElementSibling;
                    const next = deck.slides[index + (before ? -1 : 1)];
                    if (next) {
                      sibling?.querySelector('button')?.focus();
                      setSelected(next.id);
                    }
                  }
                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
                    e.preventDefault();
                    duplicate(slide.id);
                  }
                  if (e.key === 'Delete' && !locked && deck.slides.length > 1) {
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
                  Move left
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={locked || index === deck.slides.length - 1}
                  onClick={() => reorder(slide.id, index + 1)}
                >
                  Move right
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
  );
  const addTool = (
    <Popover open={addOpen} onOpenChange={setAddOpen}>
      <PopoverTrigger
        render={
          <Button
            size="xl"
            variant="ghost"
            disabled={locked || deck.slides.length >= 20}
          />
        }
      >
        <Plus /> Add slide
      </PopoverTrigger>
      <PopoverContent className="w-[min(20rem,calc(100vw-2rem))] space-y-3">
        <div>
          <p className="mb-2 text-xs text-muted-foreground">
            Pick a layout · Free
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
  );
  const cost = deckRevisionCost(scope, deck.slides.length);
  return (
    <EditorShell header={header}>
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
      <div
        className="deck-workbench sight-editor-body min-h-0 min-w-0 flex-1"
        data-panel={chatOpen ? 'open' : 'closed'}
      >
        <DeckConversation
          viewerId={viewerId}
          chat={chat}
          open={chatOpen}
          messages={outline?.conversation ?? []}
          status={
            fitResult.html === versionHtml && fitResult.ids.length > 0 ? (
              <div className="max-h-32 space-y-1 overflow-y-auto py-1">
                {fitResult.ids.map((id) => {
                  const number =
                    deck.slides.findIndex((slide) => slide.id === id) + 1;
                  if (!number) return null;
                  return (
                    <div
                      key={id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card p-2 text-xs"
                    >
                      <p>Slide {number} has too much text.</p>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={locked}
                        loading={
                          revise.isPending &&
                          revise.variables?.data.slide === id
                        }
                        onClick={() => {
                          setChatProblem('');
                          revise.mutate({
                            data: {
                              chat,
                              base,
                              slide: id,
                              mode: 'slide',
                              quoted: 1,
                              request:
                                'Shorten the text to fit. Keep the composition, important facts, image and speaker notes unchanged.',
                            },
                          });
                        }}
                      >
                        Shorten it · 1 credit
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null
          }
          card={
            outline &&
            outline.slides.length > 0 && (
              <details className="rounded-lg border bg-background p-3">
                <summary className="cursor-pointer font-medium">
                  Outline · {outline.slides.length} slides · Approved
                </summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                  {outline.slides.map((row, index) => (
                    <li key={index}>{row.title}</li>
                  ))}
                </ol>
              </details>
            )
          }
          placeholder={
            scope === 'slide'
              ? `Change slide ${active + 1}…`
              : scope === 'whole'
                ? 'Change the whole deck…'
                : `Describe a new slide after slide ${active + 1}…`
          }
          cost={`${scope === 'whole' ? 'Up to ' : ''}${cost} ${cost === 1 ? 'credit' : 'credits'}${scope === 'whole' ? ' · 1 per changed slide' : ''}`}
          controls={
            <DeckSelect
              label="Revision scope"
              value={scope}
              choices={[
                { value: 'slide', label: `Slide ${active + 1}` },
                { value: 'whole', label: 'Whole deck' },
                ...(deck.slides.length < 20
                  ? [{ value: 'add' as const, label: 'New slide' }]
                  : []),
              ]}
              disabled={locked}
              onChange={(value) => {
                setScope(value);
                setChatProblem('');
              }}
            />
          }
          suggestions={
            scope === 'slide'
              ? ['Add an image', 'Make it a chart', 'Fewer words']
              : scope === 'whole'
                ? [
                    'More visual, fewer words',
                    'Add photos',
                    'Shorten to 6 slides',
                  ]
                : []
          }
          onSuggestion={(suggestion) => {
            if (suggestion !== 'Add an image') return false;
            beginDirect(true);
            return true;
          }}
          pending={revise.isPending}
          pendingLabel={
            scope === 'add' ? 'Writing the new slide…' : 'Revising your deck…'
          }
          disabled={locked || (scope === 'add' && deck.slides.length >= 20)}
          error={chatProblem}
          onSend={async (request) => {
            setChatProblem('');
            await revise.mutateAsync({
              data: {
                chat,
                base,
                slide: current.id,
                request,
                mode: scope,
                quoted: cost,
              },
            });
          }}
          renderReply={(message) => {
            if (!message.preview || !message.slideId) return null;
            const id = message.slideId;
            const version = versions[(message.version ?? 0) - 1];
            const available =
              Boolean(version) || deck.slides.some((item) => item.id === id);
            return (
              <div className="flex min-w-0 flex-col items-start gap-2">
                <p className="leading-5">{message.text}</p>
                <button
                  type="button"
                  disabled={!available || busy || edit || Boolean(notesDraft)}
                  className="w-[132px] shrink-0 rounded-sm text-left aria-pressed:ring-2 aria-pressed:ring-ring"
                  aria-pressed={
                    current.id === id &&
                    (!version || version.id === (history?.id ?? base))
                  }
                  aria-label={
                    available
                      ? `Select ${message.preview.title}`
                      : 'This slide is no longer in this version'
                  }
                  onClick={() => {
                    setSelected(id);
                    if (version) {
                      setProblem('');
                      if (version.id === base) setHistory(null);
                      else read.mutate({ data: { chat, base: version.id } });
                    }
                  }}
                >
                  <SlidePreview
                    slide={{ ...message.preview, notes: '' }}
                    look={message.previewLook ?? deck.look}
                    className="rounded-sm"
                  />
                </button>
                {history && version?.id === history.id && current.id === id && (
                  <Button
                    size="xl"
                    variant="ghost"
                    loading={restore.isPending}
                    disabled={busy}
                    onClick={() =>
                      restore.mutate({
                        data: { chat, base, version: history.id },
                      })
                    }
                  >
                    Use this version
                  </Button>
                )}
              </div>
            );
          }}
        />
        <section className="sight-canvas min-h-0 min-w-0 space-y-3 overflow-auto p-3 sm:p-4">
          <p className="sr-only">
            Slide {active + 1} of {deck.slides.length} · {current.title}
          </p>
          <div className="deck-stage calm-deck-stage grid min-w-0 content-center">
            <SlidePreview
              key={`${current.id}:${history?.id ?? base}:${edit}`}
              slide={current}
              look={trying ? lookForTheme(trying) : deck.look}
              editable={edit}
              onLoad={frameLoaded}
              className={cn(
                'mx-auto rounded-lg',
                chatOpen ? 'max-w-[960px]' : 'max-w-[1152px]'
              )}
            />
          </div>
          {strip}
          <EditorTools
            mode={toolMode}
            onMode={(mode) => {
              if (toolMode === 'edit' && !mode && (edit || notesDraft)) {
                if (edit) setConfirmLeave(true);
                return;
              }
              if (mode !== 'style') setTrying(undefined);
              if (mode === 'play' && !edit && !notesDraft) setPresent(true);
              setToolMode(mode === 'play' ? null : mode);
            }}
            play={null}
            edit={
              <>
                <Button
                  variant="ghost"
                  size="xl"
                  disabled={locked}
                  onClick={() => beginDirect()}
                >
                  Text
                </Button>
                <Button
                  size="xl"
                  variant="ghost"
                  disabled={locked}
                  onClick={() => beginDirect(true)}
                >
                  {current.image ? 'Swap image' : 'Add image'}
                </Button>
                <Button
                  variant="ghost"
                  size="xl"
                  disabled={locked || deck.slides.length >= 20}
                  onClick={() => duplicate(current.id)}
                >
                  Duplicate
                </Button>
                <Button
                  variant="ghost"
                  size="xl"
                  disabled={locked || deck.slides.length === 1}
                  onClick={() => setDeleteId(current.id)}
                >
                  Delete
                </Button>
                {addTool}
                <Button
                  variant={notesOpen ? 'secondary' : 'ghost'}
                  size="xl"
                  aria-expanded={notesOpen}
                  aria-controls="deck-notes-panel"
                  onClick={() => setNotesOpen(!notesOpen)}
                >
                  Speaker notes
                </Button>
                {!history && (
                  <Button
                    variant="ghost"
                    size="xl"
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
              </>
            }
            style={
              !history && (
                <div className="flex flex-wrap items-center gap-1 px-2">
                  {deckThemes
                    .filter(({ id }) =>
                      ['cobalt', 'porcelain', 'midnight', 'almond'].includes(id)
                    )
                    .slice(0, 4)
                    .map(({ id, label }) => (
                      <Button
                        key={id}
                        variant={trying === id ? 'secondary' : 'ghost'}
                        size="xl"
                        disabled={locked}
                        aria-pressed={trying === id}
                        onClick={() => setTrying(id)}
                      >
                        {label}
                      </Button>
                    ))}
                  <DeckSelect
                    label="More looks"
                    value=""
                    choices={[
                      { value: '', label: 'More' },
                      ...deckThemes.map(({ id, label }) => ({
                        value: id,
                        label,
                      })),
                    ]}
                    disabled={locked}
                    onChange={(value) => {
                      if (value)
                        setTrying(value as (typeof deckThemes)[number]['id']);
                    }}
                  />
                  {trying && (
                    <>
                      <Button
                        size="xl"
                        loading={theme.isPending}
                        disabled={locked}
                        onClick={() => {
                          setProblem('');
                          theme.mutate(
                            { data: { chat, base, theme: trying } },
                            { onSuccess: () => setTrying(undefined) }
                          );
                        }}
                      >
                        Save look
                      </Button>
                      <Button
                        size="xl"
                        variant="ghost"
                        disabled={theme.isPending}
                        onClick={() => setTrying(undefined)}
                      >
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              )
            }
          />
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Version history</summary>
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
            ) : null}
          </details>
          {edit && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
              <p className="mr-auto text-xs text-muted-foreground">
                Click text on the slide to edit it.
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
          {!chatOpen &&
            fitResult.html === versionHtml &&
            fitResult.ids.includes(current.id) && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-xs">
                <p className="mr-auto">
                  Slide {active + 1} has text outside the slide.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  loading={revise.isPending}
                  disabled={locked}
                  onClick={() =>
                    revise.mutate({
                      data: {
                        chat,
                        base,
                        slide: current.id,
                        mode: 'slide',
                        quoted: 1,
                        request:
                          'Shorten the text to fit. Keep the composition, important facts, image and speaker notes unchanged.',
                      },
                    })
                  }
                >
                  Shorten it · 1 credit
                </Button>
              </div>
            )}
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
                ref={imageInput}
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
              {(() => {
                const choices = [
                  ...new Map([
                    ...(outline?.projectImages ?? []).map(
                      (url, index) =>
                        [url, `Source image ${index + 1}`] as const
                    ),
                    ...deck.slides.flatMap(({ image, title }) =>
                      image ? [[image, title] as const] : []
                    ),
                    ...(imageJobs.data ?? []).flatMap(({ url, description }) =>
                      url ? [[url, description] as const] : []
                    ),
                  ]),
                ];
                return (
                  choices.length > 0 && (
                    <DeckSelect
                      label="Choose a project image"
                      value={imageDraft?.url || current.image || ''}
                      choices={choices.map(([value, label]) => ({
                        value,
                        label: label.slice(0, 70),
                      }))}
                      disabled={busy}
                      onChange={(url) => setImageDraft({ url })}
                    />
                  )
                );
              })()}
              <div className="flex w-full flex-wrap items-center gap-2">
                <Input
                  aria-label="New image brief"
                  placeholder="Describe a new image…"
                  value={imageBrief}
                  maxLength={500}
                  className="w-full sm:w-72"
                  onChange={(event) => setImageBrief(event.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  loading={
                    startImage.isPending ||
                    finishImage.isPending ||
                    Boolean(
                      jobId &&
                      !imageJob.isError &&
                      (!imageJob.data || imageJob.data.status === 'pending')
                    )
                  }
                  disabled={busy || imageBrief.trim().length < 3}
                  onClick={() => {
                    setProblem('');
                    const shape = compositionInfo(current.composition)?.[2];
                    startImage.mutate({
                      data: {
                        chat,
                        presentation: true,
                        description: imageBrief.trim(),
                        shape:
                          shape === 'cover'
                            ? 'landscape_16_9'
                            : shape === 'portrait'
                              ? 'portrait_4_3'
                              : 'square_hd',
                      },
                    });
                  }}
                >
                  Make image · 1 credit
                </Button>
                {imageJob.data?.failed && (
                  <span role="status" className="text-xs text-muted-foreground">
                    The image couldn’t be made. Try a different description.
                  </span>
                )}
              </div>
            </div>
          ) : null}
          {notesOpen && (
            <div className="space-y-2" id="deck-notes-panel">
              <label className="sr-only" htmlFor="deck-speaker-notes">
                Speaker notes
              </label>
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
    </EditorShell>
  );
}
