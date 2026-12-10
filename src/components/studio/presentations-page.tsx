import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useRef, useState } from 'react';

import { ModeToggle } from '@/components/mode-toggle';
import { Reveal } from '@/components/reveal';
import { ProductSidebar } from '@/components/studio/product-sidebar';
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
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { designPageId } from '@/lib/design-studio';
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
  const [filter, setFilter] = useState('');
  const [prompt, setPrompt] = useState('');
  const [slides, setSlides] = useState<(typeof slideChoices)[number]>('Auto');
  const [starterToUse, setStarterToUse] = useState<
    (typeof starters)[number] | null
  >(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const matches = (projects.data ?? []).filter(({ title }) =>
    title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  function applyStarter(starter: (typeof starters)[number]) {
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
        <main className="min-w-0">
          <header className="flex items-center gap-3 border-b bg-card px-4 py-2">
            <Link
              to={presentations.to}
              aria-label="Back to presentations"
              className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
            >
              <ArrowLeft />
            </Link>
            <h1 className="min-w-0 truncate text-sm font-medium">
              {project.title || 'Untitled presentation'}
            </h1>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">
              Presentation project
            </span>
          </header>
          <div className="mx-auto max-w-3xl px-5 py-10">
            <h2 className="mb-2 text-lg font-medium">Project overview</h2>
            <p className="text-sm text-muted-foreground">
              This project belongs to your private presentation library.
            </p>
          </div>
        </main>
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
              <div className="sight-composer">
                <Textarea
                  ref={input}
                  aria-label="Presentation brief"
                  placeholder="Describe your talk, audience, and what you want them to take away…"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  maxLength={2200}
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
                      onClick={() => setSlides(count)}
                    >
                      {count}
                    </Button>
                  ))}
                </div>
              </div>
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
            <h2
              id="your-presentations"
              className="mb-4 font-heading text-xl font-medium tracking-tight"
            >
              Your presentations
            </h2>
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
                {matches.map(({ chat, title }) => {
                  const designId = designPageId(chat);
                  if (!designId) return null;
                  return (
                    <Link
                      key={chat}
                      to="/studio/design/$designId"
                      params={{ designId }}
                      className="flex aspect-video items-end rounded-xl border bg-card p-5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="line-clamp-3 text-lg font-medium wrap-anywhere">
                        {title || 'Untitled presentation'}
                      </span>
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
