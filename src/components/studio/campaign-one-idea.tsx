import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Copy, Download, Ellipsis, Play } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { Spinner } from '@/components/ui/spinner';
import { downloadCampaignMedia } from '@/lib/campaign-download';
import {
  aspectOf,
  campaignIdeaCosts,
  formats,
  making,
  platforms,
  type IdeaKit,
} from '@/lib/campaign-ideas';
import {
  generateIdeaMedia,
  updateCampaignIdea,
  type IdeaCampaign,
} from '@/lib/campaign-ideas.functions';
import { errorMessage } from '@/lib/public-error';
import { CampaignSketch } from './campaign-sketch';

type Run = IdeaCampaign['media'][number];
export type CampaignIdeaRow = IdeaCampaign['ideas'][number];

export function CampaignIdeaVisual({
  row,
  kit,
  result,
  pending,
  controls = false,
}: {
  row: CampaignIdeaRow;
  kit: IdeaKit;
  result?: Run;
  pending?: boolean;
  controls?: boolean;
}) {
  return (
    <div className="relative size-full overflow-hidden rounded-xl">
      {result?.url ? (
        result.kind === 'video' && controls ? (
          // Campaign videos are requested as silent visual clips; never play unexpected audio.
          <video
            controls
            muted
            playsInline
            preload="metadata"
            src={result.url}
            className="size-full bg-campaign-ink object-contain"
            aria-label={row.idea.hook}
          />
        ) : result.kind === 'video' ? (
          <video
            muted
            playsInline
            preload="metadata"
            src={`${result.url}#t=0.1`}
            className="size-full bg-campaign-ink object-contain"
            aria-label={row.idea.hook}
          />
        ) : (
          <img
            src={result.url}
            width={result.width ?? 560}
            height={result.height ?? 560}
            className="size-full bg-campaign-ink object-contain"
            alt={row.idea.scene ?? row.idea.hook}
          />
        )
      ) : (
        <CampaignSketch idea={row.idea} kit={kit} index={row.position - 1} />
      )}
      {pending && (
        <span
          role="status"
          className="absolute inset-0 grid place-items-center bg-black/20"
        >
          <span className="rounded-full bg-card p-3 text-card-foreground">
            <Spinner />
            <span className="sr-only">Making post</span>
          </span>
        </span>
      )}
      {!controls && formats[row.idea.format].kind === 'video' && !pending && (
        <span className="absolute right-3 bottom-3 rounded-full bg-card p-2 text-card-foreground">
          <Play className="size-3 fill-current" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

export function CampaignOneIdea({
  campaign,
  row,
  kit,
  history,
  busy,
  refresh,
  close,
}: {
  campaign: string;
  row: CampaignIdeaRow;
  kit: IdeaKit;
  history: Run[];
  busy: boolean;
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const { idea } = row;
  const format = formats[idea.format];
  const cost = campaignIdeaCosts[format.kind];
  const [version, setVersion] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [prompt, setPrompt] = useState(idea.basePrompt);
  const complete = history.filter(
    ({ status, url }) => status === 'done' && url
  );
  const pending = history.some(making);
  const result = complete.find(({ id }) => id === version) ?? complete.at(-1);
  const generation = useMutation({
    mutationFn: () =>
      generateIdeaMedia({
        data: { id: campaign, ideaId: row.id, format: idea.format },
      }),
    onSuccess: async () => {
      setVersion(undefined);
      await refresh();
    },
  });
  const change = useMutation({
    mutationFn: (action: { prompt: string } | { dismiss: true }) =>
      updateCampaignIdea({ data: { id: campaign, ideaId: row.id, ...action } }),
    onSuccess: async (_, action) => {
      setEditing(false);
      if ('dismiss' in action) {
        close();
        const restore = async () => {
          try {
            await updateCampaignIdea({
              data: { id: campaign, ideaId: row.id, undo: true },
            });
            await refresh();
            toast.add({ title: 'Post restored', type: 'success' });
          } catch (error) {
            toast.add({
              title: 'Couldn’t restore the post',
              description: errorMessage(error),
              type: 'error',
            });
          }
        };
        const id = toast.add({
          title: 'Post deleted',
          type: 'success',
          timeout: 10_000,
          actionProps: {
            children: 'Undo',
            onClick: () => {
              toast.close(id);
              void restore();
            },
          },
        });
        await refresh();
        return;
      }
      await refresh();
      toast.add({
        title: 'Prompt saved',
        type: 'success',
      });
    },
  });
  const copy = useMutation({
    mutationFn: () =>
      navigator.clipboard.writeText(
        [idea.caption, idea.hashtags.join(' ')].filter(Boolean).join('\n\n')
      ),
    onSuccess: () => toast.add({ title: 'Caption copied', type: 'success' }),
    onError: (error) =>
      toast.add({
        title: 'Couldn’t copy caption',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  const download = useMutation({
    mutationFn: async (item: Run) => {
      if (item.url)
        await downloadCampaignMedia(
          item.url,
          item.kind,
          `${idea.platform}-v${complete.indexOf(item) + 1}`,
          item.artwork
        );
    },
  });
  const error = generation.error ?? download.error ?? change.error;
  const frames =
    idea.shots?.map(({ from, to, text }) => ({
      label: `${from}–${to} s`,
      text,
    })) ?? idea.slides?.map((text, i) => ({ label: `Slide ${i + 2}`, text }));
  return (
    <section
      className="mx-auto w-full max-w-[76rem] p-4 sm:p-7 xl:p-10"
      aria-label="One idea"
    >
      <Button
        id="campaign-detail-back"
        size="sm"
        variant="ghost"
        className="mb-4"
        onClick={close}
      >
        <ArrowLeft /> All ideas
      </Button>
      <div className="grid min-w-0 items-center gap-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] xl:gap-12">
        <div className="grid min-w-0 place-items-center">
          <div
            className="w-full max-w-full"
            style={{
              aspectRatio: aspectOf(idea.format),
              width: `min(100%, ${format.aspect === '9:16' ? 394 : 600}px)`,
            }}
          >
            <CampaignIdeaVisual
              row={{
                ...row,
                idea: pending
                  ? idea
                  : { ...idea, format: result?.artwork?.format ?? idea.format },
              }}
              kit={kit}
              result={pending ? undefined : result}
              pending={pending}
              controls
            />
          </div>
        </div>
        <div className="min-w-0 space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {platforms[idea.platform]} {format.label.toLowerCase()}
              </p>
              <Popover>
                <PopoverTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Idea sources and actions"
                    />
                  }
                >
                  <Ellipsis />
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72">
                  <h3 className="text-sm font-semibold">
                    Where this came from
                  </h3>
                  <ul className="space-y-2">
                    {idea.basedOn.map((source, index) => (
                      <li key={index} className="text-sm">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {source.excerpt}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <Dialog>
                    <DialogTrigger
                      render={
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy || pending}
                        />
                      }
                    >
                      Delete post
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Delete this post?</DialogTitle>
                        <DialogDescription>
                          It will no longer appear in this campaign.
                        </DialogDescription>
                      </DialogHeader>
                      {change.error && (
                        <p role="alert" className="text-sm text-destructive">
                          {errorMessage(change.error)}
                        </p>
                      )}
                      <Button
                        variant="destructive"
                        loading={change.isPending}
                        onClick={() => change.mutate({ dismiss: true })}
                      >
                        Delete post
                      </Button>
                    </DialogContent>
                  </Dialog>
                </PopoverContent>
              </Popover>
            </div>
            <h2 className="text-[clamp(1.4rem,2.6vw,2rem)] leading-[1.15] font-semibold tracking-tight wrap-break-word">
              {idea.because ?? idea.hook}
            </h2>
          </div>
          {frames?.length ? (
            <ol className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3">
              {frames.map(({ label, text }, i) => (
                <li key={i} className="min-w-0 text-sm">
                  <div className="aspect-[4/5] overflow-hidden rounded-lg">
                    <CampaignSketch
                      idea={idea}
                      kit={kit}
                      index={i}
                      frame={text}
                    />
                  </div>
                  <p className="mt-2 font-medium">{label}</p>
                  <p className="text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
          ) : null}
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm leading-relaxed">{idea.caption}</p>
            <Button
              variant="outline"
              size="icon"
              className="shrink-0"
              aria-label="Copy caption"
              loading={copy.isPending}
              onClick={() => copy.mutate()}
            >
              <Copy />
            </Button>
          </div>
          {complete.length > 1 && (
            <div
              className="flex flex-wrap items-center gap-2"
              aria-label="Media versions"
            >
              {complete.map((item, i) => (
                <Button
                  key={item.id}
                  size="sm"
                  variant={item.id === result?.id ? 'secondary' : 'outline'}
                  aria-pressed={item.id === result?.id}
                  onClick={() => setVersion(item.id)}
                >
                  Version {i + 1}
                </Button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {result && (
              <Button
                size="lg"
                loading={download.isPending}
                onClick={() => download.mutate(result)}
              >
                <Download /> Download
                {result.artwork?.format === 'document'
                  ? ' PDF'
                  : result.artwork?.format === 'carousel'
                    ? ' ZIP'
                    : ''}
              </Button>
            )}
            {history.length < 3 && (
              <Button
                size="lg"
                variant={result ? 'outline' : 'default'}
                className={result ? undefined : 'flex-1'}
                disabled={busy || pending}
                loading={generation.isPending || pending}
                onClick={() => generation.mutate()}
              >
                {pending
                  ? 'Making post'
                  : `${result ? 'Make again' : `Make ${format.kind}`} · ${cost} ${cost === 1 ? 'credit' : 'credits'}`}
              </Button>
            )}
            <Dialog open={editing} onOpenChange={setEditing}>
              <DialogTrigger
                render={
                  <Button
                    variant="outline"
                    size="lg"
                    disabled={busy || pending}
                  />
                }
                onClick={() => setPrompt(idea.basePrompt)}
              >
                Edit prompt
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit prompt</DialogTitle>
                  <DialogDescription>
                    Changes apply to the next version.
                  </DialogDescription>
                </DialogHeader>
                <Textarea
                  aria-label="Visual prompt"
                  maxLength={1800}
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  className="min-h-32"
                />
                {change.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {errorMessage(change.error)}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <DialogClose
                    render={<Button variant="ghost" />}
                    disabled={change.isPending}
                  >
                    Cancel
                  </DialogClose>
                  <Button
                    loading={change.isPending}
                    disabled={!prompt.trim()}
                    onClick={() => change.mutate({ prompt: prompt.trim() })}
                  >
                    Save prompt
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(error)}
            </p>
          )}
          {history.at(-1)?.status === 'failed' && (
            <p role="status" className="text-sm text-muted-foreground">
              The last version couldn’t be made. Its credits were returned.
            </p>
          )}
          {history.length >= 3 && !pending && (
            <p className="text-sm text-muted-foreground">
              This idea has used its three attempts.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
