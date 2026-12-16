import { useMutation } from '@tanstack/react-query';
import { Copy, Download, Pencil, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useCapabilityJob } from '@/hooks/use-capability-job';
import { downloadCampaignMedia } from '@/lib/campaign-download';
import {
  campaignIdeaCosts,
  formats,
  platforms,
  styledPrompt,
  type IdeaKit,
} from '@/lib/campaign-ideas';
import {
  finishIdeaMedia,
  generateIdeaMedia,
  updateCampaignIdea,
  type IdeaCampaign,
} from '@/lib/campaign-ideas.functions';
import { errorMessage } from '@/lib/public-error';

type Run = IdeaCampaign['media'][number];
type IdeaRow = IdeaCampaign['ideas'][number];

export function CampaignMediaWatcher({
  run,
  refresh,
}: {
  run: Run;
  refresh: () => void;
}) {
  const job = useCapabilityJob(run.jobId);
  const status = job.data?.status;
  useEffect(() => {
    if (!status || status === 'pending') return;
    let ignore = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      void finishIdeaMedia({ data: run.id })
        .then(() => {
          if (!ignore) refresh();
        })
        .catch(() => {
          if (!ignore) timer = setTimeout(finish, 5000);
        });
    };
    finish();
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [status, run.id, refresh]);
  return null;
}

