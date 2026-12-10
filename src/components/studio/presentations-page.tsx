import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { ModeToggle } from '@/components/mode-toggle';
import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
import { DeckLookPicker, DeckSelect } from '@/components/studio/deck-controls';
import { DeckWorkspace } from '@/components/studio/deck-workspace';
import { DeckCover } from '@/components/studio/deck-preview';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { designPageId } from '@/lib/design-studio';
import {
  blankDeck,
  deckSourcesQuery,
  startDeckOutline,
} from '@/lib/decks.functions';
import { deckStart, namedChoices } from '@/lib/deck';
import { useFileUpload } from '@/hooks/use-file-upload';
import { errorMessage, PublicError } from '@/lib/public-error';
import { presentations } from '@/lib/products';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';

const slideChoices = ['Auto', '5', '8', '12'] as const;
const starters = [
  {
    label: 'Pitch deck',
    slides: '8',
    prompt:
      'A pitch deck for [company]: problem, solution, market, product, traction, team and the ask.',
  },
  {
    label: 'Sales deck',
    slides: '8',
    prompt:
      'A sales deck for [product]: customer challenge, what changes, proof, pricing and next steps.',
  },
  {
    label: 'Workshop',
    slides: '12',
    prompt:
      'A workshop on [topic]: learning goals, a short example, a group activity and a debrief.',
  },
  {
    label: 'Team update',
    slides: '5',
    prompt:
      'A team update on [project]: progress, key decisions, risks, priorities and next steps.',
  },
  {
    label: 'Lesson',
    slides: '8',
    prompt:
      'A lesson on [topic] for [audience]: explain the core idea, show an example and check understanding.',
  },
] as const;

