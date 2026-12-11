import { ClientOnly, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { AppWindow, Plus, Layers2, Search, Smartphone } from 'lucide-react';
import { useCallback, useMemo, useState, type RefObject } from 'react';

import { PendingIcon } from '@/components/page-pending';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { useSightlineProjects } from '@/hooks/use-sightline-projects';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import { designPageId } from '@/lib/design-studio';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
} from '@/lib/static-design-document';
import type { StudioProduct } from '@/lib/products';

type Projects = ReturnType<typeof useSightlineProjects>;
type ProjectEntry = { chat: string; title: string; count?: number };

export function ProjectSearch({
  input,
  filter,
  onFilter,
}: {
  input: RefObject<HTMLInputElement | null>;
  filter: string;
  onFilter: (value: string) => void;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        aria-label="Search projects"
        placeholder="Search projects"
        type="search"
        value={filter}
        onChange={(event) => onFilter(event.target.value)}
        className="bg-background pl-8"
      />
    </div>
  );
}

export function ProjectLinks({
  projects,
  filter,
  onOpen,
  product,
  activeChat,
}: {
  projects: { data?: ProjectEntry[]; isPending: boolean; isError: boolean };
  filter: string;
  onOpen: (chat: string) => void;
  product: StudioProduct;
  activeChat?: string;
}) {
  const matches = (projects.data ?? []).filter((item) =>
    item.title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  const decks = product.kind === 'deck';
  return (
    <nav
      aria-label={`Recent ${product.name.toLowerCase()}`}
      className="sight-side-list flex min-h-0 flex-col gap-1 overflow-auto"
    >
      <p className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">
        Recent {product.name.toLowerCase()}
      </p>
      {projects.isPending ? (
        <Skeleton className={cn('mx-2', decks ? 'h-11' : 'h-7')} />
      ) : null}
      {projects.isError ? (
        <p className="px-2 text-xs text-muted-foreground">
          Couldn’t load projects.
        </p>
      ) : null}
      {!projects.isPending && !projects.isError && !matches.length ? (
        <p className="px-2 text-xs text-muted-foreground">
          {filter.trim() ? 'No matching projects' : 'No recent projects'}
        </p>
      ) : null}
      {matches.slice(0, 20).map((entry) => {
        const id = designPageId(entry.chat);
        if (!id) return null;
        if (decks) {
          const title = entry.title || 'Untitled presentation';
          const active = activeChat === entry.chat;
          return (
            <Link
              key={entry.chat}
              to="/studio/presentations/$presentationId"
              params={{ presentationId: id }}
              onClick={() => onOpen(entry.chat)}
              title={title}
              aria-current={active ? 'location' : undefined}
              className={cn(
                'flex min-h-11 min-w-0 shrink-0 items-center gap-2.5 rounded-md px-2 py-1 hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                { 'bg-unfold-highlight-soft': active }
              )}
            >
              <PendingIcon to={`/studio/presentations/${id}`}>
                <span className="grid h-5 w-8 shrink-0 place-items-center rounded-sm border bg-background text-muted-foreground">
                  <Layers2 className="size-3.5" aria-hidden="true" />
                </span>
              </PendingIcon>
              <span className="min-w-0">
                <span className="block truncate text-[13px] leading-tight font-medium">
                  {title}
                </span>
                <span className="block text-[11px] leading-tight text-muted-foreground">
                  {entry.count
                    ? `${entry.count} ${entry.count === 1 ? 'slide' : 'slides'}`
                    : 'Draft outline'}
                </span>
              </span>
            </Link>
          );
        }
        return (
          <Link
            key={entry.chat}
            to="/studio/design/$designId"
            params={{ designId: id }}
            onClick={() => onOpen(entry.chat)}
            title={entry.title}
            aria-current={activeChat === entry.chat ? 'location' : undefined}
            className="flex h-8 shrink-0 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <PendingIcon to="/studio/design/$designId">
              <AppWindow className="size-4 shrink-0" />
            </PendingIcon>
            <span className="truncate">
              {entry.title || 'Design conversation'}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function RecentProjects({
  projects,
  filter,
  onNew,
}: {
  projects: Projects;
  filter: string;
  onNew: () => void;
}) {
  const matches = (projects.data ?? []).filter(
    (item) =>
      item.cover &&
      item.title.toLowerCase().includes(filter.trim().toLowerCase())
  );
  return (
    <section
      aria-labelledby="recent-designs"
      className="sight-projects mx-auto w-full max-w-[72rem]"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2
          id="recent-designs"
          className="font-heading text-xl font-medium tracking-tight"
        >
          Your designs
        </h2>
        {matches.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            {matches.length} {matches.length === 1 ? 'project' : 'projects'}
          </span>
        ) : null}
      </div>
      {projects.isPending ? (
        <div
          className="grid grid-cols-2 items-stretch gap-3 xl:grid-cols-3"
          aria-label="Loading recent projects"
          role="status"
        >
          <Skeleton className="aspect-video" />
          <Skeleton className="aspect-video" />
        </div>
      ) : projects.isError ? (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            Couldn’t load recent projects.
          </p>
          <Button
            variant="outline"
            size="sm"
            loading={projects.isFetching}
            onClick={() => void projects.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : !matches.length ? (
        <div className="sight-project-empty flex flex-col items-center gap-2 rounded-2xl border bg-card px-5 py-8 text-center">
          <AppWindow
            className="size-5 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="font-medium">
            {filter.trim()
              ? 'No projects match your search'
              : 'No finished designs yet'}
          </p>
          {!filter.trim() ? (
            <Button variant="outline" size="sm" onClick={onNew}>
              <Plus data-icon="inline-start" /> Write your first prompt
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
          {matches.map(({ chat, cover, title, updatedAt }) => {
            const id = designPageId(chat);
            if (!cover || !id) return null;
            const mobile = cover.viewport === 'mobile';
            const Icon = mobile ? Smartphone : AppWindow;
            return (
              <Link
                key={chat}
                to="/studio/design/$designId"
                params={{ designId: id }}
                className="sight-project-card overflow-hidden rounded-xl border bg-card focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div className="sight-project-cover relative aspect-video overflow-hidden border-b bg-muted">
                  <ClientOnly>
                    <ProjectCover cover={cover} mobile={mobile} title={title} />
                  </ClientOnly>
                </div>
                <div className="flex min-w-0 items-center gap-2 px-3 py-3">
                  <Icon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span
                    className="min-w-0 flex-1 truncate text-sm font-medium"
                    title={title}
                  >
                    {title}
                  </span>
                  {updatedAt ? (
                    <time
                      dateTime={updatedAt}
                      className="shrink-0 text-xs text-muted-foreground"
                    >
                      {updatedAt.slice(0, 10)}
                    </time>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

type Cover = NonNullable<NonNullable<Projects['data']>[number]['cover']>;

function ProjectCover({
  cover,
  mobile,
  title,
}: {
  cover: Cover;
  mobile: boolean;
  title: string;
}) {
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const prepared = useMemo(() => {
    const images = new Set(cover.images);
    const edits = cover.edits.map((edit) => ({
      placements: edit.placements,
      newImages: new Set(edit.images),
    }));
    const { input } = prepareDesignImages(cover.html, edits, images);
    return {
      input,
      images,
      edits,
      urls: designImageReferences(input).filter((url) => images.has(url)),
    };
  }, [cover]);
  const pictures = useQueries({
    queries: prepared.urls.map((url) => ({
      queryKey: ['sightline-design-image', url],
      queryFn: ({ signal }) => loadDesignImage(url, signal),
      staleTime: Infinity,
      retry: false,
      enabled: visible,
    })),
    combine: (results) => results.map((result) => result.data),
  });
  const source = useMemo(() => {
    const loaded = new Map<string, EmbeddedDesignImage>();
    prepared.urls.forEach((url, index) => {
      const photo = pictures[index];
      if (photo) loaded.set(url, photo);
    });
    const input =
      prepared.edits.length && loaded.size !== prepared.urls.length
        ? prepareDesignImages(
            cover.html,
            prepared.edits,
            prepared.images,
            loaded
          ).input
        : prepared.input;
    return staticDesignDocument(input, loaded);
  }, [cover.html, prepared, pictures]);
  const frameWidth = mobile ? 390 : 1440;
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    const intersection = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          intersection.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    intersection.observe(node);
    return () => {
      observer.disconnect();
      intersection.disconnect();
    };
  }, []);
  return (
    <div
      className="absolute inset-0 grid place-items-start justify-items-center overflow-hidden"
      ref={measure}
    >
      {width > 0 && visible ? (
        <div
          aria-hidden="true"
          className={cn(
            'relative overflow-hidden',
            mobile ? 'h-full' : 'size-full'
          )}
          style={{ width: mobile ? width * 0.36 : width }}
        >
          <iframe
            title={`${title} thumbnail`}
            tabIndex={-1}
            loading="lazy"
            sandbox=""
            srcDoc={source}
            width={frameWidth}
            height={mobile ? 844 : 900}
            className="sight-cover-frame pointer-events-none absolute top-0 left-0 max-w-none origin-top-left border-0"
            style={{ scale: (width * (mobile ? 0.36 : 1)) / frameWidth }}
          />
        </div>
      ) : null}
    </div>
  );
}
import { useQueries } from '@tanstack/react-query';
