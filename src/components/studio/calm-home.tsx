import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { cn } from 'cn';
import { Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { UnfoldMark } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSightlineProjects } from '@/hooks/use-sightline-projects';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { blankDeck } from '@/lib/decks.functions';
import { designPageId } from '@/lib/design-studio';
import type { StudioProduct } from '@/lib/products';
import { errorMessage } from '@/lib/public-error';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import { AccountButton } from './account-button';
import { DeckCover } from './deck-preview';
import { ProjectMenu } from './project-menu';
import { ProjectCover } from './sightline-projects';
import { StudioDrift } from './studio-drift';

const tabs = [
  { id: 'designs', label: 'Design', library: 'Your designs' },
  { id: 'presentations', label: 'Slides', library: 'Your slides' },
  { id: 'campaigns', label: 'Campaign', library: 'Your campaigns' },
] as const;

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
  return (
    <div className="sight-studio calm-ui calm-home min-h-svh">
      <main>
        <StudioDrift
          product={product}
          header={
            <header className="mx-auto flex w-full max-w-[96rem] items-center justify-between px-5 py-3 sm:px-10">
              <Link
                to="/studio"
                aria-label="Unfold studio"
                className="flex min-h-11 items-center"
              >
                <UnfoldMark className="size-6 text-primary" />
              </Link>
              <div className="sight-avatar-only">
                <AccountButton settingsTo="/settings" />
              </div>
            </header>
          }
        >
          <div className="mx-auto w-full max-w-[77rem] px-5 sm:px-8">
            <nav
              aria-label="Studio products"
              className="mx-auto mb-5 flex w-fit max-w-full items-center gap-1 sm:mb-8"
            >
              {tabs.map(({ id, label }) => (
                <Link
                  key={id}
                  to="/studio"
                  search={{ product: id }}
                  aria-current={id === product ? 'page' : undefined}
                  className={cn(
                    'grid min-h-11 place-items-center border-b-2 px-3 text-sm sm:px-4',
                    {
                      'border-ring text-foreground': id === product,
                      'border-transparent text-muted-foreground hover:text-foreground':
                        id !== product,
                    }
                  )}
                >
                  {label}
                </Link>
              ))}
            </nav>
            <div hidden={product !== 'designs'}>{design}</div>
            <div hidden={product !== 'presentations'}>{slides}</div>
            <div hidden={product !== 'campaigns'}>{campaign}</div>
          </div>
        </StudioDrift>
        <div className="mx-auto w-full max-w-[77rem] px-5 pb-14 sm:px-8">
          <HomeLibrary key={product} product={product} viewerId={viewerId} />
        </div>
      </main>
    </div>
  );
}