function PlaceholderText({ text }: { text: string }) {
  return text.split(/(\[[^\]\n]{1,60}\])/g).map((part, index) =>
    part.startsWith('[') && part.endsWith(']') ? (
      <mark
        key={index}
        className="rounded-sm bg-accent px-0.5 text-accent-foreground"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function CampaignIdeaCard({
  campaign,
  row,
  kit,
  history,
  busy,
  refresh,
}: {
  campaign: string;
  row: IdeaRow;
  kit: IdeaKit;
  history: Run[];
  busy: boolean;
  refresh: () => void;
}) {
  const { idea } = row;
  const format = formats[idea.format];
  const cost = campaignIdeaCosts[format.kind];
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [prompt, setPrompt] = useState(idea.basePrompt);
  const completed = history.filter(
    (entry) => entry.status === 'done' && entry.url
  );
  const latest = history.at(-1);
  const pending = latest?.status === 'starting' || latest?.status === 'running';
  const result =
    completed.find((entry) => entry.id === selected) ?? completed.at(-1);
  const version = result ? completed.indexOf(result) : -1;
  const generation = useMutation({
    mutationFn: () =>
      generateIdeaMedia({
        data: { id: campaign, ideaId: row.id, format: idea.format },
      }),
    onSuccess: () => {
      setSelected(null);
      refresh();
    },
  });
  const change = useMutation({
    mutationFn: (action: { prompt: string } | { dismiss: true }) =>
      updateCampaignIdea({ data: { id: campaign, ideaId: row.id, ...action } }),
    onSuccess: () => {
      setEditing(false);
      refresh();
    },
  });
  const download = useMutation({
    mutationFn: async (asset: Run) => {
      if (!asset.url) return;
      await downloadCampaignMedia(
        asset.url,
        asset.kind,
        `${idea.platform}-idea-${row.position}-v${version + 1}`,
        asset.artwork
      );
    },
  });
  const clipboard = useMutation({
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
  const error = change.error ?? generation.error ?? download.error;
  const attemptsUsed = history.length;
  const canStart = attemptsUsed < 3 && !pending;
  const exportLabel =
    result?.artwork?.format === 'document'
      ? 'PDF'
      : result?.artwork?.format === 'carousel'
        ? 'ZIP'
        : '';
  const promptLabel = `${format.kind === 'image' ? 'Image' : 'Video'} prompt`;
  return (
    <article
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3"
      aria-labelledby={`idea-${row.id}`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
        <span className="rounded-sm bg-secondary px-2 py-1 font-medium text-secondary-foreground">
          {platforms[idea.platform]}
        </span>
        <span className="text-muted-foreground">
          {format.label} ·{' '}
          {idea.slides ? `${idea.slides.length + 1} slides` : format.aspect}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          className="ml-auto"
          aria-label={`Dismiss idea ${row.position}`}
          title="Dismiss idea"
          disabled={busy || pending}
          loading={change.isPending && !editing}
          onClick={() => change.mutate({ dismiss: true })}
        >
          <X />
        </Button>
      </div>
      {result?.url && result.kind === 'image' ? (
        <img
          alt={idea.hook}
          src={result.url}
          width={result.width ?? 1024}
          height={result.height ?? 1024}
          loading="lazy"
          className="aspect-video w-full rounded-md bg-muted object-contain"
        />
      ) : result?.url && result.kind === 'video' ? (
        <video
          src={result.url}
          aria-label={idea.hook}
          controls
          playsInline
          muted
          preload="metadata"
          className="aspect-video w-full rounded-md bg-muted object-contain"
        />
      ) : (
        <div className="grid aspect-video w-full place-items-center rounded-md border border-dashed bg-background px-3 text-center text-sm text-muted-foreground">
          {pending ? (
            <span className="flex items-center gap-2" role="status">
              <Spinner />
              {format.kind === 'video'
                ? 'Making video · a few minutes'
                : 'Making image · about a minute'}
            </span>
          ) : (
            <span>
              {format.kind === 'video'
                ? 'Video'
                : idea.slides
                  ? 'Cover image'
                  : 'Image'}{' '}
              not made yet
            </span>
          )}
        </div>
      )}
      {pending && result && (
        <p
          role="status"
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Spinner /> Making a new version
        </p>
      )}
      {completed.length > 1 && (
        <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Button
            size="sm"
            variant="ghost"
            disabled={version < 1}
            onClick={() => setSelected(completed[version - 1]?.id ?? null)}
          >
            Previous
          </Button>
          <span>
            Version {version + 1} of {completed.length}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={version >= completed.length - 1}
            onClick={() => setSelected(completed[version + 1]?.id ?? null)}
          >
            Next
          </Button>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground">Idea {row.position}</p>
        <h2
          id={`idea-${row.id}`}
          className="font-heading text-base leading-snug font-semibold wrap-break-word"
        >
          <PlaceholderText text={idea.hook} />
        </h2>
        <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
          <PlaceholderText text={idea.caption} />
        </p>
        {idea.hashtags.length > 0 && (
          <p className="text-xs wrap-break-word text-muted-foreground">
            {idea.hashtags.join(' ')}
          </p>
        )}
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">
          Sources ({idea.basedOn.length})
        </summary>
        <ul className="mt-2 space-y-2">
          {idea.basedOn.map(({ url, excerpt, fromWeb }) => (
            <li key={`${url}:${excerpt}`} className="wrap-break-word">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                {excerpt}
              </a>
              {fromWeb && ' (from the web)'}
            </li>
          ))}
        </ul>
      </details>
      {idea.slides?.length ? (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            Slide outline
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Cover</li>
            {idea.slides.map((slide, index) => (
              <li key={index}>
                <PlaceholderText text={slide} />
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <div className="mt-auto border-t pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">{promptLabel}</span>
          <Dialog
            open={editing}
            onOpenChange={(open) => {
              setEditing(open);
              if (open) {
                setPrompt(idea.basePrompt);
                change.reset();
              }
            }}
          >
            <DialogTrigger
              render={
                <Button size="sm" variant="ghost" disabled={busy || pending} />
              }
            >
              <Pencil /> Edit
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Edit {promptLabel.toLowerCase()}</DialogTitle>
                <DialogDescription>
                  Editing is free. Unfold uses this prompt when you make new
                  media.
                </DialogDescription>
              </DialogHeader>
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (prompt.trim()) change.mutate({ prompt });
                }}
              >
                <Textarea
                  aria-label={promptLabel}
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  required
                  maxLength={1800}
                  className="max-h-60"
                />
                {change.error && (
                  <p role="alert" className="text-destructive">
                    {errorMessage(change.error)}
                  </p>
                )}
                <Button
                  type="submit"
                  loading={change.isPending}
                  disabled={!prompt.trim()}
                >
                  Save prompt
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            View prompt
          </summary>
          <p className="mt-2 leading-relaxed wrap-break-word whitespace-pre-wrap">
            <PlaceholderText text={styledPrompt(idea.basePrompt, kit)} />
          </p>
        </details>
        {!kit.colors.length && !kit.logo && (
          <p className="mt-2 text-xs text-muted-foreground">
            Add a palette and logo in Brand kit.
          </p>
        )}
      </div>
      {latest?.status === 'failed' && (
        <p role="status" className="text-xs text-destructive">
          Couldn’t make this {latest.kind}. Its credits were returned.
        </p>
      )}
      {error && !editing && (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage(error)}
        </p>
      )}
      {!canStart && !pending && (
        <p className="text-xs text-muted-foreground">
          All three generations used.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {result && (
          <Button
            size="sm"
            variant={canStart ? 'outline' : 'default'}
            loading={download.isPending}
            onClick={() => download.mutate(result)}
          >
            <Download /> Download{exportLabel && ` ${exportLabel}`}
          </Button>
        )}
        {(canStart || pending) && (
          <Button
            size="sm"
            disabled={busy || pending}
            loading={generation.isPending || pending}
            onClick={() => generation.mutate()}
          >
            {pending
              ? 'Generating'
              : `${attemptsUsed ? 'Try again' : `Generate ${format.kind}`} · ${cost} ${cost === 1 ? 'credit' : 'credits'}`}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          loading={clipboard.isPending}
          onClick={() => clipboard.mutate()}
        >
          <Copy /> Copy caption
        </Button>
      </div>
    </article>
  );
}
