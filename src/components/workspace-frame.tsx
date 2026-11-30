import { Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { useRef, type PointerEvent, type ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';

export function WorkspaceFrame({
  children,
  workbench = false,
}: {
  children: ReactNode;
  workbench?: boolean;
}) {
  const lens = useRef<HTMLDivElement>(null);

  function clearLens() {
    if (lens.current) delete lens.current.dataset.active;
  }

  function moveLens(event: PointerEvent<HTMLDivElement>) {
    if (!lens.current) return;
    if (
      event.buttons !== 0 ||
      (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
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
    <div
      className={cn(
        'sightline-settings flex min-h-svh flex-col bg-background',
        workbench && 'h-dvh min-h-0 overflow-clip'
      )}
    >
      <div
        className="studio-field relative isolate flex min-h-0 flex-1 flex-col"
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
        <header className="shrink-0">
          <div
            className={cn(
              'mx-auto flex h-14 items-center justify-between gap-3 px-5 sm:px-8',
              !workbench && 'max-w-7xl'
            )}
          >
            <Link
              to="/"
              aria-label="Sightline home"
              className="inline-flex min-h-11 shrink-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PendingIcon to="/">
                <Logo />
              </PendingIcon>
            </Link>
            <div className="flex min-w-0 items-center gap-2 sm:gap-4">
              {workbench ? (
                <PrivacyChoices className="text-xs underline-offset-4 hover:underline" />
              ) : null}
              <div className="max-w-48 min-w-0">
                <AccountButton signInTo="/sign-in" settingsTo="/settings" />
              </div>
            </div>
          </div>
        </header>
        <main
          className={cn(
            'mx-auto flex w-full flex-1 flex-col',
            workbench
              ? 'min-h-0'
              : 'max-w-7xl px-5 pt-6 pb-8 sm:px-8 sm:pt-10 sm:pb-10'
          )}
        >
          {children}
        </main>
      </div>
      {!workbench ? (
        <footer className="border-t bg-background">
          <div
            className={cn(
              'mx-auto flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-muted-foreground sm:px-8',
              !workbench && 'max-w-7xl'
            )}
          >
            <span>Sightline</span>
            <PrivacyChoices className="underline-offset-4 hover:text-primary hover:underline" />
          </div>
        </footer>
      ) : null}
    </div>
  );
}
