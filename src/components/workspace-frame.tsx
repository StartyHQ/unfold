import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
          <Link
            to="/studio"
            aria-label="Sightline design studio"
            className="inline-flex min-h-11 shrink-0 items-center"
          >
            <PendingIcon to="/studio">
              <Logo />
            </PendingIcon>
          </Link>
          <div className="max-w-48 min-w-0">
            <AccountButton signInTo="/sign-in" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 pt-6 pb-12 sm:px-8 sm:pt-13">
        {children}
      </main>
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-muted-foreground sm:px-8">
          <span>Sightline</span>
          <PrivacyChoices />
        </div>
      </footer>
    </div>
  );
}
