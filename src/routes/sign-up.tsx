import { createFileRoute, redirect } from '@tanstack/react-router';
import { UnfoldAuth } from '@/components/unfold-auth';

export const Route = createFileRoute('/sign-up')({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: '/studio', replace: true });
  },
  head: () => ({
    meta: [
      { title: 'Join | Unfold' },
      {
        name: 'description',
        content:
          'Join Unfold to design a desktop or mobile interface from one prompt and download it as HTML.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <UnfoldAuth start="sign-up" />,
});
