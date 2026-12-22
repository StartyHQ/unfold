import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ArrowUp, Layers2, Paperclip, Plus } from 'lucide-react';
import { useRef, useState } from 'react';

import { ModeToggle } from '@/components/mode-toggle';
import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
import { DeckLookPicker, DeckSelect } from '@/components/studio/deck-controls';
import { DeckCover } from '@/components/studio/deck-preview';
import { PlanSketch } from '@/components/studio/deck-plan-sketch';
import { ProjectCard, ProjectGrid } from '@/components/studio/project-cards';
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
import {
  presentationProjectsQuery,
  type listPresentationProjects,
} from '@/lib/studio-products.functions';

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
  embedded = false,
}: {
  viewerId: string;
  embedded?: boolean;
}) {
  const projects = useQuery(presentationProjectsQuery(viewerId));
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(true);
  if (embedded)
    return (
      <PresentationLauncher
        viewerId={viewerId}
        projects={projects}
        filter=""
        embedded
      />
    );
  return (
    <ProductSidebar
      product={presentations}
      projects={projects}
      filter={filter}
      setFilter={setFilter}
      expanded={expanded}
      setExpanded={setExpanded}
    >
      <PresentationLauncher
        viewerId={viewerId}
        projects={projects}
        filter={filter}
      />
    </ProductSidebar>
  );
}

