import { useQuery } from '@tanstack/react-query';
import { createFileRoute, notFound } from '@tanstack/react-router';
import { z } from 'zod';
import { CampaignWorkspace } from '@/components/studio/campaign-workspace';
import { Skeleton } from '@/components/ui/skeleton';
import { campaignQuery } from '@/lib/campaigns.functions';

export const Route = createFileRoute('/studio/campaigns/$campaignId')({
  loader: async ({ context, params }) => {
    if (!context.viewer || !z.uuid().safeParse(params.campaignId).success)
      throw notFound();
    const row = await context.queryClient.query({
      ...campaignQuery(context.viewer.id, params.campaignId),
      staleTime: (query) => (query.state.isInvalidated ? 0 : 'static'),
    });
    if (!row) throw notFound();
    return { title: row.kit.name };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? 'Campaign brand kit'} | Unfold` },
      {
        name: 'description',
        content:
          'Review and edit the logo, colours, fonts, photos, voice and source details for this campaign in your private Unfold workspace.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  pendingComponent: () => (
    <main
      aria-label="Opening campaign"
      aria-busy="true"
      className="grid content-start gap-4 p-4"
    >
      <Skeleton className="h-10 w-full" />
      <div className="grid items-stretch gap-4 md:grid-cols-[minmax(250px,28%)_minmax(0,1fr)]">
        <Skeleton className="h-52" />
        <Skeleton className="h-72" />
      </div>
    </main>
  ),
  component: CampaignRoute,
});

function CampaignRoute() {
  const { viewer } = Route.useRouteContext();
  const { campaignId } = Route.useParams();
  const query = useQuery(campaignQuery(viewer!.id, campaignId));
  if (!query.data) return null;
  return (
    <CampaignWorkspace
      key={`${campaignId}:${query.data.revision}`}
      row={query.data}
      viewerId={viewer!.id}
      refreshFailed={query.isError}
      retryRefresh={() => void query.refetch()}
    />
  );
}
