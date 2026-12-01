import { createFileRoute, redirect } from '@tanstack/react-router';
import { UnfoldAuth } from '@/components/unfold-auth';
import { planReturnPath } from '@/lib/pricing-plans';

export const Route = createFileRoute('/sign-up')({
  validateSearch: (search): { next?: string } => ({
    next: typeof search.next === 'string' ? search.next : undefined,
  }),
  beforeLoad: ({ context, search }) => {
    if (context.viewer)
      throw redirect({ href: planReturnPath(search.next), replace: true });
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
  component: SignUp,
});

function SignUp() {
  const { next } = Route.useSearch();
  return <UnfoldAuth start="sign-up" next={planReturnPath(next)} />;
}
