import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { z } from 'zod';
import { CampaignWorkspace } from '@/components/studio/campaign-workspace';
import { CampaignIdeaWorkspace } from '@/components/studio/campaign-idea-workspace';
import { CampaignV2Workspace } from '@/components/studio/campaign-v2-workspace';
import { ProjectMenu } from '@/components/studio/project-menu';
import { WebsiteCampaignPanel } from '@/components/studio/website-campaign-panel';
import { AccountButton } from '@/components/studio/account-button';
import { PrivacyChoices } from '@/components/privacy-choices';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { websiteCampaignQuery } from '@/lib/campaign-media.functions';
import { ideaCampaignQuery } from '@/lib/campaign-ideas.functions';
import { platformIds, type Platform } from '@/lib/campaign-ideas';
import { campaignQuery } from '@/lib/campaigns.functions';

export const Route = createFileRoute('/studio/campaigns/$campaignId')({
  validateSearch: (
    search
  ): {
    view?: 'business';
    idea?: string;
    platform?: Platform;
    filter?: Platform;
  } => ({
    view: search.view === 'business' ? 'business' : undefined,
    idea: z.uuid().safeParse(search.idea).data,
    platform: z.enum(platformIds).safeParse(search.platform).data,
    filter: z.enum(platformIds).safeParse(search.filter).data,
  }),
  loader: async ({ context, params }) => {
    if (!context.viewer || !z.uuid().safeParse(params.campaignId).success)
      throw notFound();
    const ideas = await context.queryClient.query({
      ...ideaCampaignQuery(context.viewer.id, params.campaignId),
      staleTime: (query) => (query.state.isInvalidated ? 0 : 'static'),
    });
    if (ideas)
      return {
        title:
          ideas.title ||
          ideas.board.kit.name ||
          new URL(ideas.website).hostname,
        type:
          ideas.board.version === 2
            ? ('ideas-v2' as const)
            : ('ideas' as const),
      };
    const site = await context.queryClient.query({
      ...websiteCampaignQuery(context.viewer.id, params.campaignId),
      staleTime: (query) => (query.state.isInvalidated ? 0 : 'static'),
    });
    if (site)
      return {
        title: site.title || new URL(site.website).hostname,
        type: 'website' as const,
      };
    const row = await context.queryClient.query({
      ...campaignQuery(context.viewer.id, params.campaignId),
      staleTime: (query) => (query.state.isInvalidated ? 0 : 'static'),
    });
    if (!row) throw notFound();
    return { title: row.title || row.kit.name, type: 'legacy' as const };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title ?? 'Campaign board'} | Unfold` },
      {
        name: 'description',
        content:
          'Review source-backed social post ideas and generate images or videos in your private campaign.',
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
      <h1 className="sr-only">Opening campaign</h1>
      <Skeleton className="h-10 w-full" />
      <div className="mx-auto grid w-full max-w-6xl items-stretch gap-3 sm:grid-cols-3">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    </main>
  ),
  component: CampaignRoute,
});

function CampaignRoute() {
  const { type, title } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const { campaignId } = Route.useParams();
  const { view, idea, platform, filter } = Route.useSearch();
  if (type === 'ideas-v2' && viewer)
    return (
      <CampaignV2Workspace
        key={campaignId}
        id={campaignId}
        viewerId={viewer.id}
        title={title}
        view={view}
        focused={idea}
        platform={platform}
        filter={filter}
      />
    );
  if (type === 'ideas' && viewer)
    return (
      <CampaignIdeaWorkspace
        key={campaignId}
        id={campaignId}
        viewerId={viewer.id}
        title={title}
      />
    );
  return type === 'website' ? (
    <SavedCampaign title={title} />
  ) : (
    <LegacyCampaign />
  );
}

function SavedCampaign({ title }: { title: string }) {
  const { viewer } = Route.useRouteContext();
  const { campaignId } = Route.useParams();
  const navigate = Route.useNavigate();
  const query = useQuery(websiteCampaignQuery(viewer!.id, campaignId));
  return (
    <main className="flex min-h-dvh min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
        <Link
          to="/studio/campaigns"
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          Back to Campaigns
        </Link>
        <div className="min-w-0 flex-1">
          <ProjectMenu
            project={{ id: campaignId, kind: 'website' }}
            title={query.data?.title || title}
            viewerId={viewer!.id}
            header
          />
        </div>
        <div className="max-w-28 sm:max-w-44">
          <AccountButton settingsTo="/settings" />
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        {query.data ? (
          <WebsiteCampaignPanel
            board={query.data}
            viewerId={viewer!.id}
            refreshFailed={query.isError}
            retryRefresh={() => void query.refetch()}
            onDelete={() =>
              void navigate({ to: '/studio/campaigns', replace: true })
            }
          />
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            This campaign is no longer in your library.
          </p>
        )}
      </div>
      <footer className="mx-auto mt-auto w-full max-w-6xl px-4 pb-5 sm:px-8">
        <PrivacyChoices className="text-xs text-muted-foreground hover:underline" />
      </footer>
    </main>
  );
}

function LegacyCampaign() {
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
