import { Link } from '@tanstack/react-router';
import { useRef, type PointerEvent, type ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  const light = useRef<HTMLDivElement>(null);

  function moveLight(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || !light.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    light.current.style.setProperty(
      '--beam-x',
      `${event.clientX - bounds.left}px`
    );
    light.current.style.setProperty(
      '--beam-y',
      `${event.clientY - bounds.top}px`
    );
    light.current.dataset.active = 'true';
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="border-b border-sky-line/35 bg-landing-deep text-landing-paper">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8">
          <Link
            to="/studio"
            aria-label="Sightline design studio"
            className="inline-flex min-h-11 shrink-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-landing-paper [&_svg]:text-current"
          >
            <PendingIcon to="/studio">
              <Logo />
            </PendingIcon>
          </Link>
          <div className="max-w-48 min-w-0">
            <AccountButton signInTo="/sign-in" tone="inverse" />
          </div>
        </div>
      </header>
      <div
        className="studio-field relative isolate flex flex-1 flex-col"
        onPointerMove={moveLight}
        onPointerLeave={() => {
          if (light.current) light.current.dataset.active = 'false';
        }}
        onPointerCancel={() => {
          if (light.current) light.current.dataset.active = 'false';
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <div ref={light} className="studio-field-light" />
        </div>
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
