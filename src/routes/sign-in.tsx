import { createFileRoute, redirect } from '@tanstack/react-router';
import { SightlineAuth } from '@/components/sightline-auth';

export const Route = createFileRoute('/sign-in')({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: '/studio', replace: true });
  },
  head: () => ({
    meta: [
      { title: 'Sign in | Sightline' },
      {
        name: 'description',
        content:
          'Sign in to Sightline to make a visual mockup from your design prompt and return to your recent landing page, mobile screen, and dashboard concepts.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <SightlineAuth start="sign-in" />,
});
