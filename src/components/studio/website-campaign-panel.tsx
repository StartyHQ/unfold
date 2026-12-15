import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Globe } from 'lucide-react';
import { useEffect, useState } from 'react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useCapabilityJob } from '@/hooks/use-capability-job';
import {
  campaignCards,
  campaignMediaAttempts,
  campaignMediaInput,
  type CampaignCardId,
  type CampaignMediaKind,
} from '@/lib/campaign-media';
import {
  finishCampaignMedia,
  generateCampaignMedia,
  removeWebsiteCampaign,
  websiteCampaignQuery,
  type WebsiteCampaign,
} from '@/lib/campaign-media.functions';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { errorMessage } from '@/lib/public-error';

const ideas = {
  introduce: {
    title: 'Introduction',
    grounded:
      'Create an editorial visual that introduces one central idea from this website:',
    neutral:
      'Create a clean, abstract welcome visual that invites people to visit the website. Don’t suggest what the business offers.',
  },
  spotlight: {
    title: 'Spotlight',
    grounded:
      'Illustrate one detail in the following website excerpt. Give it a clear focal point:',
    neutral:
      'Create an abstract visual about curiosity and discovery. Keep it independent of any specific product or service.',
  },
  conversation: {
    title: 'Audience question',
    grounded:
      'Create a visual that invites a conversation about the subject of this website excerpt:',
    neutral:
      'Create a simple visual about starting a conversation. Invite people to think about what they’d like to learn without assuming an industry.',
  },
};

