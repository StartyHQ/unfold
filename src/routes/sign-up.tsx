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
          'Join Sightline to design a desktop or mobile interface from one prompt and download it as HTML.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => <SightlineAuth start="sign-up" />,
});
