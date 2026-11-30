import { createFileRoute, redirect } from '@tanstack/react-router';
import { UnfoldAuth } from '@/components/unfold-auth';

export const Route = createFileRoute('/sign-in')({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: '/studio', replace: true });
  },
  head: () => ({
    meta: [
      { title: 'Sign in | Unfold' },
      {
        name: 'description',
        content:
          'Sign in to Unfold to create HTML interface designs and return to your recent design conversations.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <UnfoldAuth start="sign-in" />,
});
