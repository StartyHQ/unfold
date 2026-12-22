import {
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import {
  ClientOnly,
  Link,
  useBlocker,
  useRouteContext,
} from '@tanstack/react-router';
import {
  Ellipsis,
  Monitor,
  MousePointer2,
  Play,
  Smartphone,
} from 'lucide-react';
import { cn } from 'cn';
import { createPortal } from 'react-dom';
import { EditorTools } from '@/components/studio/editor-shell';
import { ProjectCover } from '@/components/studio/sightline-projects';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { DesignWait } from '@/components/design-wait';
import { ColorSchemeStrip } from '@/components/color-scheme-strip';
import { DesignExportMenu } from '@/components/design-export-menu';
import { PrototypeFrame } from '@/components/prototype-frame';
import {
  DesignWorkspaceCanvas,
  type SheetSurfaceDrag,
} from '@/components/design-workspace-canvas';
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
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { downloadDesignFile } from '@/lib/design-export';
import { useDesignAccess } from '@/hooks/use-design-access';
import { loadDesignImage, type EmbeddedDesignImage } from '@/lib/design-image';
import type { DesignElementTarget } from '@/lib/design-studio';
import {
  saveManualDesign,
  undoManualDesign,
} from '@/lib/design-manual.functions';
import { manualEditInput } from '@/lib/design-manual';
import { RESTORE_ID } from '@/lib/color-schemes.js';
import {
  designCover,
  designVersions,
  manualImageUrls,
} from '@/lib/design-versions';
import {
  deleteDesignScheme,
  designSchemeInput,
  designSchemesQuery,
  designThemesQuery,
  saveDesignScheme,
  setDefaultTheme,
  setProjectTheme,
} from '@/lib/design-schemes.functions';
import { PublicError, errorMessage } from '@/lib/public-error';
import {
  designImageReferences,
  prepareDesignImages,
  staticDesignDocument,
  type DesignImageEdit,
} from '@/lib/static-design-document';

import { EditableDesignFrame } from './editable-design-frame';
import { DirectDesignEditor, type DirectSave } from './direct-design-editor';

type Viewport = 'desktop' | 'mobile';

export function HtmlDesignCanvas({
  messages,
  writing,
  pending,
  loading,
  failed,
  chatId,
  exportSlot,
  replySlots,
  workbench,
  reopenFitRequest,
  target,
  onTarget,
  onCanvasState,
  openId,
  prototype,
  onClosePrototype,
  onOpenPrototype,
  title,
  format,
  onFramePrompt,
  onEditPrompt,
  onDirectDirty,
}: {
  messages: ChatMessage[];
  writing: boolean;
  pending: boolean;
  loading: boolean;
  failed: boolean;
  chatId: string;
  exportSlot?: HTMLElement | null;
  replySlots?: Record<number, HTMLDivElement | null>;
  workbench: boolean;
  reopenFitRequest: number;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
  onCanvasState: (chatId: string, hasDesign: boolean, loading: boolean) => void;
  openId: string | null;
  prototype: boolean;
  onClosePrototype: () => void;
  onOpenPrototype: () => void;
  title: string;
  format: Viewport;
  onFramePrompt: (text: string) => void;
  onEditPrompt: () => void;
  onDirectDirty: (dirty: boolean) => void;
}) {
  const [selection, setSelection] = useState<{
    value: string;
    latest: string;
  }>();
  const [requestedVersion, setRequestedVersion] = useState<{
    value: string;
    latest: string;
  }>();
  const [versionSwitch, setVersionSwitch] = useState(0);
  const { viewer } = useRouteContext({ from: '__root__' });
  const client = useQueryClient();
  const query = designSchemesQuery(viewer?.id ?? '', chatId);
  const schemes = useQuery({ ...query, enabled: workbench && Boolean(viewer) });
  const [handoff, setHandoff] = useState<{
    versions: string[];
    frame: string;
  }>();
  const versions = useMemo(
    () => designVersions(messages, schemes.data ?? [], writing || failed),
    [messages, schemes.data, writing, failed]
  );
  const latest = versions.at(-1);
  const [directBase, setDirectBase] = useState<(typeof versions)[number]>();
  function reportDirectDirty(dirty: boolean) {
    setDirectBase(dirty ? (directBase ?? chosen) : undefined);
    onDirectDirty(dirty);
  }
  const themeQuery = designThemesQuery(viewer?.id ?? '', chatId);
  const themes = useQuery({
    ...themeQuery,
    enabled: workbench && Boolean(viewer && latest),
  });
  const hasDesign = Boolean(latest);
  const [arrival, setArrival] = useState<{
    pending: boolean;
    latest?: string;
    reveal?: string;
  }>({ pending, latest: latest?.id });
  if (arrival.pending !== pending || arrival.latest !== latest?.id)
    setArrival({
      pending,
      latest: latest?.id,
      reveal:
        !pending && arrival.pending && arrival.latest !== latest?.id
          ? latest?.id
          : undefined,
    });
  useEffect(() => {
    onCanvasState(chatId, hasDesign, loading);
  }, [chatId, hasDesign, loading, onCanvasState]);
  const chosen =
    directBase ??
    (selection?.latest === latest?.id
      ? versions.find((item) => item.id === selection?.value)
      : null) ??
    latest;
  const frameIdentity =
    chosen && handoff?.versions.includes(chosen.id)
      ? handoff.frame
      : chosen?.id;
  const items = versions.map(({ id, label }, i) => ({
    value: id,
    label: label ? `Version ${i + 1} · ${label}` : `Version ${i + 1}`,
  }));
  const applyScheme =
    workbench && chosen && latest && !writing && !pending && schemes.data
      ? async (
          scheme: string,
          fixesCss: string,
          fonts: boolean,
          surfaces: boolean,
          automatic: boolean
        ) => {
          const parsed = designSchemeInput.safeParse({
            chat: chatId,
            base: chosen.id,
            latest: latest.id,
            scheme,
            fixesCss,
            fonts,
            surfaces,
            automatic,
          });
          if (!parsed.success)
            throw new PublicError('Could not save the theme. Try again.');
          const saved = await saveDesignScheme({ data: parsed.data }).catch(
            (error: unknown) => {
              void client.invalidateQueries({ queryKey: query.queryKey });
              void client.invalidateQueries({ queryKey: themeQuery.queryKey });
              throw error;
            }
          );
          await client.cancelQueries({ queryKey: query.queryKey });
          const id = `scheme-${saved.id}`;
          setHandoff({
            versions: [chosen.id, id],
            frame: frameIdentity ?? chosen.id,
          });
          setSelection({ value: id, latest: id });
          client.setQueryData(query.queryKey, (all) =>
            [...(all ?? []).filter((item) => item.id !== saved.id), saved].sort(
              (a, b) => a.id - b.id
            )
          );
          void client.invalidateQueries({
            queryKey: ['chats', 'conversational_agent'],
          });
          const previous = latest.id;
          return async () => {
            if (automatic) {
              // Project themes stay in history, so they are not re-applied.
              setSelection({ value: chosen.id, latest: id });
              return;
            }
            await deleteDesignScheme({
              data: { chat: chatId, id: saved.id },
            }).catch((error: unknown) => {
              void client.invalidateQueries({ queryKey: query.queryKey });
              throw error;
            });
            await client.cancelQueries({ queryKey: query.queryKey });
            client.setQueryData(query.queryKey, (all) =>
              (all ?? []).filter((item) => item.id !== saved.id)
            );
            setSelection({ value: chosen.id, latest: previous });
            void client.invalidateQueries({
              queryKey: ['chats', 'conversational_agent'],
            });
          };
        }
      : undefined;
  const [restoring, setRestoring] = useState<{
    from: string;
    error?: string;
  }>();
  // Copies an older version back as the newest one, so it can be edited again.
  const restoreVersion =
    workbench &&
    chosen &&
    latest &&
    chosen.id !== latest.id &&
    !writing &&
    !pending &&
    schemes.data
      ? async () => {
          setRestoring({ from: chosen.id });
          try {
            const parsed = designSchemeInput.parse({
              chat: chatId,
              base: chosen.id,
              latest: latest.id,
              scheme: RESTORE_ID,
              fixesCss: '',
            });
            const saved = await saveDesignScheme({ data: parsed });
            await client.cancelQueries({ queryKey: query.queryKey });
            const id = `scheme-${saved.id}`;
            setHandoff({
              versions: [chosen.id, id],
              frame: frameIdentity ?? chosen.id,
            });
            setSelection({ value: id, latest: id });
            client.setQueryData(query.queryKey, (all) =>
              [
                ...(all ?? []).filter((item) => item.id !== saved.id),
                saved,
              ].sort((a, b) => a.id - b.id)
            );
            void client.invalidateQueries({
              queryKey: ['chats', 'conversational_agent'],
            });
            setRestoring(undefined);
          } catch (error) {
            void client.invalidateQueries({ queryKey: query.queryKey });
            setRestoring({
              from: chosen.id,
              error: errorMessage(error),
            });
          }
        }
      : undefined;
  const assets = useMemo(
    () =>
      workbench
        ? boardImages(writing ? messages.slice(0, -1) : messages)
        : new Map<string, string>(),
    [workbench, messages, writing]
  );
  const projectImages = useMemo(() => {
    const images = new Map(assets);
    for (const row of schemes.data ?? []) {
      for (const url of manualImageUrls(row.manualImages))
        if (!images.has(url)) images.set(url, 'Saved project image');
    }
    return images;
  }, [assets, schemes.data]);
  async function saveDirect(base: string, edit: DirectSave) {
    const parsed = manualEditInput.safeParse({ chat: chatId, base, ...edit });
    if (!parsed.success)
      throw new PublicError('This edit is too large to save.');
    const saved = await saveManualDesign({ data: parsed.data });
    await client.cancelQueries({ queryKey: query.queryKey });
    reportDirectDirty(false);
    client.setQueryData(query.queryKey, (rows) =>
      [...(rows ?? []).filter((row) => row.id !== saved.id), saved].sort(
        (a, b) => a.id - b.id
      )
    );
    void client.invalidateQueries({
      queryKey: ['chats', 'conversational_agent'],
    });
  }
  function openVersion(value: string) {
    if (!latest || value === chosen?.id) return;
    if (directBase) {
      setRequestedVersion({ value, latest: latest.id });
      return;
    }
    onTarget(null);
    setSelection({ value, latest: latest.id });
  }
  const versionPicker =
    chosen && latest && items.length > 1 ? (
      <Select
        items={items}
        value={chosen.id}
        onValueChange={(value) => {
          if (value) openVersion(value);
        }}
      >
        <SelectTrigger
          aria-label="Design version"
          size="sm"
          className={cn(workbench && 'bg-card')}
        >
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
    ) : null;
  const schemeLoadProblem =
    schemes.isError && !schemes.data ? (
      <div
        className="flex items-center gap-2 text-xs text-muted-foreground"
        role="status"
      >
        Couldn’t load saved themes.
        <Button
          size="sm"
          variant="ghost"
          loading={schemes.isFetching}
          onClick={() => void schemes.refetch()}
        >
          Try again
        </Button>
      </div>
    ) : null;

  return (
    <section
      aria-labelledby="html-canvas-title"
      className={cn(
        'min-w-0',
        workbench && 'relative flex h-full min-h-0 flex-col'
      )}
    >
      {replySlots &&
        versions.map((version, index) => {
          const slot = replySlots[version.anchor];
          if (!slot) return null;
          const label = `Version ${index + 1}`;
          return createPortal(
            <div className="mt-1.5 flex flex-col items-start gap-1">
              <button
                type="button"
                aria-label={`Open ${label}`}
                aria-pressed={chosen?.id === version.id}
                className="relative aspect-video w-[132px] overflow-hidden rounded-md bg-muted aria-pressed:ring-2 aria-pressed:ring-ring"
                onClick={() => openVersion(version.id)}
              >
                <ProjectCover
                  cover={designCover(version)}
                  mobile={version.viewport === 'mobile'}
                  title={label}
                />
              </button>
              {chosen?.id === version.id && restoreVersion && (
                <Button
                  size="xl"
                  variant="ghost"
                  loading={restoring?.from === chosen.id && !restoring.error}
                  onClick={() => void restoreVersion()}
                >
                  Use this version
                </Button>
              )}
            </div>,
            slot,
            version.id
          );
        })}
      <AlertDialog
        open={Boolean(requestedVersion)}
        onOpenChange={(open) => {
          if (!open) setRequestedVersion(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch versions without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your unsaved changes will be discarded. The last saved version
              won’t change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!requestedVersion) return;
                reportDirectDirty(false);
                onTarget(null);
                setVersionSwitch((value) => value + 1);
                setSelection(requestedVersion);
                setRequestedVersion(undefined);
              }}
            >
              Discard and switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <div
        className={cn(
          'mb-2 flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2',
          workbench && 'sr-only'
        )}
      >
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
        {!workbench ? versionPicker : null}
      </div>
      {pending && !chosen ? (
        <div
          data-boo-working
          className={cn(
            'sight-generating grid flex-1 place-items-center pr-6',
            workbench ? 'min-h-0 overflow-y-auto' : 'min-h-64'
          )}
        >
          <div className="flex w-full max-w-xl flex-col items-center gap-4 text-center">
            <div
              data-format={format}
              className="sight-generating-frame w-full rounded-xl border bg-card p-4 sm:p-6"
              aria-hidden="true"
            >
              <div className="h-4 w-1/3 rounded-md bg-muted" />
              <div className="mt-5 h-12 w-3/4 rounded-md bg-muted" />
              <div className="mt-4 grid grid-cols-3 items-stretch gap-2">
                <div className="aspect-square rounded-md bg-muted" />
                <div className="aspect-square rounded-md bg-muted" />
                <div className="aspect-square rounded-md bg-muted" />
              </div>
            </div>
            <p role="status" className="text-sm text-muted-foreground">
              {messages.at(-1)?.role === 'assistant' &&
              /```html\b/i.test(messages.at(-1)?.content ?? '')
                ? 'Writing the HTML…'
                : 'Working on your prompt…'}
            </p>
          </div>
        </div>
      ) : null}
      {pending && chosen ? (
        <details
          className={cn(
            'rounded-lg border bg-card px-3 py-2 text-sm text-muted-foreground',
            workbench
              ? 'absolute top-12 right-3 z-30 max-w-[calc(100%-1.5rem)] shadow-sm'
              : 'mx-3 mb-2'
          )}
        >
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
          <HtmlPreview
            key={`${chatId}:${frameIdentity}:${chosen.viewport}:${versionSwitch}`}
            source={chosen.html}
            exportSlot={exportSlot}
            versionId={chosen.id}
            applyScheme={applyScheme}
            themeControls={{
              currentTheme: chosen.theme,
              projectTheme: themes.data?.project,
              defaultTheme: themes.data?.default,
              autoApply: Boolean(
                themes.data?.project &&
                chosen.id === latest?.id &&
                !chosen.theme &&
                !chosen.restored &&
                !chosen.manual &&
                chosen.anchor >= themes.data.project.since
              ),
              onProjectTheme: themes.data
                ? async (theme) => {
                    const data = await setProjectTheme({
                      data: { chat: chatId, theme },
                    });
                    client.setQueryData(themeQuery.queryKey, data);
                  }
                : undefined,
              onDefaultTheme: themes.data
                ? async (theme) => {
                    const data = await setDefaultTheme({
                      data: { chat: chatId, theme },
                    });
                    client.setQueryData(themeQuery.queryKey, data);
                    void client.invalidateQueries({
                      queryKey: ['design-themes', viewer?.id],
                    });
                  }
                : undefined,
            }}
            initialViewport={chosen.viewport}
            images={chosen.images}
            edits={chosen.edits}
            workbench={workbench}
            chatId={chatId}
            reopenFitRequest={reopenFitRequest}
            assets={assets}
            projectImages={projectImages}
            onDirectDirty={reportDirectDirty}
            onSaveDirect={
              schemes.data ? (edit) => saveDirect(chosen.id, edit) : undefined
            }
            onUndoSaved={
              chosen.id === latest?.id &&
              chosen.manual &&
              chosen.id.startsWith('edit-')
                ? async () => {
                    const undone = await undoManualDesign({
                      data: { chat: chatId, id: Number(chosen.id.slice(5)) },
                    });
                    await client.cancelQueries({ queryKey: query.queryKey });
                    client.setQueryData(query.queryKey, (rows) =>
                      rows?.filter((row) => row.id !== undone.id)
                    );
                    void client.invalidateQueries({
                      queryKey: ['chats', 'conversational_agent'],
                    });
                  }
                : undefined
            }
            versionPicker={
              workbench ? (
                <>
                  {!replySlots && versionPicker}
                  {!replySlots && restoreVersion && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      loading={
                        restoring?.from === chosen.id && !restoring.error
                      }
                      title="Make a copy of this version the newest one, so you can keep editing it"
                      onClick={() => void restoreVersion()}
                    >
                      Restore this version
                    </Button>
                  )}
                  {restoring?.error && restoring.from === chosen.id && (
                    <span className="text-xs text-destructive" role="alert">
                      {restoring.error}
                    </span>
                  )}
                  {schemeLoadProblem}
                  {themes.isError && !themes.data && (
                    <div
                      className="flex items-center gap-2 text-xs text-muted-foreground"
                      role="status"
                    >
                      Couldn’t load project theme settings.
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={themes.isFetching}
                        onClick={() => void themes.refetch()}
                      >
                        Try again
                      </Button>
                    </div>
                  )}
                </>
              ) : null
            }
            canEdit={chosen.id === latest?.id && !writing && !pending}
            target={target}
            onTarget={onTarget}
            prototype={prototype}
            onClosePrototype={onClosePrototype}
            onOpenPrototype={onOpenPrototype}
            title={title}
            pending={pending}
            onFramePrompt={onFramePrompt}
            onEditPrompt={onEditPrompt}
            reveal={arrival.reveal === chosen.id}
          />
        </ClientOnly>
      ) : !pending && loading ? (
        <Skeleton className="h-64 w-full rounded-2xl bg-card/70" />
      ) : !pending ? (
        <div className="sight-canvas-empty grid min-h-0 flex-1 place-items-center overflow-y-auto pr-6 text-center">
          <div>
            <p className="font-heading text-xl font-medium">
              {workbench && failed
                ? 'Couldn’t open this design'
                : 'No HTML design yet'}
            </p>
            <p className="mx-auto mt-1 max-w-64 text-sm text-muted-foreground">
              {workbench
                ? 'Use the prompt to describe a screen or ask a follow-up.'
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
  exportSlot,
  versionId,
  applyScheme,
  themeControls,
  initialViewport,
  images,
  edits,
  workbench,
  chatId,
  reopenFitRequest,
  assets,
  projectImages,
  onDirectDirty,
  onSaveDirect,
  onUndoSaved,
  versionPicker,
  canEdit,
  target,
  onTarget,
  prototype,
  onClosePrototype,
  onOpenPrototype,
  title,
  pending,
  onFramePrompt,
  onEditPrompt,
  reveal,
}: {
  source: string;
  exportSlot?: HTMLElement | null;
  versionId: string;
  applyScheme?: React.ComponentProps<typeof ColorSchemeStrip>['onApply'];
  themeControls: Pick<
    React.ComponentProps<typeof ColorSchemeStrip>,
    | 'currentTheme'
    | 'projectTheme'
    | 'defaultTheme'
    | 'autoApply'
    | 'onProjectTheme'
    | 'onDefaultTheme'
  >;
  initialViewport: Viewport;
  images: ReadonlySet<string>;
  edits: readonly DesignImageEdit[];
  workbench: boolean;
  chatId: string;
  reopenFitRequest: number;
  assets: ReadonlyMap<string, string>;
  projectImages: ReadonlyMap<string, string>;
  onDirectDirty: (dirty: boolean) => void;
  onSaveDirect?: (edit: DirectSave) => Promise<void>;
  onUndoSaved?: () => Promise<void>;
  versionPicker: ReactNode;
  canEdit: boolean;
  target: DesignElementTarget | null;
  onTarget: (target: DesignElementTarget | null) => void;
  prototype: boolean;
  onClosePrototype: () => void;
  onOpenPrototype: () => void;
  title: string;
  pending: boolean;
  onFramePrompt: (text: string) => void;
  onEditPrompt: () => void;
  reveal: boolean;
}) {
  const [viewport, setViewport] = useState(initialViewport);
  const [toolMode, setToolMode] = useState<'edit' | 'style' | 'play' | null>(
    null
  );
  const [pictureSlot, setPictureSlot] = useState<HTMLDivElement | null>(null);
  const { paid } = useDesignAccess();
  const [fitRequest, requestFit] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState(false);
  const [direct, setDirect] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [directDocument, setDirectDocument] = useState<{
    doc: Document;
    frame: HTMLIFrameElement;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [savingDirect, setSavingDirect] = useState(false);
  const [undoError, setUndoError] = useState('');
  const [confirmAction, setConfirmAction] = useState<
    'close' | 'ai' | 'undo' | null
  >(null);
  const directActive = direct && workbench && !prototype && (canEdit || dirty);
  const navigation = useBlocker({
    shouldBlockFn: () => dirty || savingDirect,
    enableBeforeUnload: dirty || savingDirect,
    withResolver: true,
  });
  const [frameReady, setFrameReady] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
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
  const rendered = useMemo(() => {
    const loaded = new Map<string, EmbeddedDesignImage>();
    prepared.urls.forEach((url, index) => {
      const image = picture.data[index];
      if (image) loaded.set(url, image);
    });
    const input =
      loaded.size === prepared.urls.length || !edits.length
        ? prepared.input
        : prepareDesignImages(source, edits, images, loaded).input;
    return {
      input: prepared.input,
      html: staticDesignDocument(input, loaded),
      prototypeHtml: prototype
        ? staticDesignDocument(input, loaded, false, { prototypeLinks: true })
        : undefined,
      editorHtml: directActive
        ? staticDesignDocument(prepared.input, loaded, true)
        : undefined,
    };
  }, [prepared, picture.data, source, edits, images, directActive, prototype]);
  const { html } = rendered;
  const width = viewport === 'desktop' ? 1440 : 390;
  const fitWidth = workbench ? Math.max(1, size.width - 12) : size.width;
  const designHeight = viewport === 'desktop' ? 900 : 844;
  const compactCanvas = size.width < 600;
  // Leave space for the actions, palette and fixed zoom dock at Fit. On a
  // very short canvas, keep part of the height for the artboard itself.
  const bottomRoom = exportSlot ? 24 : compactCanvas ? 310 : 315;
  const canvasPadding = Math.min(bottomRoom + 28, size.height * 0.76);
  const fitScale = size.width
    ? Math.min(
        1,
        fitWidth / width,
        workbench ? Math.max(1, size.height - canvasPadding) / designHeight : 1
      )
    : 1;
  // Keep the design's responsive viewport and export dimensions independent of zoom.
  const viewportHeight = workbench
    ? designHeight
    : Math.max(300, Math.min(520, size.width * 0.8)) / fitScale;
  const waiting = picture.loading || !size.width || (workbench && !size.height);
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
    if (next !== viewport) requestFit((value) => value + 1);
    setViewport(next);
    setEditing(false);
    onTarget(null);
  }

  function markDirty(next: boolean) {
    setDirty(next);
    onDirectDirty(next);
  }
  function closeDirect() {
    markDirty(false);
    setDirectDocument(null);
    setDirect(false);
  }
  function startDirect() {
    if (!onSaveDirect) return;
    onTarget(null);
    setEditing(false);
    setDirect(true);
  }
  const actionEdit = () => {
    if (savingDirect) return;
    if (dirty) {
      setConfirmAction('ai');
      return;
    }
    closeDirect();
    setEditing(true);
    onEditPrompt();
  };
  async function undoSaved() {
    if (!onUndoSaved) return;
    setUndoBusy(true);
    setUndoError('');
    try {
      await onUndoSaved();
      setConfirmAction(null);
    } catch (error) {
      setUndoError(errorMessage(error));
    } finally {
      setUndoBusy(false);
    }
  }
  const actionVariation = () =>
    onFramePrompt(
      'Create a variation of the latest design with the same goal and content, but a different visual direction. '
    );
  const actionRegenerate = () =>
    onFramePrompt('Regenerate the latest design using the same brief. ');
  const actionExport = () => {
    if (!paid) return;
    downloadDesignFile(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      'unfold-design.html'
    );
  };

  const frame = (scale: number, surfaceDrag?: SheetSurfaceDrag) => (
    <EditableDesignFrame
      key={directActive ? 'direct' : 'view'}
      html={rendered.editorHtml ?? html}
      iframeRef={iframe}
      width={width}
      viewportHeight={viewportHeight}
      scale={scale}
      workbench={workbench}
      waiting={waiting}
      editing={editActive}
      direct={directActive}
      onDirectDocument={(doc, frame) => setDirectDocument({ doc, frame })}
      surfaceDrag={surfaceDrag}
      target={target}
      onTarget={onTarget}
      onReady={setFrameReady}
      scrollLocked={!paid}
      measure={workbench ? undefined : measure}
    />
  );
  const exporting =
    paid && !directActive ? (
      <DesignExportMenu
        design={{ html, width, viewportHeight: Math.ceil(viewportHeight) }}
        loading={picture.loading}
      />
    ) : null;
  return (
    <div
      className={cn(
        workbench
          ? 'flex min-h-0 flex-1 flex-col'
          : 'rounded-xl border border-sky-line bg-card p-2 shadow-sight-surface sm:p-3'
      )}
    >
      {exportSlot && exporting && createPortal(exporting, exportSlot)}
      <div
        hidden={Boolean(workbench && exportSlot)}
        className={cn(
          'mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2',
          workbench && 'sight-canvas-toolbar'
        )}
      >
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
          <div inert={savingDirect} className="contents">
            {versionPicker}
          </div>
        </div>
        <div className={cn('flex items-center gap-2', workbench && 'ml-auto')}>
          {workbench &&
          frameReady &&
          canEdit &&
          !picture.loading &&
          (onSaveDirect || editActive) ? (
            <Button
              size="sm"
              disabled={savingDirect}
              variant={editActive || directActive ? 'secondary' : 'outline'}
              aria-pressed={editActive || directActive}
              title={
                editActive
                  ? 'Finish picking HTML elements'
                  : 'Edit text and images in the frame'
              }
              onClick={() => {
                if (directActive) {
                  if (dirty) setConfirmAction('close');
                  else closeDirect();
                } else if (editActive) {
                  onTarget(null);
                  setEditing(false);
                } else startDirect();
              }}
            >
              <MousePointer2 data-icon="inline-start" />
              {editActive || directActive ? 'Done' : 'Edit'}
            </Button>
          ) : null}
          {!workbench && exporting}
        </div>
      </div>
      {!exportSlot && (directActive || editActive) && (
        <div
          className="mb-1.5 flex shrink-0 flex-wrap items-center gap-1"
          role="group"
          aria-label="Editing mode"
        >
          <Button
            size="sm"
            variant={directActive ? 'secondary' : 'ghost'}
            aria-pressed={directActive}
            onClick={startDirect}
          >
            Edit directly
          </Button>
          <Button
            size="sm"
            variant={editActive ? 'secondary' : 'ghost'}
            aria-pressed={editActive}
            disabled={savingDirect}
            onClick={actionEdit}
          >
            Ask AI
          </Button>
        </div>
      )}
      {directActive && directDocument && onSaveDirect && (
        <DirectDesignEditor
          chat={chatId}
          base={versionId}
          {...directDocument}
          source={source}
          prepared={rendered.input}
          assets={projectImages}
          onDirty={markDirty}
          onBusy={setSavingDirect}
          onSave={async (edit) => {
            setSavingDirect(true);
            try {
              await onSaveDirect(edit);
            } finally {
              setSavingDirect(false);
            }
          }}
          onClose={closeDirect}
        />
      )}
      {!exportSlot &&
        !directActive &&
        !editActive &&
        canEdit &&
        onUndoSaved && (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="ghost"
              loading={undoBusy}
              onClick={() => {
                setUndoError('');
                setConfirmAction('undo');
              }}
            >
              Undo saved edit
            </Button>
          </div>
        )}
      <AlertDialog
        open={Boolean(confirmAction) || navigation.status === 'blocked'}
        onOpenChange={(open) => {
          if (open || undoBusy) return;
          setConfirmAction(null);
          navigation.reset?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction === 'undo'
                ? 'Undo saved edit?'
                : 'Discard unsaved edits?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction === 'undo'
                ? 'The newest edited version will be removed. Your previous versions will stay in history.'
                : 'Your changes won’t be saved. The last saved version won’t change.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {undoError && confirmAction === 'undo' && (
            <p role="alert" className="text-xs text-destructive">
              {undoError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={undoBusy}>
              {confirmAction === 'undo' ? 'Cancel' : 'Keep editing'}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={undoBusy}
              disabled={savingDirect}
              onClick={() => {
                if (confirmAction === 'undo') {
                  void undoSaved();
                  return;
                }
                closeDirect();
                if (confirmAction === 'ai') {
                  setEditing(true);
                  onEditPrompt();
                }
                setConfirmAction(null);
                navigation.proceed?.();
              }}
            >
              {confirmAction === 'undo' ? 'Undo saved edit' : 'Discard changes'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {!paid && (
        <p
          className={cn(
            'mb-2 px-1 text-xs text-muted-foreground',
            workbench && 'sight-canvas-toolbar mr-3'
          )}
        >
          <Link
            to="/"
            hash="pricing"
            className="font-medium text-foreground underline underline-offset-4"
          >
            Upgrade your plan
          </Link>{' '}
          to scroll through this design or export it. Free previews show only
          the top.
        </p>
      )}
      {picture.loading ? (
        <p
          role="status"
          className={cn(
            'mb-2 px-1 text-sm text-muted-foreground',
            workbench && 'sight-canvas-toolbar mr-3'
          )}
        >
          {prepared.urls.length === 1
            ? 'Embedding the generated image…'
            : 'Embedding the generated images…'}
        </p>
      ) : missingImage ? (
        <div
          className={cn(
            'mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-1',
            workbench && 'sight-canvas-toolbar mr-3'
          )}
        >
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
      {workbench ? (
        <DesignWorkspaceCanvas
          chatId={chatId}
          assets={assets}
          fitRequest={fitRequest + reopenFitRequest}
          measure={measure}
          viewportWidth={width}
          fitScale={fitScale}
          editing={editActive || directActive}
          sheetTop={Math.max(
            Math.min(28, size.height * 0.12),
            (size.height - bottomRoom - viewportHeight * fitScale) / 2
          )}
          waiting={waiting}
          renderSheet={frame}
          viewportHeight={viewportHeight}
          frameLabel={`${viewport === 'desktop' ? 'Web' : 'App'} · ${width} × ${designHeight}`}
          frameContext={(handle) => (
            <ContextMenu>
              <ContextMenuTrigger render={handle} />
              <ContextMenuContent>
                <ContextMenuItem
                  disabled={!canEdit || waiting}
                  onClick={actionEdit}
                >
                  Target an element
                </ContextMenuItem>
                <ContextMenuItem disabled={!canEdit} onClick={actionRegenerate}>
                  Draft a regeneration prompt
                </ContextMenuItem>
                {paid && (
                  <ContextMenuItem disabled={waiting} onClick={actionExport}>
                    Download HTML
                  </ContextMenuItem>
                )}
                <ContextMenuItem disabled={waiting} onClick={onOpenPrototype}>
                  View prototype
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          )}
          picturesSlot={exportSlot ? pictureSlot : undefined}
          frameTools={
            !exportSlot && !waiting && !directActive ? (
              <div className="flex items-center gap-0.5 rounded-lg border bg-card p-0.5 shadow-sm">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!canEdit || !frameReady}
                  onClick={actionEdit}
                >
                  Edit with prompt
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!canEdit}
                  className="max-md:hidden"
                  onClick={actionVariation}
                >
                  Variations
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title="View prototype"
                  aria-label="View prototype"
                  className="max-md:hidden"
                  onClick={onOpenPrototype}
                >
                  <Play />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="More frame actions"
                        aria-label="More frame actions"
                      />
                    }
                  >
                    <Ellipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem
                      className="md:hidden"
                      disabled={!canEdit}
                      onClick={actionVariation}
                    >
                      Variations
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!canEdit}
                      onClick={actionRegenerate}
                    >
                      Draft a regeneration prompt
                    </DropdownMenuItem>
                    {paid && (
                      <DropdownMenuItem onClick={actionExport}>
                        Download HTML
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : null
          }
          frameSchemes={(selected) =>
            !exportSlot && applyScheme && !waiting ? (
              <ColorSchemeStrip
                className="pointer-events-auto absolute inset-x-0 top-full z-10 mt-12"
                html={source}
                frameHtml={html}
                versionId={versionId}
                frameRef={iframe}
                seed={chatId}
                scrollable={paid}
                onApply={applyScheme}
                {...themeControls}
                hidden={
                  !selected ||
                  prototype ||
                  editActive ||
                  directActive ||
                  Boolean(target)
                }
                autoApply={
                  themeControls.autoApply &&
                  !prototype &&
                  !editActive &&
                  !directActive &&
                  !target
                }
              />
            ) : null
          }
          pending={pending}
          reveal={reveal}
        />
      ) : (
        frame(fitScale)
      )}
      {workbench && exportSlot && (
        <>
          <div className="px-3">{versionPicker}</div>
          <EditorTools
            style={
              <div className="calm-style-panel p-3">
                {applyScheme && !waiting && (
                  <ColorSchemeStrip
                    html={source}
                    frameHtml={html}
                    versionId={versionId}
                    frameRef={iframe}
                    seed={chatId}
                    scrollable={paid}
                    onApply={applyScheme}
                    {...themeControls}
                    hidden={toolMode !== 'style'}
                  />
                )}
              </div>
            }
            mode={toolMode}
            onMode={(mode) => {
              if (toolMode === 'edit' && mode !== 'edit') {
                if (directActive && dirty) {
                  setConfirmAction('close');
                  return;
                }
                if (directActive) closeDirect();
                setEditing(false);
                onTarget(null);
              }
              setToolMode(mode);
            }}
            disabled={waiting || !canEdit}
            edit={
              <>
                <Button
                  size="xl"
                  variant="ghost"
                  disabled={!onSaveDirect || !frameReady || savingDirect}
                  onClick={startDirect}
                >
                  Text
                </Button>
                <Button
                  size="xl"
                  variant="ghost"
                  disabled={!frameReady || savingDirect}
                  onClick={actionEdit}
                >
                  Pick a part
                </Button>
                <div
                  ref={setPictureSlot}
                  className="flex shrink-0 items-center"
                />
                <Button size="xl" variant="ghost" onClick={actionVariation}>
                  Variations
                </Button>
                {onUndoSaved && (
                  <Button
                    size="xl"
                    variant="ghost"
                    loading={undoBusy}
                    onClick={() => {
                      setUndoError('');
                      setConfirmAction('undo');
                    }}
                  >
                    Undo
                  </Button>
                )}
              </>
            }
            play={
              <div className="flex items-center gap-1">
                <Button
                  size="xl"
                  variant={viewport === 'desktop' ? 'secondary' : 'ghost'}
                  aria-pressed={viewport === 'desktop'}
                  aria-label="Wide preview"
                  onClick={() => showViewport('desktop')}
                >
                  <Monitor />
                </Button>
                <Button
                  size="xl"
                  variant={viewport === 'mobile' ? 'secondary' : 'ghost'}
                  aria-pressed={viewport === 'mobile'}
                  aria-label="Phone preview"
                  onClick={() => showViewport('mobile')}
                >
                  <Smartphone />
                </Button>
                <Button
                  size="xl"
                  variant="ghost"
                  disabled={waiting || directActive}
                  onClick={onOpenPrototype}
                >
                  Prototype
                </Button>
              </div>
            }
          />
        </>
      )}
      <Dialog
        open={prototype && !waiting}
        onOpenChange={(open) => {
          if (!open) onClosePrototype();
        }}
      >
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] flex-col sm:max-w-[min(92vw,90rem)]">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Prototype preview · {width} × {designHeight}
            {!paid && (
              <>
                .{' '}
                <Link
                  to="/"
                  hash="pricing"
                  className="underline underline-offset-4"
                >
                  Upgrade your plan
                </Link>{' '}
                to scroll through this design.
              </>
            )}
          </DialogDescription>
          <PrototypeFrame
            html={rendered.prototypeHtml ?? html}
            width={width}
            height={designHeight}
            device={viewport}
            onClose={onClosePrototype}
            scrollLocked={!paid}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
