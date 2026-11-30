import { createFileRoute, notFound } from '@tanstack/react-router';

import { designChatId } from '@/lib/design-studio';

// The parent keeps the live conversation mounted across the launcher and editor.
export const Route = createFileRoute('/studio/design/$designId')({
  beforeLoad: ({ params }) => {
    if (!designChatId(params.designId)) throw notFound();
  },
  head: () => ({
    meta: [
      { title: 'Design workspace | Sightline' },
      {
        name: 'description',
        content:
          'Preview an HTML mockup, select elements for a prompt-based revision, compare versions, and export your design from the Sightline workspace.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => null,
});
