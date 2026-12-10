import { createFileRoute, notFound } from '@tanstack/react-router';

import { designChatId } from '@/lib/design-studio';
import { readStudioProject } from '@/lib/studio-products.functions';
import { deckWorkspaceQuery } from '@/lib/decks.functions';

// The parent keeps the live conversation mounted across the launcher and editor.
export const Route = createFileRoute('/studio/design/$designId')({
  beforeLoad: ({ params }) => {
    if (!designChatId(params.designId)) throw notFound();
  },
  loader: async ({ params, context }) => {
    const project = await readStudioProject({ data: params.designId });
    if (project?.kind === 'deck' && context.viewer)
      await context.queryClient.prefetchQuery(
        deckWorkspaceQuery(context.viewer.id, designChatId(params.designId)!)
      );
    return project;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData?.kind === 'deck'
            ? `${loaderData.title || 'Presentation workspace'} | Unfold`
            : 'Design workspace | Unfold',
      },
      {
        name: 'description',
        content:
          loaderData?.kind === 'deck'
            ? 'Write an outline, edit your slides and speaker notes, and present or export your deck.'
            : 'Edit text and images on your artboard, ask AI for targeted revisions, compare versions, and export your design from the Unfold workspace.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => null,
});
