import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { cn } from 'cn';

import { ConnectedAccounts } from '@/components/connected-accounts';
import { Reveal } from '@/components/reveal';
import { buttonVariants } from '@/components/ui/button';
import { WorkspaceFrame } from '@/components/workspace-frame';

export const Route = createFileRoute('/settings')({
  beforeLoad: ({ context, location }) => {
    if (!context.viewer)
      throw redirect({ to: '/sign-in', search: { next: location.href } });
  },
  head: () => ({
    meta: [
      { title: 'Settings | Sightline' },
      {
        name: 'description',
        content:
          'View your Sightline account and manage any accounts you use with the design coach before returning to your studio and design prompt.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { viewer } = Route.useRouteContext();
  return (
    <WorkspaceFrame>
      <Reveal className="w-full max-w-2xl">
        <h1 className="mb-5 font-display text-[clamp(2.65rem,5.1vw,4.75rem)] leading-none font-light tracking-[-0.075em] sm:mb-7">
          Settings
        </h1>
        <div className="space-y-6 rounded-3xl border bg-card p-5 shadow-sight-surface sm:p-7">
          <section>
            <h2 className="text-sm font-medium">Account</h2>
            {viewer?.name ? (
              <p className="mt-2 wrap-break-word">{viewer.name}</p>
            ) : null}
            <p className="text-sm wrap-break-word text-muted-foreground">
              {viewer?.email}
            </p>
          </section>
          <ConnectedAccounts />
        </div>
        <Link
          to="/studio"
          className={cn(
            buttonVariants({ variant: 'outline', size: 'xl' }),
            'mt-4 bg-card'
          )}
        >
          Back to studio
        </Link>
      </Reveal>
    </WorkspaceFrame>
  );
}
