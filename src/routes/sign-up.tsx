import { createFileRoute, redirect } from '@tanstack/react-router';
import { SightlineAuth } from '@/components/sightline-auth';

export const Route = createFileRoute('/sign-up')({
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: '/studio', replace: true });
  },
  head: () => ({
    meta: [
      { title: 'Join | Sightline' },
      {
        name: 'description',
        content:
          'Join Sightline to generate visual design mockups from a single prompt. Start from a template or describe a desktop or mobile interface of your own.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <SightlineAuth start="sign-up" />,
});
