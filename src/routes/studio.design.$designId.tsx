import { createFileRoute, notFound, redirect } from '@tanstack/react-router';

import { designChatId } from '@/lib/design-studio';
import { readStudioProject } from '@/lib/studio-products.functions';

// The parent keeps the live conversation mounted across the launcher and editor.
export const Route = createFileRoute('/studio/design/$designId')({
  beforeLoad: ({ params }) => {
    if (!designChatId(params.designId)) throw notFound();
  },
  loader: async ({ params }) => {
    const project = await readStudioProject({ data: params.designId });
    if (project?.kind === 'deck')
      throw redirect({
        to: '/studio/presentations/$presentationId',
        params: { presentationId: params.designId },
        replace: true,
      });
    return project;
  },
  head: () => ({
    meta: [
      { title: 'Design workspace | Unfold' },
      {
        name: 'description',
        content:
          'Edit text and images on your artboard, ask AI for targeted revisions, compare versions, and export your design from the Unfold workspace.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => null,
});
