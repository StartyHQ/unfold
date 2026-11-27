import { Link } from '@tanstack/react-router';
import { useRef, type PointerEvent, type ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  const lens = useRef<HTMLDivElement>(null);

  function clearLens() {
    if (lens.current) delete lens.current.dataset.active;
  }

  function moveLens(event: PointerEvent<HTMLDivElement>) {
    if (!lens.current) return;
    if (
      event.pointerType !== 'mouse' &&
      !(event.pointerType === 'pen' && event.buttons === 0)
    ) {
      clearLens();
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    lens.current.style.setProperty(
      '--dot-x',
      `${event.clientX - bounds.left}px`
    );
    lens.current.style.setProperty(
      '--dot-y',
      `${event.clientY - bounds.top}px`
    );
    lens.current.dataset.active = 'true';
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <div
        className="studio-field relative isolate flex flex-1 flex-col"
        onPointerMove={moveLens}
        onPointerLeave={clearLens}
        onPointerCancel={clearLens}
        onPointerDown={(event) => {
          if (event.pointerType !== 'mouse') clearLens();
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div ref={lens} className="studio-dot-lens" />
        </div>
        <header>
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
            <Link
              to="/"
              aria-label="Sightline home"
              className="inline-flex min-h-11 shrink-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PendingIcon to="/">
                <Logo />
              </PendingIcon>
            </Link>
            <div className="max-w-48 min-w-0">
              <AccountButton signInTo="/sign-in" settingsTo="/settings" />
            </div>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 pt-6 pb-8 sm:px-8 sm:pt-10 sm:pb-10">
          {children}
        </main>
      </div>
      <footer className="border-t bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-muted-foreground sm:px-8">
          <span>Sightline</span>
          <PrivacyChoices className="underline-offset-4 hover:text-primary hover:underline" />
        </div>
      </footer>
    </div>
  );
}