export function PresentationsPage({
  viewerId,
  project,
  expanded,
  setExpanded,
}: {
  viewerId: string;
  project?: { chat: string; title: string };
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
}) {
  const projects = useQuery(presentationProjectsQuery(viewerId));
  const sources = useQuery({
    ...deckSourcesQuery(viewerId),
    enabled: !project,
  });
  const client = useQueryClient();
  const navigate = useNavigate();
  const upload = useFileUpload();
  const [filter, setFilter] = useState('');
  const [prompt, setPrompt] = useState('');
  const [slides, setSlides] = useState<(typeof slideChoices)[number]>('Auto');
  const [source, setSource] =
    useState<(typeof deckStart.shape.source.options)[number]>('Prompt');
  const [sourceDesign, setSourceDesign] = useState('');
  const [look, setLook] = useState('default');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const [starterToUse, setStarterToUse] = useState<
    (typeof starters)[number] | null
  >(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const matches = (projects.data ?? []).filter(({ title }) =>
    title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  async function openProject({ id }: { id: string }) {
    void client.invalidateQueries({
      queryKey: presentationProjectsQuery(viewerId).queryKey,
    });
    await navigate({
      to: '/studio/design/$designId',
      params: { designId: id },
    });
  }
  const create = useMutation({
    mutationFn: async () => {
      if (
        source === 'File' &&
        file &&
        (file.size > 10 * 1024 * 1024 || !/\.(pdf|docx|pptx)$/i.test(file.name))
      )
        throw new PublicError(
          'Choose a PDF, Word or PowerPoint file up to 10 MB.'
        );
      const attachment =
        source === 'File' && file ? await upload.mutateAsync(file) : undefined;
      const draft = deckStart.safeParse({
        brief: prompt,
        count: slides,
        source,
        look,
        sourceDesign,
        file: attachment?.fileId,
      });
      if (!draft.success)
        throw new PublicError('Check the brief and try again.');
      return startDeckOutline({ data: draft.data });
    },
    onSuccess: openProject,
    onError: (err) => setProblem(errorMessage(err)),
  });
  const createBlank = useMutation({
    mutationFn: () => blankDeck({ data: { look } }),
    onSuccess: openProject,
    onError: (err) => setProblem(errorMessage(err)),
  });
  const waiting = create.isPending || createBlank.isPending;
  const canStart =
    source === 'A design'
      ? Boolean(sourceDesign)
      : source === 'File'
        ? Boolean(file)
        : Boolean(prompt.trim());
  function applyStarter(starter: (typeof starters)[number]) {
    setSource('Prompt');
    setPrompt(starter.prompt);
    setSlides(starter.slides);
    setStarterToUse(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <ProductSidebar
      product={presentations}
      projects={projects}
      filter={filter}
      setFilter={setFilter}
      activeChat={project?.chat}
      expanded={expanded}
      setExpanded={setExpanded}
    >
      {project ? (
        <DeckWorkspace
          key={project.chat}
          chat={project.chat}
          viewerId={viewerId}
          title={project.title}
        />
      ) : (
        <main className="sight-dash-main relative min-w-0">
          <div className="absolute top-3 right-4 hidden md:block">
            <ModeToggle />
          </div>
          <Reveal>
            <div className="sight-home-intro mx-auto w-full max-w-[46rem] text-center">
              <p className="mb-3 text-sm font-medium text-muted-foreground">
                Presentations
              </p>
              <h1 className="font-display text-[clamp(2.25rem,5.2vw,3rem)] leading-[1.06] font-light tracking-[-0.06em] text-balance">
                What do you want to present?
              </h1>
            </div>
            <div className="mx-auto w-full max-w-[46rem]">
              <form
                className="sight-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!waiting && canStart) {
                    setProblem('');
                    create.mutate();
                  }
                }}
              >
                <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
                  <span className="text-xs text-muted-foreground">From</span>
                  <DeckSelect
                    label="Presentation source"
                    value={source}
                    choices={namedChoices(deckStart.shape.source.options)}
                    onChange={(value) => {
                      setSource(value);
                      setProblem('');
                    }}
                    disabled={waiting}
                  />
                  {source === 'A design' && (
                    <DeckSelect
                      label="Source design"
                      value={sourceDesign}
                      choices={[
                        {
                          value: '',
                          label: sources.isPending
                            ? 'Finding designs…'
                            : 'Choose a design',
                        },
                        ...(sources.data ?? []).map(({ chat, title }) => ({
                          value: chat,
                          label: title,
                        })),
                      ]}
                      onChange={setSourceDesign}
                      disabled={waiting || sources.isPending}
                    />
                  )}
                </div>
                {source === 'File' && (
                  <div className="space-y-1 px-3 pt-3">
                    <Input
                      type="file"
                      accept=".pdf,.docx,.pptx"
                      aria-label="Source document"
                      onChange={(event) =>
                        setFile(event.target.files?.[0] ?? null)
                      }
                      disabled={waiting}
                    />
                    <p className="text-xs text-muted-foreground">
                      PDF, Word or PowerPoint, up to 10 MB. AI reads the file to
                      write your outline.
                    </p>
                  </div>
                )}
                <Textarea
                  ref={input}
                  aria-label="Presentation brief"
                  placeholder={
                    source === 'Pasted text'
                      ? 'Paste your notes, article or script…'
                      : source === 'A design' || source === 'File'
                        ? 'Optional: tell us which parts to focus on…'
                        : 'Describe your talk, audience, and what you want them to take away…'
                  }
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  maxLength={source === 'Pasted text' ? 20_000 : 2200}
                  disabled={waiting}
                  onKeyDown={(event) => {
                    if (
                      source === 'Prompt' &&
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  className="min-h-28 resize-y rounded-none border-0 bg-transparent px-4 py-3 shadow-none focus-visible:ring-0"
                />
                <div
                  className="flex flex-wrap items-center gap-2 border-t px-3 py-2"
                  role="group"
                  aria-label="Slide count"
                >
                  <span className="px-1 text-xs text-muted-foreground">
                    Slides
                  </span>
                  {slideChoices.map((count) => (
                    <Button
                      key={count}
                      size="sm"
                      variant={count === slides ? 'secondary' : 'ghost'}
                      aria-pressed={count === slides}
                      disabled={waiting}
                      onClick={() => setSlides(count)}
                    >
                      {count}
                    </Button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3">
                  <DeckLookPicker
                    viewerId={viewerId}
                    value={look}
                    onChange={setLook}
                    disabled={waiting}
                  />
                  <Button
                    type="submit"
                    loading={create.isPending}
                    disabled={waiting || !canStart}
                  >
                    Write outline
                  </Button>
                </div>
              </form>
              {(problem || (source === 'A design' && sources.isError)) && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {problem || 'Your designs couldn’t be loaded.'}
                </p>
              )}
              <div
                className="mt-4 flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Start from a type"
              >
                <span className="mr-1 text-xs text-muted-foreground">
                  Start from a type
                </span>
                {starters.map((starter) => (
                  <Button
                    key={starter.label}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (
                        prompt.trim() &&
                        !starters.some((starter) => starter.prompt === prompt)
                      )
                        setStarterToUse(starter);
                      else applyStarter(starter);
                    }}
                  >
                    {starter.label}
                  </Button>
                ))}
              </div>
            </div>
          </Reveal>
          <section
            className="sight-library mx-auto w-full max-w-[72rem]"
            aria-labelledby="your-presentations"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2
                id="your-presentations"
                className="font-heading text-xl font-medium tracking-tight"
              >
                Your presentations
              </h2>
              <Button
                variant="outline"
                loading={createBlank.isPending}
                disabled={waiting}
                onClick={() => {
                  setProblem('');
                  createBlank.mutate();
                }}
              >
                <Plus /> Blank presentation
              </Button>
            </div>
            {projects.isPending ? (
              <div
                role="status"
                aria-label="Loading presentations"
                className="grid grid-cols-2 items-stretch gap-3 xl:grid-cols-3"
              >
                <Skeleton className="aspect-video" />
                <Skeleton className="aspect-video" />
              </div>
            ) : projects.isError ? (
              <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
                <p className="text-sm text-muted-foreground">
                  Couldn’t load presentations.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  loading={projects.isFetching}
                  onClick={() => void projects.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : matches.length ? (
              <div className="grid grid-cols-1 items-stretch gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
                {matches.map(({ chat, title, cover, count, edited }) => {
                  const designId = designPageId(chat);
                  if (!designId) return null;
                  return (
                    <Link
                      key={chat}
                      to="/studio/design/$designId"
                      params={{ designId }}
                      className="block min-w-0 overflow-hidden rounded-xl border bg-card hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      {cover ? (
                        <DeckCover html={cover} />
                      ) : (
                        <div className="grid aspect-video content-end bg-muted p-4 text-sm text-muted-foreground">
                          Outline
                        </div>
                      )}
                      <div className="space-y-1 p-3">
                        <p className="truncate text-sm font-medium">
                          {title || 'Untitled presentation'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {count
                            ? `${count} ${count === 1 ? 'slide' : 'slides'}`
                            : 'Draft outline'}
                          {edited
                            ? ` · ${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(edited)}`
                            : ''}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-2xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
                {filter.trim()
                  ? 'No presentations match your search.'
                  : 'No presentations yet.'}
              </p>
            )}
          </section>
          <AlertDialog
            open={starterToUse !== null}
            onOpenChange={(open) => {
              if (!open) setStarterToUse(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Replace your presentation brief?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  The selected starter will replace what you’ve typed.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my brief</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    if (starterToUse) applyStarter(starterToUse);
                  }}
                >
                  Use starter
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </main>
      )}
    </ProductSidebar>
  );
}
