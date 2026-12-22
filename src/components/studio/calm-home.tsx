import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { cn } from 'cn';
import { AppWindow, Layers2, Megaphone, Search } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { InspirationGallery } from '@/components/studio/inspiration-gallery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSightlineProjects } from '@/hooks/use-sightline-projects';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { designIdeas } from '@/lib/design-ideas';
import { designPageId } from '@/lib/design-studio';
import type { StudioProduct } from '@/lib/products';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import { useDesignDraft } from '@/stores/design-draft';
import { AccountButton } from './account-button';
import { CampaignSketch } from './campaign-sketch';
import { DeckCover } from './deck-preview';
import { PlanSketch } from './deck-plan-sketch';
import { ProjectCard, ProjectGrid } from './project-cards';
import { ProjectCover } from './sightline-projects';

const tabs = [
  { id: 'designs', label: 'Design' },
  { id: 'presentations', label: 'Slides' },
  { id: 'campaigns', label: 'Campaign' },
] as const;

function TitleCover({ children }: { children: ReactNode }) {
  return (
    <div className="grid size-full place-items-center bg-accent p-5 text-center text-lg font-medium wrap-anywhere text-accent-foreground">
      {children}
    </div>
  );
}

export function CalmHome({
  viewerId,
  product,
  design,
  slides,
  campaign,
}: {
  viewerId: string;
  product: StudioProduct['id'];
  design: ReactNode;
  slides: ReactNode;
  campaign: ReactNode;
}) {
  const designs = useSightlineProjects();
  const decks = useQuery(presentationProjectsQuery(viewerId));
  const campaigns = useQuery(campaignsQuery(viewerId));
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<StudioProduct['id'] | 'all'>('all');
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const queries = [designs, decks, campaigns];
  const projects = [
    ...(designs.data ?? []).flatMap(({ chat, title, cover, updatedAt }) => {
      const designId = designPageId(chat);
      if (!designId) return [];
      return [
        {
          id: chat,
          title,
          kind: 'designs' as const,
          date: updatedAt ?? '',
          link: {
            to: '/studio/design/$designId' as const,
            params: { designId },
          },
          icon: AppWindow,
          cover: cover ? (
            <ProjectCover
              cover={cover}
              mobile={cover.viewport === 'mobile'}
              title={title}
            />
          ) : (
            <TitleCover>{title}</TitleCover>
          ),
        },
      ];
    }),
    ...(decks.data ?? []).flatMap(
      ({ chat, title, edited, cover, draftComposition }) => {
        const presentationId = designPageId(chat);
        if (!presentationId) return [];
        return [
          {
            id: chat,
            title,
            kind: 'presentations' as const,
            date: edited?.toISOString() ?? '',
            link: {
              to: '/studio/presentations/$presentationId' as const,
              params: { presentationId },
            },
            icon: Layers2,
            cover: cover ? (
              <DeckCover html={cover} />
            ) : (
              <div className="grid size-full place-items-center">
                <PlanSketch
                  composition={draftComposition}
                  className="w-1/2 max-w-36 p-2"
                />
              </div>
            ),
          },
        ];
      }
    ),
    ...(campaigns.data ?? []).map((entry) => {
      const first = 'cover' in entry ? entry.cover[0] : null;
      return {
        id: entry.chat,
        title: entry.title || 'Website campaign',
        kind: 'campaigns' as const,
        date: entry.edited.toISOString(),
        link: {
          to: '/studio/campaigns/$campaignId' as const,
          params: { campaignId: entry.chat },
        },
        icon: Megaphone,
        cover:
          first && 'kit' in entry && entry.kit ? (
            first.image ? (
              <img
                src={first.image}
                width={560}
                height={320}
                loading="lazy"
                alt={first.idea.hook}
                className="size-full object-cover"
              />
            ) : (
              <CampaignSketch
                idea={first.idea}
                kit={entry.kit}
                index={first.position - 1}
              />
            )
          ) : (
            <TitleCover>{entry.title || 'Website campaign'}</TitleCover>
          ),
      };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const shown = all
    ? projects.filter(
        (item) =>
          (filter === 'all' || item.kind === filter) &&
          item.title
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase())
      )
    : projects.slice(0, 3);
  function openLibrary(focus: boolean) {
    setAll(true);
    if (focus) requestAnimationFrame(() => searchRef.current?.focus());
  }
  return (
    <div className="sight-studio calm-ui calm-home min-h-svh">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-8">
        <Link
          to="/studio"
          aria-label="Unfold studio"
          className="flex min-h-11 items-center"
          onClick={() => setAll(false)}
        >
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-xl"
            aria-label="Search all work"
            onClick={() => openLibrary(true)}
          >
            <Search />
          </Button>
          <div className="sight-avatar-only">
            <AccountButton settingsTo="/settings" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[74rem] px-4 pb-14 sm:px-8">
        <nav
          aria-label="Studio products"
          className="mx-auto mt-8 mb-5 flex w-fit max-w-full items-center gap-1 sm:mt-20 sm:mb-8"
        >
          {tabs.map(({ id, label }) => (
            <Link
              key={id}
              to="/studio"
              search={{ product: id }}
              aria-current={!all && id === product ? 'page' : undefined}
              onClick={() => setAll(false)}
              className={cn(
                'grid min-h-11 place-items-center border-b-2 border-transparent px-3 text-sm sm:px-4',
                {
                  'border-ring text-foreground': !all && id === product,
                  'text-muted-foreground hover:text-foreground':
                    all || id !== product,
                }
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div hidden={all || product !== 'designs'}>{design}</div>
        <div hidden={all || product !== 'presentations'}>{slides}</div>
        <div hidden={all || product !== 'campaigns'}>{campaign}</div>
        {!all &&
          !projects.length &&
          product === 'designs' &&
          queries.every((query) => query.isSuccess) && (
            <div
              aria-label="Try an idea"
              className="mt-3 flex flex-wrap items-center justify-center gap-1"
            >
              {designIdeas.slice(0, 3).map((idea) => (
                <Button
                  key={idea.id}
                  size="xl"
                  variant="ghost"
                  onClick={() => {
                    const draft = useDesignDraft.getState();
                    if (
                      draft.prompt.trim() &&
                      !window.confirm('Replace your current design prompt?')
                    )
                      return;
                    draft.setPrompt(idea.prompt);
                    draft.setFormat(idea.format);
                  }}
                >
                  {idea.genre}
                </Button>
              ))}
            </div>
          )}
        <section
          hidden={!all && !projects.length && !queries.some((q) => q.isError)}
          aria-labelledby="calm-work-label"
          className="mx-auto mt-12 w-full max-w-[64rem] sm:mt-16"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {all ? (
              <h1 id="calm-work-label" className="calm-heading">
                All your work
              </h1>
            ) : (
              <h2 id="calm-work-label" className="text-base font-medium">
                Recent work
              </h2>
            )}
            <Button
              variant="ghost"
              size="xl"
              onClick={() => (all ? setAll(false) : openLibrary(false))}
            >
              {all ? 'Back to studio' : 'All your work'}
            </Button>
          </div>
          {all && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Input
                type="search"
                aria-label="Search projects"
                placeholder="Search projects"
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-h-11 min-w-40 flex-1"
              />
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Filter by project type"
              >
                <Button
                  size="xl"
                  variant={filter === 'all' ? 'secondary' : 'ghost'}
                  aria-pressed={filter === 'all'}
                  onClick={() => setFilter('all')}
                >
                  All
                </Button>
                {tabs.map(({ id, label }) => (
                  <Button
                    key={id}
                    size="xl"
                    variant={filter === id ? 'secondary' : 'ghost'}
                    aria-pressed={filter === id}
                    onClick={() => setFilter(id)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {queries.some((q) => q.isError) && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="text-sm">
                Some projects couldn’t be loaded.
              </p>
              <Button
                size="xl"
                variant="ghost"
                loading={queries.some((q) => q.isFetching)}
                onClick={() => {
                  for (const result of queries)
                    if (result.isError) void result.refetch();
                }}
              >
                Try again
              </Button>
            </div>
          )}
          {shown.length ? (
            <ProjectGrid>
              {shown.map((entry) => (
                <ProjectCard
                  key={entry.id}
                  {...entry}
                  date={all ? entry.date : undefined}
                  kind={tabs.find(({ id }) => id === entry.kind)?.label}
                />
              ))}
            </ProjectGrid>
          ) : queries.some((q) => q.isPending) ? (
            <ProjectGrid>
              <Skeleton className="aspect-video" />
              <Skeleton className="aspect-video" />
              <Skeleton className="aspect-video" />
            </ProjectGrid>
          ) : (
            all && (
              <p className="text-sm text-muted-foreground">
                {projects.length
                  ? 'No matching projects.'
                  : 'No saved projects yet.'}
              </p>
            )
          )}
          {all && (
            <div className="mt-12">
              <InspirationGallery
                onUse={(idea) => {
                  const draft = useDesignDraft.getState();
                  if (
                    draft.prompt.trim() &&
                    draft.prompt !== idea.prompt &&
                    !window.confirm('Replace your current design prompt?')
                  )
                    return;
                  draft.setPrompt(idea.prompt);
                  draft.setFormat(idea.format);
                  setAll(false);
                  void navigate({
                    to: '/studio',
                    search: { product: 'designs' },
                  });
                }}
              />
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