function HomeLibrary({
  viewerId,
  product,
}: {
  viewerId: string;
  product: StudioProduct['id'];
}) {
  const designs = useSightlineProjects(product === 'designs');
  const decks = useQuery({
    ...presentationProjectsQuery(viewerId),
    enabled: product === 'presentations',
  });
  const campaigns = useQuery({
    ...campaignsQuery(viewerId),
    enabled: product === 'campaigns',
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(9);
  const sentinel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const blank = useMutation({
    mutationFn: () => blankDeck({ data: { look: 'auto' } }),
    onSuccess: async ({ id }) => {
      void client.invalidateQueries({
        queryKey: presentationProjectsQuery(viewerId).queryKey,
      });
      await navigate({
        to: '/studio/presentations/$presentationId',
        params: { presentationId: id },
      });
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t start a presentation',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const current =
    product === 'designs'
      ? designs
      : product === 'presentations'
        ? decks
        : campaigns;
  const projects = (
    product === 'designs'
      ? (designs.data ?? []).flatMap(({ chat, title, cover, updatedAt }) => {
          const designId = designPageId(chat);
          if (!designId) return [];
          return [
            {
              id: chat,
              kind: 'designs' as const,
              title,
              date: updatedAt ?? '',
              link: {
                to: '/studio/design/$designId' as const,
                params: { designId },
              },
              artwork: cover ? (
                <ProjectCover
                  cover={cover}
                  mobile={cover.viewport === 'mobile'}
                  title={title}
                />
              ) : null,
            },
          ];
        })
      : product === 'presentations'
        ? (decks.data ?? []).flatMap(({ chat, title, cover, edited }) => {
            const presentationId = designPageId(chat);
            if (!presentationId) return [];
            return [
              {
                id: chat,
                kind: 'presentations' as const,
                title,
                date: edited?.toISOString() ?? '',
                link: {
                  to: '/studio/presentations/$presentationId' as const,
                  params: { presentationId },
                },
                artwork: cover ? <DeckCover html={cover} /> : null,
              },
            ];
          })
        : (campaigns.data ?? []).map((entry) => {
            const picture =
              'cover' in entry
                ? entry.cover.find((cover) => cover.image)
                : undefined;
            return {
              id: entry.chat,
              kind: entry.type,
              title: entry.title || 'Website campaign',
              date: entry.edited.toISOString(),
              link: {
                to: '/studio/campaigns/$campaignId' as const,
                params: { campaignId: entry.chat },
              },
              artwork: picture?.image ? (
                <img
                  src={picture.image}
                  width={560}
                  height={350}
                  loading="lazy"
                  alt={picture.idea.hook}
                  className="size-full object-cover"
                />
              ) : null,
            };
          })
  ).sort((a, b) => b.date.localeCompare(a.date));
  const filtered = projects.filter(({ title }) =>
    title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  );
  const more = filtered.length > limit;
  useEffect(() => {
    const node = sentinel.current;
    if (!more || !node || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setLimit((count) => count + 9);
      },
      { rootMargin: '100px' }
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, [more, limit]);
  const startBlank = product === 'presentations' && (
    <Button
      variant="ghost"
      size="xl"
      loading={blank.isPending}
      onClick={() => blank.mutate()}
    >
      <Plus data-icon="inline-start" /> Start blank
    </Button>
  );
  if (!projects.length && !current.isPending && !current.isError)
    return startBlank ? (
      <div className="mx-auto mt-4 flex max-w-[46rem] items-center justify-end">
        {startBlank}
      </div>
    ) : null;
  return (
    <section aria-labelledby="calm-work-label" className="mx-auto">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="calm-work-label" className="text-lg font-medium">
          {tabs.find(({ id }) => id === product)?.library}
        </h2>
        <div className="flex items-center gap-1">
          {startBlank}
          {projects.length > 0 && (
            <Button
              variant="ghost"
              size="icon-xl"
              aria-label="Search this tab"
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen(!searchOpen);
                if (searchOpen) {
                  setQuery('');
                  setLimit(9);
                } else requestAnimationFrame(() => search.current?.focus());
              }}
            >
              <Search />
            </Button>
          )}
        </div>
      </div>
      {searchOpen && (
        <Input
          ref={search}
          className="mb-4 min-h-11 max-w-sm"
          type="search"
          aria-label="Search this tab"
          placeholder="Search projects"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(9);
          }}
        />
      )}
      {current.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert">Your projects couldn’t be loaded.</p>
          <Button
            variant="ghost"
            loading={current.isFetching}
            onClick={() => void current.refetch()}
          >
            Try again
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, limit).map(({ id, title, link, artwork, kind }) => (
          <article key={id} className="min-w-0">
            <Link
              {...link}
              aria-label={`Open ${title}`}
              className="relative block aspect-[8/5] overflow-hidden rounded-xl bg-primary text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {artwork ?? (
                <div className="grid size-full place-items-center p-6 text-center font-heading text-3xl wrap-anywhere">
                  {title}
                </div>
              )}
            </Link>
            <div className="flex min-w-0 items-start justify-between gap-2">
              <Link
                {...link}
                className="min-w-0 truncate py-3 text-sm hover:underline"
              >
                {title}
              </Link>
              <ProjectMenu
                project={{ id, kind }}
                title={title}
                viewerId={viewerId}
              />
            </div>
          </article>
        ))}
        {current.isPending &&
          Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="aspect-[8/5]" />
          ))}
      </div>
      {query.trim() && !filtered.length && (
        <p className="text-sm text-muted-foreground">No matching projects.</p>
      )}
      {more && (
        <div ref={sentinel} className="mt-6 flex items-center justify-center">
          <Button variant="ghost" onClick={() => setLimit(limit + 9)}>
            Show more projects
          </Button>
        </div>
      )}
    </section>
  );
}
