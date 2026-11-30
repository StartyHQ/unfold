import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { ClientOnly, Link } from '@tanstack/react-router';
import { Minus, Monitor, MousePointer2, Plus, Smartphone } from 'lucide-react';
import { cn } from 'cn';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { EditableDesignFrame } from '@/components/editable-design-frame';
import { DesignWait } from '@/components/design-wait';
import { DesignExportMenu } from '@/components/design-export-menu';
import { DesignImageBoard } from '@/components/design-image-board';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { ChatMessage } from '@/hooks/use-agent-chat';
import { boardImages } from '@/lib/design-board';
import {
  designImageUrls,
  loadDesignImage,
  type EmbeddedDesignImage,
} from '@/lib/design-image';
import {
  completeDesignReply,
  designImagePlacements,
  htmlDesignOf,
  isDesignImageReply,
  type DesignElementTarget,
} from '@/lib/design-studio';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
  type DesignImageEdit,
} from '@/lib/static-design-document';

type Viewport = 'desktop' | 'mobile';
const zoomStops = [25, 33, 50, 67, 75, 100, 125, 150, 200];

export function HtmlDesignCanvas({
  messages,
  writing,
  pending,
  loading,
  failed,
  chatId,
  workbench,
  target,
  onTarget,
  onCanvasState,
  openId,
}: {
  messages: ChatMessage[];
  writing: boolean;
  pending: boolean;
  loading: boolean;
  failed: boolean;
  chatId: string;
  workbench: boolean;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
  onCanvasState: (chatId: string, hasDesign: boolean, loading: boolean) => void;
  openId: string | null;
}) {
  const [boardOpen, setBoardOpen] = useState(false);
  const [selection, setSelection] = useState<{
    value: string;
    latest: string;
  }>();
  const versions = useMemo(() => {
    let viewport: Viewport = 'desktop';
    const images = new Set<string>();
    const collected: {
      html: string;
      viewport: Viewport;
      id: string;
      images: Set<string>;
      edits: DesignImageEdit[];
    }[] = [];
    for (const [index, message] of messages.entries()) {
      if (message.role === 'user') {
        if (message.content.startsWith('Target viewport: mobile.'))
          viewport = 'mobile';
        if (message.content.startsWith('Target viewport: desktop.'))
          viewport = 'desktop';
      }
      if (
        !completeDesignReply(message) ||
        (index === messages.length - 1 && (writing || failed))
      )
        continue;
      const newImages = new Set(designImageUrls(message.files));
      for (const url of newImages) images.add(url);
      const previous = collected.at(-1);
      if (isDesignImageReply(message.content) && previous) {
        collected.push({
          ...previous,
          id: String(index),
          images: new Set(images),
          edits: [
            ...previous.edits,
            { placements: designImagePlacements(message.content), newImages },
          ],
        });
        continue;
      }
      const html = htmlDesignOf(message.content);
      if (html)
        collected.push({
          html,
          viewport,
          id: String(index),
          images: new Set(images),
          edits: [],
        });
    }
    return collected;
  }, [messages, writing, failed]);
  const latest = versions.at(-1);
  const hasDesign = Boolean(latest);
  useEffect(() => {
    onCanvasState(chatId, hasDesign, loading);
  }, [chatId, hasDesign, loading, onCanvasState]);
  const chosen =
    (selection?.latest === latest?.id
      ? versions.find((item) => item.id === selection?.value)
      : null) ?? latest;
  const items = versions.map(({ id }, i) => ({
    value: id,
    label: `Version ${i + 1}`,
  }));
  const assets = useMemo(
    () =>
      workbench
        ? boardImages(writing ? messages.slice(0, -1) : messages)
        : new Map<string, string>(),
    [workbench, messages, writing]
  );
  const showBoard = workbench && boardOpen;

  return (
    <section
      aria-labelledby="html-canvas-title"
      className={cn('min-w-0', workbench && 'flex h-full min-h-0 flex-col')}
    >
      <div className="mb-2 flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2">
        <h2 id="html-canvas-title" className="font-heading text-lg font-medium">
          Design canvas
        </h2>
        {chosen && openId ? (
          <Link
            to="/studio/design/$designId"
            params={{ designId: openId }}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Open design
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {chosen && latest && items.length > 1 && !showBoard ? (
            <Select
              items={items}
              value={chosen.id}
              onValueChange={(value) => {
                if (!value) return;
                onTarget(null);
                setSelection({ value, latest: latest.id });
              }}
            >
              <SelectTrigger aria-label="Design version" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[...items].reverse().map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {workbench && chosen ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setBoardOpen(!showBoard)}
            >
              {showBoard ? 'Back to design' : 'Image board'}
            </Button>
          ) : null}
        </div>
      </div>
      {pending && !chosen ? (
        <div className="grid min-h-64 place-items-center px-3 py-5 text-center">
          <DesignWait
            title="Working on your design"
            description="You can return to this conversation later."
          />
        </div>
      ) : null}
      {pending && chosen ? (
        <details className="mb-2 shrink-0 rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground">
          <summary className="cursor-pointer">Revising your design…</summary>
          <div className="max-h-64 overflow-y-auto py-3 text-center">
            <DesignWait
              title="Working on your revision"
              description="The current design stays open while you wait."
            />
          </div>
        </details>
      ) : null}
      {chosen ? (
        <ClientOnly
          fallback={<Skeleton className="h-80 w-full rounded-2xl bg-card/70" />}
        >
          <div
            className={cn(
              'min-w-0',
              workbench && 'relative flex min-h-0 flex-1 flex-col'
            )}
          >
            <div
              inert={showBoard}
              className={cn(
                workbench && 'flex min-h-0 flex-1 flex-col',
                showBoard && 'invisible absolute inset-0'
              )}
            >
              <HtmlPreview
                key={`${chosen.id}:${chosen.viewport}`}
                source={chosen.html}
                initialViewport={chosen.viewport}
                images={chosen.images}
                edits={chosen.edits}
                workbench={workbench}
                canEdit={chosen.id === latest?.id && !writing && !pending}
                target={target}
                onTarget={onTarget}
              />
            </div>
            {showBoard ? (
              <DesignImageBoard chatId={chatId} assets={assets} />
            ) : null}
          </div>
        </ClientOnly>
      ) : !pending && loading ? (
        <Skeleton className="h-64 w-full rounded-2xl bg-card/70" />
      ) : !pending ? (
        <div className="grid min-h-40 place-items-center px-3 py-5 text-center">
          <div>
            <p className="font-heading text-xl font-medium">
              {workbench && failed
                ? 'Couldn’t open this design'
                : 'No HTML design yet'}
            </p>
            <p className="mx-auto mt-1 max-w-64 text-sm text-muted-foreground">
              {workbench
                ? 'Open another conversation from History, or return to the studio.'
                : 'Describe a screen in the prompt or start with an idea below.'}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function combineImages(results: UseQueryResult<EmbeddedDesignImage>[]) {
  return {
    data: results.map(({ data }) => data ?? null),
    loading: results.some(
      ({ data, isPending, isFetching }) => !data && (isPending || isFetching)
    ),
    failed: results.filter(({ isError }) => isError).length,
    retry: results
      .filter(({ isError }) => isError)
      .map(({ refetch }) => refetch),
  };
}

function HtmlPreview({
  source,
  initialViewport,
  images,
  edits,
  workbench,
  canEdit,
  target,
  onTarget,
}: {
  source: string;
  initialViewport: Viewport;
  images: ReadonlySet<string>;
  edits: readonly DesignImageEdit[];
  workbench: boolean;
  canEdit: boolean;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
}) {
  const [viewport, setViewport] = useState(initialViewport);
  const [zoom, setZoom] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const prepared = useMemo(() => {
    const { input, missed } = prepareDesignImages(source, edits, images);
    const references = designImageReferences(input);
    const urls = references.filter((url) => images.has(url));
    return { input, urls, missed: missed + references.length - urls.length };
  }, [source, edits, images]);
  const picture = useQueries({
    queries: prepared.urls.map((url) => ({
      queryKey: ['sightline-design-image', url],
      queryFn: ({ signal }) => loadDesignImage(url, signal),
      staleTime: Infinity,
      gcTime: 60_000,
      retry: false,
      refetchOnWindowFocus: false,
    })),
    combine: combineImages,
  });
  const missingImage = prepared.missed > 0 || picture.failed > 0;
  const html = useMemo(() => {
    const loaded = new Map<string, EmbeddedDesignImage>();
    prepared.urls.forEach((url, index) => {
      const image = picture.data[index];
      if (image) loaded.set(url, image);
    });
    const input =
      loaded.size === prepared.urls.length || !edits.length
        ? prepared.input
        : prepareDesignImages(source, edits, images, loaded).input;
    return staticDesignDocument(input, loaded);
  }, [prepared, picture.data, source, edits, images]);
  const width = viewport === 'desktop' ? 1024 : 375;
  const fitScale = Math.min(1, (size.width || width) / width);
  const scale = workbench && zoom !== null ? zoom / 100 : fitScale;
  const percent = Math.round(scale * 100);
  const zoomOut = zoomStops.findLast((stop) => stop < percent);
  const zoomIn = zoomStops.find((stop) => stop > percent);
  const height = workbench
    ? Math.max(360, size.height)
    : Math.max(300, Math.min(520, size.width * 0.8));
  // Keep the design's responsive viewport and export dimensions independent of zoom.
  const viewportHeight = height / fitScale;
  const waiting = picture.loading || !size.width;
  const editActive = workbench && canEdit && !picture.loading && editing;
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry)
        setSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function showViewport(next: Viewport) {
    if (next !== viewport) setZoom(null);
    setViewport(next);
    setEditing(false);
    onTarget(null);
  }

  return (
    <div
      className={cn(
        'rounded-xl border p-2 sm:p-3',
        workbench
          ? 'flex min-h-0 flex-1 flex-col border-foreground/10'
          : 'border-sky-line bg-card shadow-sight-surface'
      )}
    >
      <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Preview width"
          >
            <Button
              variant={viewport === 'desktop' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Wide preview"
              aria-pressed={viewport === 'desktop'}
              onClick={() => showViewport('desktop')}
            >
              <Monitor aria-hidden="true" />
            </Button>
            <Button
              variant={viewport === 'mobile' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Phone preview"
              aria-pressed={viewport === 'mobile'}
              onClick={() => showViewport('mobile')}
            >
              <Smartphone aria-hidden="true" />
            </Button>
          </div>
          {workbench ? (
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Design zoom"
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Zoom out"
                disabled={waiting || zoomOut === undefined}
                focusableWhenDisabled={!waiting}
                onClick={() => setZoom(zoomOut ?? null)}
              >
                <Minus aria-hidden="true" />
              </Button>
              <output
                aria-label="Zoom level"
                className="min-w-9 text-center text-xs font-medium tabular-nums"
              >
                {percent}%
              </output>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Zoom in"
                disabled={waiting || zoomIn === undefined}
                focusableWhenDisabled={!waiting}
                onClick={() => setZoom(zoomIn ?? null)}
              >
                <Plus aria-hidden="true" />
              </Button>
              <Button
                variant={zoom === null ? 'secondary' : 'ghost'}
                size="sm"
                aria-label="Fit design to canvas"
                aria-pressed={zoom === null}
                disabled={waiting}
                onClick={() => setZoom(null)}
              >
                Fit
              </Button>
            </div>
          ) : null}
        </div>
        <div className={cn('flex items-center gap-2', workbench && 'ml-auto')}>
          {workbench && frameReady && canEdit && !picture.loading ? (
            <Button
              size="sm"
              variant={editActive ? 'secondary' : 'outline'}
              aria-pressed={editActive}
              onClick={() => {
                if (editActive) onTarget(null);
                setEditing(!editActive);
              }}
            >
              <MousePointer2 data-icon="inline-start" />
              {editActive ? 'Done' : 'Edit'}
            </Button>
          ) : null}
          <DesignExportMenu
            design={{ html, width, viewportHeight: Math.ceil(viewportHeight) }}
            loading={picture.loading}
          />
        </div>
      </div>
      {picture.loading ? (
        <p role="status" className="mb-2 px-1 text-sm text-muted-foreground">
          {prepared.urls.length === 1
            ? 'Embedding the generated image…'
            : 'Embedding the generated images…'}
        </p>
      ) : missingImage ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <p role="status" className="text-sm text-muted-foreground">
            {prepared.missed > 0
              ? 'Some image slots are still empty. Ask to fill them again in the prompt.'
              : 'Some images couldn’t be loaded. Exports include the images that loaded.'}
          </p>
          {picture.failed > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => picture.retry.forEach((refetch) => void refetch())}
            >
              Retry images
            </Button>
          ) : null}
        </div>
      ) : null}
      <EditableDesignFrame
        html={html}
        width={width}
        viewportHeight={viewportHeight}
        scale={scale}
        workbench={workbench}
        scrollable={workbench && scale > fitScale}
        waiting={waiting}
        editing={editActive}
        target={target}
        onTarget={onTarget}
        onReady={setFrameReady}
        measure={measure}
      />
    </div>
  );
}
