import { createFileRoute, Link, notFound } from '@tanstack/react-router';

import { DeckWorkspace } from '@/components/studio/deck-workspace';
import { Skeleton } from '@/components/ui/skeleton';
import { deckWorkspaceQuery } from '@/lib/decks.functions';
import { designChatId } from '@/lib/design-studio';
import { readStudioProject } from '@/lib/studio-products.functions';

export const Route = createFileRoute('/studio/presentations/$presentationId')({
  loader: async ({ context, params }) => {
    const chat = designChatId(params.presentationId);
    if (!context.viewer || !chat) throw notFound();
    const project = await readStudioProject({ data: params.presentationId });
    if (project?.kind !== 'deck') throw notFound();
    await context.queryClient.prefetchQuery(
      deckWorkspaceQuery(context.viewer.id, chat)
    );
    return { chat, title: project.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `${loaderData?.title || 'Presentation workspace'} | Unfold` },
      {
        name: 'description',
        content:
          'Open your private presentation in Unfold to refine its outline, edit slides and speaker notes, compare versions, and present or export the deck.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  pendingComponent: PresentationPending,
  notFoundComponent: PresentationNotFound,
  component: PresentationProject,
});

function PresentationProject() {
  const { chat, title } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  return viewer ? (
    <DeckWorkspace key={chat} chat={chat} viewerId={viewer.id} title={title} />
  ) : null;
}

function PresentationPending() {
  return (
    <main aria-busy="true" className="min-w-0 p-4">
      <h1 className="sr-only">Opening presentation</h1>
      <Skeleton className="mb-4 h-8 w-48 max-w-full" />
      <Skeleton className="aspect-video w-full max-w-4xl" />
    </main>
  );
}

function PresentationNotFound() {
  return (
    <main className="min-w-0 space-y-3 p-5">
      <h1 className="font-heading text-xl font-medium">
        Presentation not found
      </h1>
      <Link to="/studio/presentations" className="text-sm underline">
        Back to presentations
      </Link>
    </main>
  );
}
