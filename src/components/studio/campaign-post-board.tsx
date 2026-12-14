import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { BrandScan } from '@/lib/brand-kit';
import type { CampaignPostBoard } from '@/lib/campaign-posts';
import {
  approveCampaignPosts,
  campaignQuery,
  campaignsQuery,
} from '@/lib/campaigns.functions';
import { errorMessage } from '@/lib/public-error';

export function CampaignPostBoardPanel({
  board,
  scan,
  id,
  viewerId,
  refreshFailed,
  retryRefresh,
}: {
  board: CampaignPostBoard;
  scan: BrandScan | null;
  id: string;
  viewerId: string;
  refreshFailed: boolean;
  retryRefresh: () => void;
}) {
  const client = useQueryClient();
  const refresh = () =>
    client.invalidateQueries({
      queryKey: campaignQuery(viewerId, id).queryKey,
    });
  const write = useMutation({
    mutationFn: (data: { promptId: string; retry: boolean }) =>
      approveCampaignPosts({ data: { id, ...data } }),
    onSettled: async () => {
      await refresh();
      void client.invalidateQueries({
        queryKey: campaignsQuery(viewerId).queryKey,
      });
    },
  });
  return (
    <section
      aria-labelledby="post-board-heading"
      className="flex min-w-0 flex-1 flex-col md:overflow-y-auto"
    >
      <div className="mx-auto grid w-full max-w-4xl gap-6 px-4 py-7 sm:px-8 sm:py-10">
        <div>
          <h2
            id="post-board-heading"
            className="font-display text-2xl font-medium tracking-tight sm:text-3xl"
          >
            {board.status === 'done' ? 'Draft posts' : 'Post prompt'}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {board.status === 'done'
              ? 'Three drafts to review. Nothing has been published.'
              : 'Unfold won’t write posts until you approve the prompt.'}
          </p>
        </div>
        {refreshFailed && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <p role="alert">Couldn’t refresh this campaign.</p>
            <Button variant="outline" size="sm" onClick={retryRefresh}>
              Refresh board
            </Button>
          </div>
        )}
        {board.status === 'preparing' ? (
          <div className="grid gap-3 rounded-2xl border bg-card p-5 sm:p-6">
            <p role="status" className="text-sm font-medium">
              Reading your website and preparing the prompt…
            </p>
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : board.status === 'done' ? (
          <>
            <ol className="divide-y rounded-2xl border bg-card">
              {board.posts.map((post) => (
                <li key={post.title} className="grid min-w-0 gap-2 p-5 sm:p-6">
                  <h3 className="font-heading text-base font-medium">
                    {post.title}
                  </h3>
                  <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
                    {post.caption}
                  </p>
                </li>
              ))}
            </ol>
            <details className="rounded-xl border bg-card p-4 text-sm">
              <summary className="cursor-pointer font-medium">
                Approved prompt
              </summary>
              <p className="mt-3 leading-relaxed wrap-break-word whitespace-pre-wrap">
                {board.proposal.prompt}
              </p>
            </details>
          </>
        ) : (
          <div className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6">
            <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
              {board.proposal.prompt}
            </p>
            {!board.proposal.grounded && (
              <p className="border-t pt-4 text-sm text-muted-foreground">
                {scan?.error ??
                  'Unfold couldn’t verify what the business offers from the website.'}
              </p>
            )}
            <div className="grid justify-items-start gap-2 border-t pt-4">
              {write.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(write.error)}
                </p>
              )}
              {board.status === 'writing' ? (
                <p role="status" className="text-sm font-medium">
                  Writing three draft posts…
                </p>
              ) : board.status === 'failed' ? (
                <>
                  <p role="alert" className="text-sm text-destructive">
                    {board.error}
                  </p>
                  {board.retry && (
                    <Button
                      size="lg"
                      loading={write.isPending}
                      onClick={() =>
                        write.mutate({
                          promptId: board.proposal.id,
                          retry: true,
                        })
                      }
                    >
                      Retry writing posts
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  size="lg"
                  loading={write.isPending}
                  onClick={() =>
                    write.mutate({ promptId: board.proposal.id, retry: false })
                  }
                >
                  {write.isPending
                    ? 'Writing draft posts…'
                    : 'Approve and generate posts'}
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                Drafts only. Nothing is posted to social media.
              </p>
            </div>
          </div>
        )}
      </div>
      <footer className="mx-auto mt-auto w-full max-w-4xl px-4 pb-5 sm:px-8">
        <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
      </footer>
    </section>
  );
}