export function WebsiteCampaignPanel({
  board,
  viewerId,
  onBack,
  onDelete,
  refreshFailed,
  retryRefresh,
}: {
  board: WebsiteCampaign;
  viewerId: string;
  onBack?: () => void;
  onDelete: () => void;
  refreshFailed: boolean;
  retryRefresh: () => void;
}) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => removeWebsiteCampaign({ data: board.id }),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
      onDelete();
    },
  });
  const evidence = board.scan.status === 'ready' ? board.scan.evidence : [];
  return (
    <section
      aria-labelledby="campaign-prompt-heading"
      className="grid min-w-0 gap-4 rounded-2xl border p-4 motion-safe:animate-change sm:gap-5 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="campaign-prompt-heading"
            className="font-heading text-xl font-medium tracking-tight"
          >
            Post prompts
          </h2>
          <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
            <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <a
              href={board.website}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 wrap-break-word hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {new URL(board.website).hostname}
            </a>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <Button size="sm" variant="ghost" onClick={onBack}>
              Back to campaigns
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger render={<Button size="sm" variant="ghost" />}>
              Delete campaign
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this campaign?</AlertDialogTitle>
                <AlertDialogDescription>
                  Its prompts and generated posts will be removed from your
                  campaign library.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {remove.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(remove.error)}
                </p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button
                  variant="destructive"
                  loading={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  Delete campaign
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {refreshFailed && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p role="alert">Couldn’t refresh this campaign.</p>
          <Button variant="outline" size="sm" onClick={retryRefresh}>
            Retry refresh
          </Button>
        </div>
      )}
      {board.scan.status === 'reading' ? (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            Reading the website for post ideas…
          </p>
          <div className="grid items-stretch gap-3 lg:grid-cols-3">
            {campaignCards.map((card) => (
              <Skeleton className="h-48" key={card} />
            ))}
          </div>
        </>
      ) : (
        <>
          {board.scan.status === 'limited' && (
            <p
              role="status"
              className="rounded-lg border bg-muted px-3 py-2 text-sm"
            >
              <strong>Website details couldn’t be verified.</strong>{' '}
              {board.scan.reason} These prompts are neutral and make no claims
              about the business.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Edit any prompt, choose an image or a short silent video, then click
            Generate on that card. Nothing is published.
          </p>
          <div className="grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
            {campaignCards.map((key, index) => {
              const idea = ideas[key];
              const source = evidence[index] ?? evidence[0];
              const suggestion = source
                ? `${idea.grounded}\n\n“${source.excerpt}”`
                : idea.neutral;
              return (
                <PromptCard
                  key={key}
                  card={key}
                  title={idea.title}
                  suggestion={suggestion}
                  source={source?.url}
                  post={board.posts.find((post) => post.card === key)}
                  id={board.id}
                  viewerId={viewerId}
                />
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function PromptCard({
  id,
  viewerId,
  card,
  title,
  suggestion,
  source,
  post,
}: {
  id: string;
  viewerId: string;
  card: CampaignCardId;
  title: string;
  suggestion: string;
  source?: string;
  post?: WebsiteCampaign['posts'][number];
}) {
  const [edit, setEdit] = useState<string | null>(null);
  const [format, setFormat] = useState<CampaignMediaKind | null>(null);
  const client = useQueryClient();
  const prompt = edit ?? post?.prompt ?? suggestion;
  const kind = format ?? post?.kind ?? 'image';
  const queryKey = websiteCampaignQuery(viewerId, id).queryKey;
  const start = useMutation({
    mutationFn: (data: {
      id: string;
      card: CampaignCardId;
      kind: CampaignMediaKind;
      prompt: string;
    }) => generateCampaignMedia({ data }),
    onSettled: () => client.invalidateQueries({ queryKey }),
  });
  const finish = useMutation({
    mutationFn: (jobId: string) =>
      finishCampaignMedia({ data: { id, card, jobId } }),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  });
  const settle = finish.mutate;
  const jobId = post?.status === 'running' ? post.jobId : null;
  const job = useCapabilityJob(jobId);
  const terminal = job.data?.status === 'done' || job.data?.failed === true;
  useEffect(() => {
    if (jobId && terminal) settle(jobId);
  }, [jobId, terminal, settle]);
  const busy = post?.status === 'starting' || post?.status === 'running';
  const done = post?.status === 'done';
  const exhausted =
    post?.status === 'failed' && post.attempts >= campaignMediaAttempts;
  const locked = busy || done || exhausted || start.isPending;
  const submit = () => {
    const parsed = campaignMediaInput.safeParse({ id, card, kind, prompt });
    if (parsed.success) start.mutate(parsed.data);
  };
  const inputId = `${id}-${card}`;
  return (
    <article
      aria-labelledby={`${inputId}-title`}
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <h3 id={`${inputId}-title`} className="text-sm font-semibold">
        {title}
      </h3>
      <label htmlFor={inputId} className="sr-only">
        {title} prompt
      </label>
      <Textarea
        id={inputId}
        className="min-h-36 flex-1 resize-y wrap-break-word"
        maxLength={1500}
        value={prompt}
        onChange={(event) => setEdit(event.target.value)}
        readOnly={locked}
      />
      {source && (
        <a
          href={source}
          target="_blank"
          rel="noreferrer"
          className="self-start text-xs text-muted-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          Website source<span className="sr-only"> for {title}</span>
        </a>
      )}
      {done && post?.url ? (
        post.kind === 'image' ? (
          <a
            href={post.url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${title} image`}
            className="block rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
          >
            <img
              src={post.url}
              width={1024}
              height={1024}
              alt={`AI-generated campaign image: ${title}`}
              className="aspect-square w-full rounded-lg object-contain"
            />
          </a>
        ) : (
          <video
            aria-label={`AI-generated silent campaign video: ${title}`}
            src={post.url}
            controls
            muted
            playsInline
            preload="metadata"
            className="w-full rounded-lg"
          />
        )
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label={`${title} format`}
            className="flex items-center gap-1 rounded-full border p-0.5"
          >
            <Button
              size="sm"
              variant={kind === 'image' ? 'secondary' : 'ghost'}
              aria-pressed={kind === 'image'}
              disabled={locked}
              onClick={() => setFormat('image')}
            >
              Image
            </Button>
            <Button
              size="sm"
              variant={kind === 'video' ? 'secondary' : 'ghost'}
              aria-pressed={kind === 'video'}
              disabled={locked}
              onClick={() => setFormat('video')}
            >
              Video
            </Button>
          </div>
          <Button
            size="sm"
            aria-label={`Generate ${title.toLowerCase()}`}
            loading={start.isPending}
            disabled={busy || exhausted || !prompt.trim()}
            onClick={submit}
          >
            Generate
          </Button>
        </div>
      )}
      {busy && (
        <p role="status" className="text-xs text-muted-foreground">
          {terminal
            ? 'Saving the result…'
            : `Generating ${kind === 'image' ? 'image' : 'video'}… You can come back later.`}
        </p>
      )}
      {job.isError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs">
            {errorMessage(job.error)}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void job.refetch()}
          >
            Check progress
          </Button>
        </div>
      )}
      {finish.isError && jobId && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-xs">
            {errorMessage(finish.error)}
          </p>
          <Button size="sm" variant="outline" onClick={() => settle(jobId)}>
            Retry saving
          </Button>
        </div>
      )}
      {start.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage(start.error)}
        </p>
      ) : (
        post?.status === 'failed' && (
          <p role="alert" className="text-xs text-destructive">
            {exhausted
              ? 'This card has used its three attempts.'
              : 'Couldn’t generate this post. Edit the prompt or try again.'}
          </p>
        )
      )}
      {done && (
        <p className="text-xs text-muted-foreground">
          {post?.kind === 'image'
            ? 'Generated image'
            : 'Generated silent video'}
        </p>
      )}
    </article>
  );
}