function PresentationLauncher({
  viewerId,
  projects,
  filter,
  embedded = false,
}: {
  viewerId: string;
  projects: UseQueryResult<
    Awaited<ReturnType<typeof listPresentationProjects>>
  >;
  filter: string;
  embedded?: boolean;
}) {
  const sources = useQuery(deckSourcesQuery(viewerId));
  const client = useQueryClient();
  const navigate = useNavigate();
  const upload = useFileUpload();
  const [prompt, setPrompt] = useState('');
  const [slides, setSlides] = useState<(typeof slideChoices)[number]>('Auto');
  const [source, setSource] =
    useState<(typeof deckStart.shape.source.options)[number]>('Prompt');
  const [sourceDesign, setSourceDesign] = useState('');
  const [look, setLook] = useState('auto');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const [options, setOptions] = useState(false);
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
      to: '/studio/presentations/$presentationId',
      params: { presentationId: id },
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
        source:
          source === 'Prompt' && prompt.length > 2200 ? 'Pasted text' : source,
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
    <div
      className={
        embedded ? 'calm-launcher min-w-0' : 'sight-dash-main relative min-w-0'
      }
    >
      {!embedded && (
        <div className="absolute top-3 right-4 hidden md:block">
          <ModeToggle />
        </div>
      )}
      <Reveal>
        <div className="sight-home-intro mx-auto w-full max-w-[46rem] text-center">
          <h1 className="calm-heading">What’s the story?</h1>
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
            <div hidden={embedded && !options && source === 'Prompt'}>
              <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
                <span className="text-xs text-muted-foreground">From</span>
                <DeckSelect
                  label="Presentation source"
                  value={source}
                  choices={
                    embedded
                      ? [
                          { value: 'Prompt', label: 'Write a prompt' },
                          { value: 'Pasted text', label: 'Paste text' },
                          { value: 'File', label: 'Upload a file' },
                          { value: 'A design', label: 'Use one of my designs' },
                        ]
                      : namedChoices(deckStart.shape.source.options)
                  }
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
            </div>
            <Textarea
              ref={input}
              aria-label="Presentation brief"
              placeholder={
                source === 'Pasted text'
                  ? 'Paste your notes, article or script…'
                  : source === 'A design' || source === 'File'
                    ? 'Optional: tell us which parts to focus on…'
                    : 'Pitch our night tour to venues'
              }
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              maxLength={
                source === 'Prompt' || source === 'Pasted text' ? 20_000 : 2200
              }
              disabled={waiting}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              className="field-sizing-content max-h-[10rem] min-h-14 resize-none rounded-none border-0 bg-transparent px-4 py-3 shadow-none focus-visible:ring-0"
            />
            <div hidden={embedded}>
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
                    size="xl"
                    variant={count === slides ? 'secondary' : 'ghost'}
                    aria-pressed={count === slides}
                    disabled={waiting}
                    onClick={() => setSlides(count)}
                  >
                    {count}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
                <DeckLookPicker
                  viewerId={viewerId}
                  value={look}
                  onChange={setLook}
                  disabled={waiting}
                />
                <Button
                  variant="ghost"
                  size="xl"
                  loading={createBlank.isPending}
                  disabled={waiting}
                  onClick={() => {
                    setProblem('');
                    createBlank.mutate();
                  }}
                >
                  Start blank
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1 px-3 pb-3">
              <Button
                size="icon-xl"
                variant="ghost"
                aria-label="Add presentation source"
                aria-expanded={options}
                onClick={() => setOptions(!options)}
              >
                <Paperclip />
              </Button>
              {embedded && (
                <>
                  <DeckSelect
                    label="Presentation length"
                    value={slides}
                    choices={slideChoices.map((value) => ({
                      value,
                      label:
                        value === 'Auto' ? 'Any length' : `${value} slides`,
                    }))}
                    disabled={waiting}
                    onChange={(value) =>
                      setSlides(
                        slideChoices.find((choice) => choice === value) ??
                          'Auto'
                      )
                    }
                  />
                  <DeckLookPicker
                    viewerId={viewerId}
                    value={look}
                    autoLabel="Any look"
                    onChange={setLook}
                    disabled={waiting}
                  />
                </>
              )}
              <Button
                type="submit"
                size="icon-xl"
                aria-label="Write outline"
                loading={create.isPending}
                disabled={waiting || !canStart}
                className="ml-auto"
              >
                <ArrowUp />
              </Button>
            </div>
          </form>
          {!embedded &&
            !options &&
            (slides !== 'Auto' || source !== 'Prompt' || look !== 'auto') && (
              <p className="mt-2 text-sm text-muted-foreground">
                {[
                  slides === 'Auto' ? '' : `${slides} slides`,
                  source === 'Prompt' ? '' : source,
                  look === 'auto' ? '' : 'Custom look',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
          {(problem || (source === 'A design' && sources.isError)) && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {problem || 'Your designs couldn’t be loaded.'}
            </p>
          )}
          {!embedded && (
            <div
              className="mt-4 flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Start from a type"
            >
              {starters.map((starter) => (
                <Button
                  key={starter.label}
                  size="xl"
                  variant="ghost"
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
          )}
        </div>
      </Reveal>
      {!embedded && (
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
            <div className="flex flex-wrap items-center gap-3">
              {!projects.isPending && !projects.isError && (
                <span className="text-xs text-muted-foreground">
                  {matches.length}{' '}
                  {matches.length === 1 ? 'presentation' : 'presentations'}
                </span>
              )}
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
          </div>
          {projects.isPending ? (
            <div role="status" aria-label="Loading presentations">
              <ProjectGrid>
                <Skeleton className="aspect-video" />
                <Skeleton className="aspect-video" />
                <Skeleton className="hidden aspect-video xl:block" />
              </ProjectGrid>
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
            <ProjectGrid>
              {matches.map(
                ({ chat, title, cover, edited, draftComposition }) => {
                  const presentationId = designPageId(chat);
                  if (!presentationId) return null;
                  return (
                    <ProjectCard
                      key={chat}
                      link={{
                        to: '/studio/presentations/$presentationId',
                        params: { presentationId },
                      }}
                      icon={Layers2}
                      title={title || 'Untitled presentation'}
                      date={edited?.toISOString()}
                      cover={
                        cover ? (
                          <DeckCover html={cover} />
                        ) : (
                          <div className="absolute inset-0 grid grid-rows-[minmax(0,1fr)_auto] items-center justify-items-center gap-1 p-2">
                            <PlanSketch
                              composition={draftComposition}
                              className="w-1/2 max-w-40 p-2 [&>div]:gap-1"
                            />
                            <span className="justify-self-start px-1 text-xs text-muted-foreground">
                              Draft outline
                            </span>
                          </div>
                        )
                      }
                    />
                  );
                }
              )}
            </ProjectGrid>
          ) : (
            <p className="rounded-2xl border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
              {filter.trim()
                ? 'No presentations match your search.'
                : 'No presentations yet.'}
            </p>
          )}
        </section>
      )}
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
    </div>
  );
}
