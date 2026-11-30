import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { cn } from 'cn';
import { Download, Plus, X } from 'lucide-react';
import { useRef, useState, type RefObject } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  boardLimit,
  boardPosition,
  saveBoardSchema,
  type ImagePlacement,
} from '@/lib/design-board';
import {
  designBoardQuery,
  saveDesignBoard,
} from '@/lib/design-board.functions';
import { downloadDesignFile } from '@/lib/design-export';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import { errorMessage } from '@/lib/public-error';

const dragType = 'application/x-sightline-board-image';
const pageSize = 8;

function useBoardImage(url: string) {
  return useQuery({
    queryKey: ['sightline-design-image', url],
    queryFn: ({ signal }) => loadDesignImage(url, signal),
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

async function downloadImage(image: EmbeddedDesignImage, title: string) {
  const response = await fetch(image.data);
  if (!response.ok) throw new Error('Image could not be read');
  const blob = await response.blob();
  const ext =
    blob.type === 'image/jpeg'
      ? 'jpg'
      : blob.type === 'image/webp'
        ? 'webp'
        : 'png';
  const name = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  downloadDesignFile(blob, `sightline-${name || 'image'}.${ext}`);
}

function BoardPhoto({
  image,
  title,
}: {
  image: EmbeddedDesignImage;
  title: string;
}) {
  return (
    <img
      src={image.data}
      width={image.width}
      height={image.height}
      alt={title}
      draggable={false}
      className="size-full object-contain"
    />
  );
}

function LibraryImage({
  url,
  title,
  placed,
  busy,
  add,
}: {
  url: string;
  title: string;
  placed: boolean;
  busy: boolean;
  add: () => void;
}) {
  const image = useBoardImage(url);
  const download = useMutation({
    mutationFn: (data: EmbeddedDesignImage) => downloadImage(data, title),
    onError: (error) =>
      toast.add({
        title: 'Couldn’t download image',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const data = image.data;
  return (
    <li className="w-28 shrink-0">
      <div className="relative aspect-video overflow-hidden rounded-md bg-card/65">
        {data ? (
          <button
            type="button"
            aria-label={
              placed
                ? `Find ${title} on the board`
                : `Add ${title} to the board`
            }
            title={
              placed ? 'Find on board' : 'Drag onto the board or click to add'
            }
            aria-disabled={busy || undefined}
            draggable={!busy}
            className="block size-full cursor-grab focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
            onClick={add}
            onDragStart={(event) => {
              event.dataTransfer.setData(dragType, url);
              event.dataTransfer.effectAllowed = placed ? 'move' : 'copy';
            }}
          >
            <BoardPhoto image={data} title={title} />
          </button>
        ) : image.isError && !image.isFetching ? (
          <div className="grid size-full place-items-center text-xs">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void image.refetch()}
            >
              Retry image
            </Button>
          </div>
        ) : (
          <Skeleton className="size-full" />
        )}
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-1">
        <span className="truncate text-xs" title={title}>
          {title}
        </span>
        <div className="flex shrink-0 items-center">
          {!placed ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Add ${title}`}
              title="Add to board"
              disabled={!data || busy}
              onClick={add}
            >
              <Plus />
            </Button>
          ) : null}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Download ${title}`}
            title="Download original image"
            loading={download.isPending}
            disabled={!data}
            onClick={() => data && download.mutate(data)}
          >
            <Download />
          </Button>
        </div>
      </div>
    </li>
  );
}

type Point = Pick<ImagePlacement, 'x' | 'y'>;
type Drag = { pointer: number; x: number; y: number; start: Point };
const directions: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function BoardTile({
  item,
  title,
  active,
  busy,
  onSelect,
  onMove,
  surface,
}: {
  item: ImagePlacement;
  title: string;
  active: boolean;
  busy: boolean;
  onSelect: () => void;
  onMove: (point: Point) => void;
  surface: RefObject<HTMLDivElement | null>;
}) {
  const image = useBoardImage(item.url);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<Point | null>(null);
  const position = preview ?? item;

  function positionAt(clientX: number, clientY: number, start: Drag) {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return start.start;
    return boardPosition(
      start.start.x + ((clientX - start.x) / bounds.width) * 100,
      start.start.y + ((clientY - start.y) / bounds.height) * 100
    );
  }

  return (
    <button
      type="button"
      aria-label={`${title} on board`}
      aria-pressed={active}
      aria-describedby="image-board-instructions"
      title={title}
      className={cn(
        'absolute aspect-video w-[min(24%,10.5rem)] -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none overflow-hidden rounded-md bg-card shadow-sm outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
        active && 'z-10 ring-2 ring-primary'
      )}
      style={{ left: `${position.x}%`, top: `${position.y}%` }}
      onClick={onSelect}
      onPointerDown={(event) => {
        if (busy || !event.isPrimary || event.button !== 0) return;
        onSelect();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          start: item,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.pointer === event.pointerId)
          setPreview(positionAt(event.clientX, event.clientY, start));
      }}
      onPointerUp={(event) => {
        const start = drag.current;
        if (start?.pointer !== event.pointerId) return;
        drag.current = null;
        setPreview(null);
        const next = positionAt(event.clientX, event.clientY, start);
        if (next.x !== item.x || next.y !== item.y) onMove(next);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        setPreview(null);
      }}
      onKeyDown={(event) => {
        const delta = directions[event.key];
        if (!delta) return;
        event.preventDefault();
        if (busy) return;
        onSelect();
        const step = event.shiftKey ? 8 : 2;
        onMove(boardPosition(item.x + delta.x * step, item.y + delta.y * step));
      }}
    >
      {image.data ? (
        <BoardPhoto image={image.data} title={title} />
      ) : image.isError ? (
        <span className="p-1 text-xs">Image couldn’t load</span>
      ) : (
        <Skeleton className="size-full" />
      )}
    </button>
  );
}

export function DesignImageBoard({
  chatId,
  assets,
}: {
  chatId: string;
  assets: ReadonlyMap<string, string>;
}) {
  const queryClient = useQueryClient();
  const { viewer } = useRouteContext({ from: '__root__' });
  const options = designBoardQuery(viewer?.id, chatId);
  const board = useQuery(options);
  const focusSurface = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [over, setOver] = useState(false);
  const busyGuard = useRef(false);
  const save = useMutation({
    mutationFn: (data: Parameters<typeof saveDesignBoard>[0]['data']) =>
      saveDesignBoard({ data }),
    onSuccess: async ({ board: updated, conflict }) => {
      await queryClient.cancelQueries({
        queryKey: options.queryKey,
        exact: true,
      });
      queryClient.setQueryData(options.queryKey, updated);
      if (conflict) toast.add({ title: conflict, type: 'error' });
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t save the board',
        description: errorMessage(error),
        type: 'error',
      }),
    onSettled: () => {
      busyGuard.current = false;
    },
  });
  const current = board.data;
  const busy = save.isPending || !current;
  const items =
    (save.isPending ? save.variables?.placements : current?.placements) ?? [];
  const placed = new Set(items.map(({ url }) => url));
  const active = selected && placed.has(selected) ? selected : null;
  const lastPage = Math.max(0, Math.ceil(assets.size / pageSize) - 1);
  const visiblePage = Math.min(page, lastPage);

  function update(placements: ImagePlacement[]) {
    if (!current || busyGuard.current) return;
    const result = saveBoardSchema.safeParse({
      chatId,
      revision: current.revision,
      placements,
    });
    if (!result.success) return;
    busyGuard.current = true;
    save.mutate(result.data);
  }

  function place(url: string, point?: Point) {
    if (!assets.has(url) || busy) return;
    setSelected(url);
    if (placed.has(url)) {
      if (point)
        update(
          items.map((item) => (item.url === url ? { ...item, ...point } : item))
        );
      return;
    }
    if (items.length >= boardLimit) {
      toast.add({
        title: `The board holds ${boardLimit} images. Remove one to add another.`,
        type: 'error',
      });
      return;
    }
    const spots = [24, 50, 76].flatMap((y) =>
      [18, 39, 61, 82].map((x) => ({ x, y }))
    );
    const next =
      point ??
      spots.find(({ x, y }) =>
        items.every(
          (item) => Math.abs(item.x - x) > 17 || Math.abs(item.y - y) > 16
        )
      ) ??
      boardPosition(50, 50);
    update([...items, { url, ...next }]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl border border-foreground/15 bg-card/30 p-2 sm:p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-medium">Generated images</h3>
        {lastPage > 0 ? (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              disabled={visiblePage === 0}
              onClick={() => setPage(visiblePage - 1)}
            >
              Previous
            </Button>
            <span className="text-xs tabular-nums">
              {visiblePage + 1} / {lastPage + 1}
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={visiblePage === lastPage}
              onClick={() => setPage(visiblePage + 1)}
            >
              Next
            </Button>
          </div>
        ) : null}
      </div>
      {assets.size ? (
        <ul className="flex shrink-0 items-start gap-2 overflow-x-auto px-0.5 pb-1">
          {[...assets]
            .slice(visiblePage * pageSize, (visiblePage + 1) * pageSize)
            .map(([url, title]) => (
              <LibraryImage
                key={url}
                url={url}
                title={title}
                placed={placed.has(url)}
                busy={busy}
                add={() => place(url)}
              />
            ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Ask for an image in the prompt to start collecting ideas.
        </p>
      )}
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p
          id="image-board-instructions"
          className="text-xs text-muted-foreground"
        >
          Add or drag images here. Move them by dragging or using arrow keys.
        </p>
        <div className="ml-auto flex items-center gap-2">
          <span role="status" className="text-xs text-muted-foreground">
            {save.isPending
              ? 'Saving…'
              : save.isSuccess && !save.data.conflict
                ? `Saved · ${items.length}/${boardLimit}`
                : `${items.length}/${boardLimit}`}
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Remove selected image from board"
            title="Remove from board"
            disabled={!active || busy}
            onClick={() => {
              update(items.filter(({ url }) => url !== active));
              focusSurface.current?.focus();
            }}
          >
            <X />
          </Button>
        </div>
      </div>
      <div
        ref={focusSurface}
        role="region"
        aria-label="Freeform image board"
        aria-busy={board.isPending || save.isPending}
        tabIndex={-1}
        className={cn(
          'relative grid min-h-60 flex-1 place-items-center overflow-hidden rounded-lg border border-dashed border-foreground/25 bg-card/45 p-3 focus-visible:ring-2 focus-visible:ring-ring',
          over && 'border-primary bg-accent'
        )}
        onDragOver={(event) => {
          if (busy || !event.dataTransfer.types.includes(dragType)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect =
            event.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
          setOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setOver(false);
        }}
        onDrop={(event) => {
          setOver(false);
          if (!event.dataTransfer.types.includes(dragType)) return;
          event.preventDefault();
          const bounds = event.currentTarget.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          place(
            event.dataTransfer.getData(dragType),
            boardPosition(
              ((event.clientX - bounds.left) / bounds.width) * 100,
              ((event.clientY - bounds.top) / bounds.height) * 100
            )
          );
        }}
      >
        {board.isPending ? (
          <Skeleton className="h-20 w-32" />
        ) : board.isError && !current ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-sm">{errorMessage(board.error)}</p>
            <Button
              size="sm"
              variant="outline"
              loading={board.isFetching}
              onClick={() => void board.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : items.length ? (
          items.map((item) => (
            <BoardTile
              key={item.url}
              item={item}
              title={assets.get(item.url) || 'Generated image'}
              active={active === item.url}
              busy={busy}
              surface={focusSurface}
              onSelect={() => setSelected(item.url)}
              onMove={(next) =>
                update(
                  items.map((other) =>
                    other.url === item.url ? { ...other, ...next } : other
                  )
                )
              }
            />
          ))
        ) : (
          <p className="pointer-events-none text-center text-sm text-muted-foreground">
            No images on the board yet.
          </p>
        )}
      </div>
    </div>
  );
}
