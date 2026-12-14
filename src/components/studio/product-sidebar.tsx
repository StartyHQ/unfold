import { Link } from '@tanstack/react-router';
import { cn } from 'cn';
import {
  AppWindow,
  Clapperboard,
  LayoutTemplate,
  Megaphone,
  PanelLeft,
  Plus,
  Presentation,
  Search,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Logo } from '@/components/logo';
import { ModeToggle } from '@/components/mode-toggle';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';
import { CreditGuide } from '@/components/studio/credit-guide';
import {
  ProjectLinks,
  ProjectSearch,
} from '@/components/studio/sightline-projects';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  designs,
  products,
  type ProductId,
  type StudioProduct,
} from '@/lib/products';

const icons = {
  designs: AppWindow,
  presentations: Presentation,
  posters: LayoutTemplate,
  videos: Clapperboard,
  campaigns: Megaphone,
} satisfies Record<ProductId, typeof AppWindow>;

export function ProductSidebar({
  product,
  projects,
  filter,
  setFilter,
  activeChat,
  onNew,
  onOpen,
  children,
  expanded,
  setExpanded,
  searchHidden = false,
}: {
  product: StudioProduct;
  projects: {
    data?: { chat: string; title: string; count?: number }[];
    isPending: boolean;
    isError: boolean;
  };
  filter: string;
  setFilter: (value: string) => void;
  activeChat?: string;
  onNew?: () => void;
  onOpen?: (chat: string) => void;
  children: ReactNode;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  searchHidden?: boolean;
}) {
  const [drawer, setDrawer] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);
  const desktopSearch = useRef<HTMLInputElement>(null);
  const mobileSearch = useRef<HTMLInputElement>(null);
  const brand = (
    <Link
      to="/"
      aria-label="Unfold home"
      className="sight-brand inline-flex min-h-8 min-w-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Logo />
    </Link>
  );
  const account = (
    <AccountButton
      settingsTo="/settings"
      signInTo="/sign-in"
      accounts={<Link to="/settings" hash="connected-accounts" />}
    />
  );

  useEffect(() => {
    const phone = window.matchMedia('(width < 768px)');
    function shortcut(event: KeyboardEvent) {
      if (
        searchHidden ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== 'k'
      )
        return;
      if (document.querySelector('[aria-modal="true"][data-open]') && !drawer)
        return;
      event.preventDefault();
      if (phone.matches) {
        if (drawer) mobileSearch.current?.focus();
        else {
          setFocusSearch(true);
          setDrawer(true);
        }
      } else {
        setExpanded(true);
        requestAnimationFrame(() => desktopSearch.current?.focus());
      }
    }
    function resized() {
      if (!phone.matches) setDrawer(false);
    }
    document.addEventListener('keydown', shortcut);
    phone.addEventListener('change', resized);
    return () => {
      document.removeEventListener('keydown', shortcut);
      phone.removeEventListener('change', resized);
    };
  }, [drawer, searchHidden, setExpanded]);

  function sidebarBody(compact: boolean, mobile: boolean) {
    return (
      <>
        <nav
          aria-label="Products"
          className={cn('grid shrink-0 gap-1', {
            'justify-items-center': compact,
          })}
        >
          {products
            .filter((entry) => entry.status === 'live')
            .map((entry) => {
              const Icon = icons[entry.id];
              const active = entry.id === product.id;
              return (
                <Link
                  key={entry.id}
                  to={entry.to}
                  search={
                    entry.id === designs.id ? { product: designs.id } : {}
                  }
                  aria-current={active ? 'page' : undefined}
                  activeOptions={{ exact: true, includeSearch: false }}
                  title={compact ? entry.name : undefined}
                  aria-label={entry.name}
                  onClick={() => setDrawer(false)}
                  className={cn(
                    'flex min-w-0 items-center gap-2 rounded-lg text-sm leading-tight focus-visible:outline-2 focus-visible:outline-ring',
                    {
                      'bg-unfold-highlight-soft font-medium text-foreground':
                        active,
                      'text-muted-foreground hover:bg-accent hover:text-foreground':
                        !active,
                      'size-9 justify-center': compact,
                      'px-2 py-1.5': !compact,
                    }
                  )}
                >
                  <span
                    className={cn(
                      'grid size-7 shrink-0 place-items-center rounded-md',
                      { 'bg-signal text-unfold-on-lime': active }
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  {!compact && (
                    <span className="min-w-0">
                      {entry.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {entry.sub}
                      </span>
                    </span>
                  )}
                </Link>
              );
            })}
        </nav>
        {!compact && (
          <div className="grid shrink-0 gap-1">
            <p className="px-2 pt-1 text-xs font-medium text-muted-foreground">
              Coming soon
            </p>
            <ul className="grid gap-0.5">
              {products
                .filter((entry) => entry.status === 'soon')
                .map((entry) => {
                  const Icon = icons[entry.id];
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center gap-2 px-2 py-0.5 text-[13px] text-muted-foreground"
                    >
                      <span className="grid size-6 shrink-0 place-items-center rounded-sm border border-dashed border-current">
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">{entry.name}</span>
                      <span className="rounded-md border px-1.5 py-0.5 text-[11px]">
                        Soon
                      </span>
                    </li>
                  );
                })}
            </ul>
          </div>
        )}
        {onNew && (
          <Button
            variant="secondary"
            size={compact ? 'icon-sm' : 'default'}
            className={cn('shrink-0', {
              'self-center': compact,
              'justify-start': !compact,
            })}
            onClick={() => {
              setDrawer(false);
              onNew();
            }}
            aria-label="New project"
            title="New project"
          >
            <Plus />
            {!compact && 'New project'}
          </Button>
        )}
        {searchHidden ? null : compact ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className="self-center"
            aria-label="Search projects"
            title="Search projects (Ctrl/⌘ K)"
            onClick={() => {
              setExpanded(true);
              requestAnimationFrame(() => desktopSearch.current?.focus());
            }}
          >
            <Search />
          </Button>
        ) : (
          <div className="flex min-h-0 flex-col gap-1">
            <ProjectSearch
              input={mobile ? mobileSearch : desktopSearch}
              filter={filter}
              onFilter={setFilter}
            />
            <ProjectLinks
              projects={projects}
              product={product}
              filter={filter}
              activeChat={activeChat}
              onOpen={(chat) => {
                setDrawer(false);
                onOpen?.(chat);
              }}
            />
          </div>
        )}
        <div className="mt-auto flex shrink-0 flex-col gap-2 border-t pt-2">
          {!compact && (
            <div className="flex flex-col items-start gap-1 px-2">
              <CreditGuide />
              <p className="text-xs text-muted-foreground">
                Shared by all products
              </p>
            </div>
          )}
          <div className={cn('min-w-0', { 'px-1.5': !compact })}>{account}</div>
          {!compact && (
            <PrivacyChoices className="px-2 text-xs text-muted-foreground hover:underline" />
          )}
        </div>
      </>
    );
  }

  return (
    <div
      className={cn(
        'sight-studio sight-dashboard bg-background text-foreground',
        { 'sight-workspace': activeChat }
      )}
      data-rail={expanded ? 'expanded' : 'collapsed'}
    >
      <aside className="sight-sidebar hidden min-h-0 flex-col gap-2 border-r bg-card px-3 py-3 md:flex">
        <div className="sight-sidebar-top flex shrink-0 items-center justify-between gap-2">
          {brand}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={() => setExpanded(!expanded)}
          >
            <PanelLeft />
          </Button>
        </div>
        {sidebarBody(!expanded, false)}
      </aside>
      <header className="sight-mobile-header h-13 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b bg-card px-3">
        <Sheet
          open={drawer}
          onOpenChange={(open) => {
            setDrawer(open);
            if (!open) setFocusSearch(false);
          }}
        >
          <SheetTrigger
            render={
              <Button
                size="icon-lg"
                variant="ghost"
                aria-label="Project navigation"
                className="justify-self-start"
              />
            }
          >
            <PanelLeft />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="gap-2 overflow-auto p-3 md:hidden"
            initialFocus={focusSearch ? mobileSearch : undefined}
          >
            <SheetTitle className="sr-only">Project navigation</SheetTitle>
            <div className="mb-2 flex h-8 shrink-0 items-center">{brand}</div>
            {sidebarBody(false, true)}
          </SheetContent>
        </Sheet>
        {brand}
        {!activeChat && (
          <div className="flex items-center justify-end gap-1">
            <ModeToggle />
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
