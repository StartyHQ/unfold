import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { DeckConversation } from './deck-conversation';
import { DeckLookPicker, DeckSelect } from './deck-controls';
import {
  deckCost,
  deckImageCount,
  namedChoices,
  type DraftInput,
  type OutlineRow,
} from '@/lib/deck';
import {
  compositionInfo,
  compositions,
  planCompositions,
} from '@/lib/deck-compositions';
import {
  deckWorkspaceQuery,
  generateDeck,
  saveDeckOutline,
  writeDeckOutline,
  type getDeckWorkspace,
} from '@/lib/decks.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { errorMessage } from '@/lib/public-error';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';

type Outline = NonNullable<
  Awaited<ReturnType<typeof getDeckWorkspace>>['outline']
>;
type WorkspaceSnapshot = Awaited<ReturnType<typeof getDeckWorkspace>>;
const blank: OutlineRow = { title: '', points: [], layout: 'list' };
const layouts = compositions.map(([value, label]) => ({ value, label }));
let keySequence = 0;

export function DeckOutline({
  outline,
  initialRevision,
  viewerId,
  chat,
  chatOpen,
}: {
  outline: Outline;
  initialRevision: number;
  viewerId: string;
  chat: string;
  chatOpen: boolean;
}) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<DraftInput>({
    title: outline.title,
    slides: outline.slides,
    text: outline.text,
    images: outline.images,
    lookChoice: outline.lookChoice,
  });
  const [keys, setKeys] = useState(() =>
    outline.slides.map((_, index) => `outline-${index}`)
  );
  const [revision, setRevision] = useState(initialRevision);
  const [lookName, setLookName] = useState(outline.lookName);
  const [saved, setSaved] = useState(() => JSON.stringify(draft));
  const [conversation, setConversation] = useState(outline.conversation);
  const [error, setError] = useState('');
  const dragging = useRef<number | null>(null);
  const initial = useRef(false);
  const refreshLibrary = () =>
    client.invalidateQueries({
      queryKey: presentationProjectsQuery(viewerId).queryKey,
    });
  function cacheOutline(
    updated: DraftInput,
    revision: number,
    lookName: string,
    turns?: Outline['conversation']
  ) {
    client.setQueryData<WorkspaceSnapshot>(
      deckWorkspaceQuery(viewerId, chat).queryKey,
      (snapshot) => {
        if (!snapshot?.outline || snapshot.revision > revision) return snapshot;
        return {
          ...snapshot,
          revision,
          title: updated.title.trim(),
          outline: {
            ...snapshot.outline,
            ...updated,
            title: updated.title.trim(),
            lookName,
            conversation: turns ?? snapshot.outline.conversation,
          },
        };
      }
    );
  }
  const write = useMutation({
    mutationFn: writeDeckOutline,
    onSuccess: (result, { data }) => {
      const updated = {
        ...data.draft,
        title: result.title,
        slides: result.slides,
      };
      setDraft(updated);
      setKeys(result.slides.map(() => `outline-new-${keySequence++}`));
      setSaved(JSON.stringify(updated));
      setConversation(result.conversation);
      setLookName(result.lookName);
      setRevision(result.revision);
      cacheOutline(
        updated,
        result.revision,
        result.lookName,
        result.conversation
      );
      void refreshLibrary();
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const save = useMutation({
    mutationFn: saveDeckOutline,
    onSuccess: (result, { data }) => {
      setRevision(result.revision);
      setLookName(result.lookName);
      setSaved(JSON.stringify(data.draft));
      cacheOutline(data.draft, result.revision, result.lookName);
      void refreshLibrary();
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const generate = useMutation({
    mutationFn: generateDeck,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({
          queryKey: deckWorkspaceQuery(viewerId, chat).queryKey,
        }),
        refreshLibrary(),
      ]);
    },
    onSettled: () =>
      client.invalidateQueries({
        queryKey: designAccessQuery(viewerId).queryKey,
      }),
    onError: (err) => setError(errorMessage(err)),
  });
  const writeOutline = write.mutate;
  useEffect(() => {
    if (
      initial.current ||
      initialRevision ||
      outline.slides.length ||
      !outline.brief
    )
      return;
    initial.current = true;
    writeOutline({
      data: { chat, revision: initialRevision, draft, request: '' },
    });
  }, [
    chat,
    draft,
    initialRevision,
    outline.brief,
    outline.slides.length,
    writeOutline,
  ]);

  const cost = deckCost(draft.slides.length, draft.images);
  const planned = planCompositions(
    draft.slides,
    draft.images === 'AI images' ||
      (draft.images === 'Project images' && outline.imageCount > 0)
  );
  const busy = write.isPending || save.isPending || generate.isPending;
  const dirty = saved !== JSON.stringify(draft);
  const saveOutline = save.mutate;
  useEffect(() => {
    if (!dirty || busy || error || !draft.title.trim()) return;
    const timer = window.setTimeout(
      () => saveOutline({ data: { chat, revision, draft } }),
      650
    );
    return () => clearTimeout(timer);
  }, [busy, chat, dirty, draft, error, revision, saveOutline]);

  function change(updated: Partial<DraftInput>) {
    setError('');
    setDraft((previous) => ({ ...previous, ...updated }));
  }
  function changeRow(index: number, row: Partial<OutlineRow>) {
    change({
      slides: draft.slides.map((slide, i) =>
        i === index ? { ...slide, ...row } : slide
      ),
    });
  }
  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= draft.slides.length || busy)
      return;
    const rows = [...draft.slides];
    const ids = [...keys];
    rows.splice(to, 0, ...rows.splice(from, 1));
    ids.splice(to, 0, ...ids.splice(from, 1));
    change({ slides: rows });
    setKeys(ids);
  }
  function writeAgain(instruction: string) {
    setError('');
    return write.mutateAsync({
      data: {
        chat,
        revision,
        draft: {
          ...draft,
          title: draft.title.trim() || 'Untitled presentation',
        },
        request: instruction,
      },
    });
  }
  async function makeSlides() {
    setError('');
    try {
      const next = dirty
        ? (await save.mutateAsync({ data: { chat, revision, draft } })).revision
        : revision;
      await generate.mutateAsync({
        data: { chat, revision: next, draft, quoted: cost },
      });
    } catch {
      /* shown by the mutation */
    }
  }

  const settings = (
    <section className="space-y-3 rounded-lg border bg-background p-3">
      <h3 className="text-sm font-medium">Before you generate</h3>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Text per slide</span>
        <DeckSelect
          label="Text per slide"
          value={draft.text}
          choices={namedChoices(['Brief', 'Medium', 'Detailed'] as const)}
          onChange={(text) => change({ text })}
          disabled={busy}
        />
        <span className="text-xs text-muted-foreground">Images</span>
        <DeckSelect
          label="Slide images"
          value={draft.images}
          choices={namedChoices([
            'AI images',
            'Project images',
            'None',
          ] as const)}
          onChange={(images) => change({ images })}
          disabled={busy}
        />
        <DeckLookPicker
          viewerId={viewerId}
          value={draft.lookChoice}
          onChange={(lookChoice) => change({ lookChoice })}
          defaultLabel={lookName}
          disabled={busy}
        />
      </div>
      {draft.images === 'Project images' && !outline.imageCount && (
        <p className="text-xs text-muted-foreground">
          No source images are attached. The slides will use type and shapes.
        </p>
      )}
      {draft.images === 'AI images' && (
        <p className="text-xs text-muted-foreground">
          {draft.slides.length >= 3
            ? `Up to ${deckImageCount(draft.slides.length)} original images · 1 credit each, only for completed images`
            : 'Original images on selected slides · 1 credit each'}
        </p>
      )}
      <Button
        loading={generate.isPending}
        disabled={
          busy ||
          !draft.title.trim() ||
          draft.slides.length < 3 ||
          draft.slides.some(({ title }) => !title.trim())
        }
        onClick={() => void makeSlides()}
      >
        Generate {draft.slides.length || ''} slides
      </Button>
      <p className="text-xs text-muted-foreground">
        {draft.slides.length >= 3
          ? `Up to ${cost} credits · 1 per slide (4 minimum)${draft.images === 'AI images' ? ' + 1 per AI image' : ''}`
          : 'Add at least 3 slides for a credit quote.'}
      </p>
    </section>
  );
  return (
    <div
      className="deck-workbench sight-editor-body min-h-0 min-w-0 flex-1"
      data-panel={chatOpen ? 'open' : 'closed'}
    >
      <DeckConversation
        viewerId={viewerId}
        chat={chat}
        open={chatOpen}
        messages={conversation}
        card={settings}
        placeholder="Change the plan…"
        cost="Planning is free"
        pending={write.isPending || generate.isPending}
        pendingLabel={
          generate.isPending ? 'Generating your deck…' : 'Writing your outline…'
        }
        disabled={busy}
        error={error}
        onSend={async (instruction) => {
          await writeAgain(instruction);
        }}
      />
      <section className="sight-canvas min-h-0 min-w-0 space-y-4 overflow-auto p-3 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Slide plan</h2>
          <p className="text-xs text-muted-foreground">
            {draft.slides.length} slides · Click a title to edit · Drag to
            reorder
          </p>
        </div>
        <Input
          aria-label="Presentation title"
          value={draft.title}
          maxLength={80}
          disabled={write.isPending || generate.isPending}
          onChange={(event) => change({ title: event.target.value })}
        />
        {write.isPending && !draft.slides.length && (
          <div
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] items-stretch gap-3"
            aria-hidden="true"
          >
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="aspect-video w-full" />
            ))}
          </div>
        )}
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] items-stretch gap-3">
          {draft.slides.map((row, index) => (
            <li
              key={keys[index]}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (dragging.current !== null) move(dragging.current, index);
                dragging.current = null;
              }}
              className="rounded-xl border bg-card p-3"
            >
              <PlanSketch composition={planned[index]?.composition} />
              <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
                <span
                  draggable={!busy}
                  onDragStart={(event) => {
                    dragging.current = index;
                    event.dataTransfer.setData('text/plain', String(index));
                  }}
                  onDragEnd={() => {
                    dragging.current = null;
                  }}
                  className="flex cursor-grab items-center gap-1 text-xs text-muted-foreground"
                >
                  <GripVertical className="size-4" />
                  {index + 1}
                </span>
                <Input
                  aria-label={`Slide ${index + 1} title`}
                  maxLength={120}
                  value={row.title}
                  placeholder="Slide title"
                  onChange={(event) =>
                    changeRow(index, { title: event.target.value })
                  }
                  disabled={generate.isPending || write.isPending}
                />
              </div>
              <Textarea
                aria-label={`Slide ${index + 1} points`}
                value={row.points.join('\n')}
                placeholder="One point per line"
                maxLength={643}
                className="my-2 min-h-16 text-sm"
                onChange={(event) =>
                  changeRow(index, {
                    points: event.target.value
                      .split('\n')
                      .slice(0, 4)
                      .map((point) => point.slice(0, 160)),
                  })
                }
                disabled={generate.isPending || write.isPending}
              />
              <div className="flex flex-wrap items-center gap-1">
                <DeckSelect
                  label={`Slide ${index + 1} composition`}
                  value={planned[index]?.composition ?? 'statement'}
                  choices={layouts}
                  onChange={(composition) => changeRow(index, { composition })}
                  disabled={generate.isPending || write.isPending}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move slide up"
                  disabled={busy || index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move slide down"
                  disabled={busy || index === draft.slides.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove slide ${index + 1}`}
                  disabled={busy}
                  onClick={() => {
                    change({
                      slides: draft.slides.filter((_, i) => i !== index),
                    });
                    setKeys(keys.filter((_, i) => i !== index));
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
              <Input
                className="mt-2"
                aria-label={`Slide ${index + 1} visual direction`}
                placeholder={
                  compositionInfo(planned[index]?.composition)?.[2]
                    ? 'Photo subject and framing'
                    : 'Visual direction'
                }
                value={row.visual ?? ''}
                maxLength={420}
                disabled={busy}
                onChange={(event) =>
                  changeRow(index, { visual: event.target.value })
                }
              />
            </li>
          ))}
        </ol>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || draft.slides.length >= 20}
          onClick={() => {
            change({ slides: [...draft.slides, blank] });
            setKeys([...keys, `outline-new-${keySequence++}`]);
          }}
        >
          <Plus /> Add slide
        </Button>
        {error && !chatOpen && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <p className="text-xs text-muted-foreground" role="status">
            {write.isPending
              ? 'Writing your outline…'
              : generate.isPending
                ? draft.images === 'AI images'
                  ? 'Designing slides and creating images…'
                  : `Designing ${draft.slides.length} slides…`
                : save.isPending
                  ? 'Saving…'
                  : dirty
                    ? 'Unsaved changes'
                    : draft.slides.length
                      ? 'Outline saved'
                      : 'Outline is free'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <Button
                variant="ghost"
                loading={save.isPending}
                disabled={busy || !draft.title.trim()}
                onClick={() => {
                  setError('');
                  save.mutate({ data: { chat, revision, draft } });
                }}
              >
                Save outline
              </Button>
            )}
            <Button
              variant="outline"
              loading={write.isPending}
              disabled={busy}
              onClick={() => void writeAgain('').catch(() => {})}
            >
              {draft.slides.length ? 'Redo outline' : 'Write outline'}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function PlanSketch({
  composition,
}: {
  composition: OutlineRow['composition'];
}) {
  const shape = compositionInfo(composition)?.[2];
  const center = ['statement', 'divider-slide', 'quotation'].includes(
    composition ?? ''
  );
  const grid = [
    'icon-cards',
    'figures',
    'process',
    'timeline',
    'bento',
    'photo-grid',
    'team',
    'before-after',
  ].includes(composition ?? '');
  return (
    <div
      aria-hidden="true"
      className="mb-2 flex aspect-video items-stretch gap-2 rounded-md border bg-muted/50 p-3"
    >
      <div
        className={`flex min-w-0 flex-1 flex-col justify-center gap-2 ${center ? 'items-center' : 'items-start'}`}
      >
        <span className="h-1 w-6 rounded-full bg-primary/65" />
        <span className="h-2 w-3/4 rounded-sm bg-foreground/55" />
        {grid ? (
          <span className="grid w-full grid-cols-3 items-stretch gap-1">
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={`${composition === 'timeline' || composition === 'process' ? 'h-2' : 'h-5'} rounded-sm border bg-background`}
              />
            ))}
          </span>
        ) : composition === 'comparison' || composition === 'chart' ? (
          <span className="grid w-full grid-cols-3 items-end gap-1">
            <span className="h-2 border bg-background" />
            <span className="h-4 border bg-background" />
            <span className="h-5 border bg-background" />
          </span>
        ) : (
          <>
            <span className="h-1 w-4/5 rounded-full bg-muted-foreground/45" />
            <span className="h-1 w-1/2 rounded-full bg-muted-foreground/45" />
          </>
        )}
      </div>
      {shape && <span className="w-2/5 rounded-sm border bg-muted" />}
    </div>
  );
}
