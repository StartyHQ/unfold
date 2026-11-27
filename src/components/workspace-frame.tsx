import { Link } from '@tanstack/react-router';
import { BookOpen, ClipboardCheck, LayoutPanelTop } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PrivacyChoices } from '@/components/privacy-choices';

const navigation = [
  { to: '/', label: 'Workspace', icon: LayoutPanelTop },
  { to: '/field-guide', label: 'Field guide', icon: BookOpen },
  { to: '/review', label: 'Review', icon: ClipboardCheck },
] as const;

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-8">
          <Link
            to="/"
            aria-label="Sightline workspace"
            className="inline-flex min-h-12 w-fit items-center sm:min-h-16"
          >
            <Logo />
          </Link>
          <nav
            aria-label="Main navigation"
            className="flex items-center gap-1 pb-2 sm:pb-0"
          >
            {navigation.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground sm:min-h-8 sm:gap-2 sm:px-3"
                activeProps={{
                  className:
                    'bg-secondary text-secondary-foreground hover:bg-secondary hover:text-secondary-foreground',
                }}
              >
                <PendingIcon to={to}>
                  <Icon aria-hidden="true" className="size-4" />
                </PendingIcon>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 pt-8 pb-10 sm:px-8 sm:pt-12 sm:pb-12">
        {children}
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 text-sm text-muted-foreground sm:px-8">
          <span>
            Sightline{' '}
            <span aria-hidden="true" className="mx-2">
              /
            </span>{' '}
            Audience-first design
          </span>
          <PrivacyChoices />
        </div>
      </footer>
    </div>
  );
}
