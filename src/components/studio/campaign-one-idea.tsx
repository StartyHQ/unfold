import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { cn } from 'cn';
import { Reveal } from '@/components/reveal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  downloadCampaignMedia,
  downloadPlatformImage,
} from '@/lib/campaign-download';
import {
  campaignIdeaCosts,
  formats,
  making,
  originalDraft,
  platformDraftInput,
  platformMediaFormat,
  platforms,
  platformSize,
  type Platform,
  type PlatformDraft,
} from '@/lib/campaign-ideas';
import {
  generateIdeaMedia,
  saveCampaignPlatformDraft,
  updateCampaignIdea,
} from '@/lib/campaign-ideas.functions';
import {
  readyPlatformMedia,
  type CampaignIdeaRow,
  type CampaignRun,
} from '@/lib/campaign-platform-media';
import { errorMessage } from '@/lib/public-error';
import { CampaignInstagramPublish } from './campaign-instagram-publish';
import { CampaignPlatformLogo } from './campaign-platform-logo';
import { CampaignPlatformPreview } from './campaign-platform-preview';

type Props = {
  campaign: string;
  viewerId: string;
  row: CampaignIdeaRow;
  brand: string;
  history: CampaignRun[];
  choices: Platform[];
  platform: Platform;
  select: (platform: Platform) => void;
  busy: boolean;
  refresh: () => Promise<void>;
  close: () => void;
};

