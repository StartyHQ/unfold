import { createFileRoute, redirect } from '@tanstack/react-router';
import { UnfoldAuth } from '@/components/unfold-auth';
import { planReturnPath } from '@/lib/pricing-plans';

export const Route = createFileRoute('/sign-in')({
  validateSearch: (search): { next?: string } => ({
    next: typeof search.next === 'string' ? search.next : undefined,
  }),
  beforeLoad: ({ context, search }) => {
    if (context.viewer)
      throw redirect({ href: planReturnPath(search.next), replace: true });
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
  component: SignIn,
});

function SignIn() {
  const { next } = Route.useSearch();
  return <UnfoldAuth start="sign-in" next={planReturnPath(next)} />;
}
