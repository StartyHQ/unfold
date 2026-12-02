import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import { ConnectedAccounts } from '@/components/connected-accounts';
import { Logo } from '@/components/logo';
import { ModeToggle } from '@/components/mode-toggle';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';
import { CreditGuide } from '@/components/studio/credit-guide';
import { SettingsLayout, SettingsSection } from '@/components/studio/settings';

export const Route = createFileRoute('/settings')({
  beforeLoad: ({ context, location }) => {
    if (!context.viewer)
      throw redirect({ to: '/sign-in', search: { next: location.href } });
  },
  head: () => ({
    meta: [
      { title: 'Settings | Unfold' },
      {
        name: 'description',
        content:
          'View your Unfold account and manage connected accounts before returning to your design studio.',
      },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { viewer } = Route.useRouteContext();
  return (
    <div className="sight-studio flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
          <Link
            to="/"
            aria-label="Unfold home"
            className="inline-flex min-h-11 shrink-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PendingIcon to="/">
              <Logo />
            </PendingIcon>
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            <CreditGuide />
            <ModeToggle />
            <div className="settings-account max-w-48 min-w-0">
              <AccountButton signInTo="/sign-in" settingsTo="/settings" />
            </div>
          </div>
        </div>
      </header>
      <main className="flex-1">
        <SettingsLayout
          back={
            <Link
              to="/studio"
              className="inline-flex min-h-8 items-center gap-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PendingIcon to="/studio">
                <ArrowLeft aria-hidden="true" className="size-4" />
              </PendingIcon>
              Back to studio
            </Link>
          }
          sections={[
            {
              id: 'account',
              label: 'Account',
              content: (
                <>
                  <SettingsSection title="Account">
                    <dl className="divide-y divide-border border-b">
                      {viewer?.name ? (
                        <AccountDetail label="Name" value={viewer.name} />
                      ) : null}
                      <AccountDetail label="Email" value={viewer?.email} />
                    </dl>
                    <Link
                      className="mt-3 inline-flex min-h-8 items-center text-sm underline underline-offset-4"
                      to="/my-plan"
                    >
                      My plan
                    </Link>
                  </SettingsSection>
                  <ConnectedAccounts />
                </>
              ),
            },
          ]}
        />
      </main>
      <footer className="border-t bg-card">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 py-2 text-xs text-muted-foreground sm:px-8">
          <span>Unfold</span>
          <PrivacyChoices className="min-h-8 underline-offset-4 hover:text-foreground hover:underline" />
        </div>
      </footer>
    </div>
  );
}

function AccountDetail({ label, value }: { label: string; value?: string }) {
  return (
    <div className="grid min-h-12 grid-cols-1 items-start gap-x-6 gap-y-0.5 py-2.5 text-sm sm:grid-cols-[minmax(6rem,1fr)_minmax(0,3fr)] sm:items-center">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word sm:text-right">{value}</dd>
    </div>
  );
}