export function CampaignOneIdea({
  campaign,
  viewerId,
  row,
  brand,
  history,
  choices,
  platform,
  select,
  busy,
  refresh,
  close,
}: Props) {
  const { idea } = row;
  const [modal, setModal] = useState<'prompt' | 'delete' | 'sources'>();
  const [prompt, setPrompt] = useState(idea.basePrompt);
  const [version, setVersion] = useState<string>();
  const [edits, setEdits] = useState<Partial<Record<Platform, PlatformDraft>>>(
    {}
  );
  const [manual, setManual] = useState<Partial<Record<Platform, boolean>>>({});
  const saved = row.platformDrafts[platform] ?? originalDraft(idea, platform);
  const draftQuery = useQuery({
    queryKey: ['campaign-platform-draft', viewerId, campaign, row.id, platform],
    queryFn: async () => {
      const value = await saveCampaignPlatformDraft({
        data: { id: campaign, ideaId: row.id, platform },
      });
      void refresh().catch(() => {});
      return value;
    },
    enabled: !saved && !manual[platform],
    staleTime: Infinity,
    retry: false,
  });
  const source = saved ?? draftQuery.data;
  const draft = edits[platform] ?? source ?? { caption: '', artworkText: '' };
  const dirty = edits[platform] !== undefined;
  const name = platforms[platform];
  const maxLength = platform === 'x' ? 280 : 2200;
  const ready = readyPlatformMedia(history, platform);
  const result = ready.find(({ id }) => id === version) ?? ready.at(-1);
  const format = platformMediaFormat(idea, platform);
  const { kind } = formats[format];
  const cost = campaignIdeaCosts[kind];
  const pending = history.some(making);
  const attempts = history.filter((run) => run.kind === kind).length;
  const save = useMutation({
    mutationFn: ({ target, edit }: { target: Platform; edit: PlatformDraft }) =>
      saveCampaignPlatformDraft({
        data: { id: campaign, ideaId: row.id, platform: target, edit },
      }),
    onSuccess: async (_, { target, edit }) => {
      await refresh();
      setEdits((current) =>
        current[target] === edit ? { ...current, [target]: undefined } : current
      );
      toast.add({ title: 'Draft saved', type: 'success' });
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t save the draft',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const generate = useMutation({
    mutationFn: () =>
      generateIdeaMedia({
        data: { id: campaign, ideaId: row.id, format, platform },
      }),
    onSuccess: async () => {
      setVersion(undefined);
      await refresh();
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t make this post',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const change = useMutation({
    mutationFn: (change: { prompt: string } | { dismiss: true }) =>
      updateCampaignIdea({ data: { id: campaign, ideaId: row.id, ...change } }),
    onSuccess: async (_, change) => {
      setModal(undefined);
      if ('dismiss' in change) {
        close();
        const id = toast.add({
          title: 'Post deleted',
          timeout: 10_000,
          actionProps: {
            children: 'Undo',
            onClick: () => {
              toast.close(id);
              void updateCampaignIdea({
                data: { id: campaign, ideaId: row.id, undo: true },
              })
                .then(refresh)
                .then(() =>
                  toast.add({ title: 'Post restored', type: 'success' })
                )
                .catch((error: unknown) =>
                  toast.add({
                    title: 'Couldn’t restore the post',
                    description: errorMessage(error),
                    type: 'error',
                  })
                );
            },
          },
        });
      } else toast.add({ title: 'Prompt saved', type: 'success' });
      await refresh();
    },
  });
  const download = useMutation({
    mutationFn: async (item: CampaignRun) => {
      if (!item.url) return;
      if (item.kind === 'video')
        await downloadCampaignMedia(
          item.url,
          item.kind,
          `unfold-${platform}`,
          null
        );
      else
        await downloadPlatformImage(
          item.url,
          platform,
          draft.artworkText,
          !item.artwork?.cleanImage
        );
    },
    onSuccess: () => toast.add({ title: 'Download started', type: 'success' }),
    onError: (error) =>
      toast.add({
        title: 'Couldn’t download this post',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(draft.caption),
    onSuccess: () => toast.add({ title: 'Caption copied', type: 'success' }),
    onError: (error) =>
      toast.add({
        title: 'Couldn’t copy the caption',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const originalSet = readyPlatformMedia(history, idea.platform).findLast(
    (item) =>
      Boolean(
        item.artwork?.slides?.length &&
        ['document', 'carousel'].includes(item.artwork.format)
      )
  );
  const original = useMutation({
    mutationFn: async () => {
      if (originalSet?.url)
        await downloadCampaignMedia(
          originalSet.url,
          originalSet.kind,
          `unfold-${idea.platform}-original`,
          originalSet.artwork
        );
    },
    onError: (error) =>
      toast.add({
        title: 'Couldn’t download the original',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const waiting = !source && draftQuery.isFetching && !manual[platform];
  const [width, height] = platformSize[platform];
  const makeLabel = `Make the ${kind === 'image' ? 'picture' : 'video'}, ${cost} ${cost === 1 ? 'credit' : 'credits'}`;
  return (
    <main className="campaign-workbench calm-ui grid min-h-dvh items-stretch md:grid-cols-[minmax(0,1.175fr)_minmax(0,1fr)]">
      <section
        aria-label={`${name} preview`}
        className="relative isolate grid min-w-0 place-items-center overflow-hidden bg-muted px-5 pt-16 pb-6 md:min-h-dvh md:px-8 md:py-14"
      >
        {result?.kind === 'image' && result.url && (
          <img
            src={result.url}
            width={result.width ?? width}
            height={result.height ?? height}
            alt=""
            className="pointer-events-none absolute inset-0 -z-10 size-full scale-110 object-cover opacity-35 blur-3xl"
          />
        )}
        <div className="absolute inset-x-3 top-2 z-10 flex items-center justify-between sm:inset-x-6 sm:top-4">
          <Button
            id="campaign-detail-back"
            size="icon-xl"
            variant="ghost"
            aria-label="Back to campaign posts"
            onClick={() => {
              if (Object.values(edits).some(Boolean)) {
                toast.add({
                  title: 'Save or discard your caption edits before leaving',
                  type: 'error',
                });
                return;
              }
              close();
            }}
          >
            <ArrowLeft />
          </Button>
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  size="icon-xl"
                  variant="ghost"
                  aria-label="More post actions"
                />
              }
            >
              <Ellipsis />
            </PopoverTrigger>
            <PopoverContent align="end" className="grid w-64 gap-1">
              {result && attempts < 3 && (
                <Button
                  className="justify-start"
                  variant="ghost"
                  disabled={busy || pending}
                  loading={generate.isPending}
                  onClick={() => generate.mutate()}
                >
                  New {kind === 'image' ? 'picture' : 'video'}, {cost}{' '}
                  {cost === 1 ? 'credit' : 'credits'}
                </Button>
              )}
              <Button
                className="justify-start"
                variant="ghost"
                disabled={busy || pending}
                onClick={() => {
                  setPrompt(idea.basePrompt);
                  setModal('prompt');
                }}
              >
                Change the {kind === 'image' ? 'picture' : 'video'}
              </Button>
              <Button
                className="justify-start"
                variant="ghost"
                onClick={() => setModal('sources')}
              >
                Where this came from
              </Button>
              {originalSet && (
                <Button
                  className="justify-start"
                  variant="ghost"
                  loading={original.isPending}
                  onClick={() => original.mutate()}
                >
                  Download original{' '}
                  {originalSet.artwork?.format === 'document'
                    ? 'PDF'
                    : 'carousel'}
                </Button>
              )}
              {ready.length > 1 &&
                ready.map((item, i) => (
                  <Button
                    key={item.id}
                    className="justify-start"
                    variant="ghost"
                    aria-pressed={result?.id === item.id}
                    onClick={() => setVersion(item.id)}
                  >
                    Media version {i + 1}
                  </Button>
                ))}
              <Button
                className="justify-start text-destructive"
                variant="ghost"
                disabled={busy || pending}
                onClick={() => setModal('delete')}
              >
                Delete post
              </Button>
            </PopoverContent>
          </Popover>
        </div>
        <Reveal className="w-full">
          <div
            className="mx-auto w-full"
            style={{
              maxWidth: `min(${platform === 'instagram' ? 410 : platform === 'tiktok' ? 370 : 580}px, max(225px, (100svh - ${platform === 'tiktok' ? 116 : 250}px) * ${width / height}))`,
            }}
          >
            <CampaignPlatformPreview
              key={`${platform}-${result?.id ?? 'idea'}`}
              platform={platform}
              result={result}
              title={idea.hook}
              brand={brand}
              draft={draft}
              pending={pending}
              detail
            />
          </div>
        </Reveal>
      </section>
      <section className="flex min-w-0 flex-col justify-center gap-5 px-5 py-7 sm:px-9 lg:gap-7 lg:px-[9%]">
        <h1 className="calm-heading min-w-0 wrap-break-word">Send it out</h1>
        <div
          aria-label="Post platform"
          className="flex items-start gap-2 overflow-x-auto px-1 py-2 sm:justify-between"
        >
          {choices.map((choice) => (
            <div
              key={choice}
              className="flex min-w-14 flex-col items-center gap-1.5"
            >
              <Button
                size="icon-xl"
                variant="secondary"
                className={cn(
                  'rounded-full',
                  choice === platform &&
                    'ring-2 ring-ring ring-offset-2 ring-offset-background'
                )}
                aria-label={platforms[choice]}
                aria-pressed={choice === platform}
                onClick={() => select(choice)}
              >
                <CampaignPlatformLogo
                  platform={choice}
                  decorative
                  className={cn('size-7', choice !== platform && 'opacity-40')}
                />
              </Button>
              <span className="text-xs">{platforms[choice]}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <Textarea
            aria-label={`${name} caption`}
            placeholder={
              waiting
                ? `Writing the ${name} caption…`
                : `Write a caption for ${name}`
            }
            className="min-h-24 resize-y rounded-2xl border-transparent bg-muted p-4 md:min-h-32"
            maxLength={Math.max(maxLength, source?.caption.length ?? 0)}
            value={draft.caption}
            disabled={waiting}
            onChange={(event) => {
              const caption = event.target.value;
              setEdits({ ...edits, [platform]: { ...draft, caption } });
            }}
          />
          {!source && draftQuery.isError && !manual[platform] && (
            <div
              className="flex flex-wrap items-center gap-2 text-sm"
              role="alert"
            >
              <span>{errorMessage(draftQuery.error)}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void draftQuery.refetch()}
              >
                Try again
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setManual({ ...manual, [platform]: true })}
              >
                Write my own
              </Button>
            </div>
          )}
          {platform !== 'x' && result?.artwork?.cleanImage && (
            <Input
              aria-label="Words on the picture"
              placeholder="Words on the picture"
              maxLength={80}
              value={draft.artworkText}
              disabled={waiting}
              onChange={(event) =>
                setEdits({
                  ...edits,
                  [platform]: { ...draft, artworkText: event.target.value },
                })
              }
            />
          )}
          {(dirty || Object.values(edits).some(Boolean)) && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {dirty ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={save.isPending}
                    disabled={
                      !platformDraftInput.safeParse(draft).success ||
                      draft.caption.trim().length > maxLength
                    }
                    onClick={() =>
                      save.mutate({ target: platform, edit: draft })
                    }
                  >
                    Save draft
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={save.isPending}
                    onClick={() =>
                      setEdits({ ...edits, [platform]: undefined })
                    }
                  >
                    Discard edits
                  </Button>
                </>
              ) : (
                <span>Another platform has unsaved edits.</span>
              )}
            </div>
          )}
        </div>
        <div className="grid gap-1">
          {result ? (
            <Button
              size="xl"
              className="w-full"
              loading={download.isPending}
              onClick={() => download.mutate(result)}
            >
              Download for {name}
            </Button>
          ) : attempts < 3 || pending ? (
            <Button
              size="xl"
              className="w-full"
              disabled={busy || pending}
              loading={generate.isPending || pending}
              onClick={() => generate.mutate()}
            >
              {pending ? 'Making post' : makeLabel}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              This post has reached its limit for new{' '}
              {kind === 'image' ? 'pictures' : 'videos'}.
            </p>
          )}
          <Button
            size="xl"
            variant="ghost"
            className="w-full"
            disabled={!draft.caption.trim()}
            loading={copy.isPending}
            onClick={() => copy.mutate()}
          >
            Copy caption
          </Button>
          {platform === 'instagram' && result && (
            <CampaignInstagramPublish
              key={`${row.id}-${result.id}`}
              campaign={campaign}
              idea={row.id}
              viewerId={viewerId}
              media={result}
              draft={draft}
              dirty={dirty}
            />
          )}
        </div>
      </section>
      <Dialog
        open={Boolean(modal)}
        onOpenChange={(open) => {
          if (!open) setModal(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modal === 'prompt'
                ? 'Change the creative direction'
                : modal === 'sources'
                  ? 'Where this came from'
                  : 'Delete this post?'}
            </DialogTitle>
            <DialogDescription>
              {modal === 'prompt'
                ? 'Changes apply to the next picture or video you make.'
                : modal === 'sources'
                  ? 'Public sources behind this campaign idea.'
                  : 'This removes the post from every platform view in this campaign.'}
            </DialogDescription>
          </DialogHeader>
          {modal === 'sources' ? (
            <ul className="space-y-2">
              {idea.basedOn.map((source, i) => (
                <li key={i}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm underline underline-offset-3"
                  >
                    {source.excerpt}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <>
              {modal === 'prompt' && (
                <Textarea
                  aria-label="Visual prompt"
                  value={prompt}
                  maxLength={1800}
                  onChange={(event) => setPrompt(event.target.value)}
                />
              )}
              {change.error && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(change.error)}
                </p>
              )}
              <Button
                variant={modal === 'delete' ? 'destructive' : 'default'}
                loading={change.isPending}
                disabled={modal === 'prompt' && !prompt.trim()}
                onClick={() =>
                  change.mutate(
                    modal === 'delete'
                      ? { dismiss: true }
                      : { prompt: prompt.trim() }
                  )
                }
              >
                {modal === 'delete' ? 'Delete post' : 'Save prompt'}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
