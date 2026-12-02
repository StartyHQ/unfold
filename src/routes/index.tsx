import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { cn } from 'cn';
import {
  ArrowDown,
  ArrowUpRight,
  ChevronDown,
  LogIn,
  Menu,
  Moon,
  Sun,
} from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';

import { Logo, UnfoldMark } from '@/components/logo';
import { PendingIcon } from '@/components/page-pending';
import { PricingCards } from '@/components/pricing-cards';
import { PrivacyChoices } from '@/components/privacy-choices';
import { Reveal } from '@/components/reveal';
import { AccountButton } from '@/components/studio/account-button';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { designAccessQuery } from '@/lib/design-plans.functions';
import {
  LandingChapters,
  LandingExplorer,
  LandingPreview,
} from './-landing-product';

export const Route = createFileRoute('/')({
  validateSearch: (
    search
  ): { billing?: 'monthly' | 'yearly'; pricing?: 'return' } => ({
    billing:
      search.billing === 'monthly' || search.billing === 'yearly'
        ? search.billing
        : undefined,
    pricing: search.pricing === 'return' ? 'return' : undefined,
  }),
  head: () => ({
    meta: [
      { title: 'Unfold | From prompt to HTML prototype' },
      {
        name: 'description',
        content:
          'Turn one prompt into a web or app screen. Make images, revise on the canvas, and compare Free, Pro, and Team plans for your design workflow.',
      },
    ],
  }),
  component: LandingPage,
});

const sections = [
  { href: '#preview', label: 'Interactive preview' },
  { href: '#workflow', label: 'How it works' },
  { href: '#explore', label: 'Explore features' },
  { href: '#pricing', label: 'Pricing' },
] as const;

const themeKey = 'sightline-public-theme';
const themeChange = 'sightline-public-theme-change';
let inMemoryTheme: 'light' | 'dark' | undefined;

function subscribeTheme(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(themeChange, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(themeChange, notify);
  };
}

function readTheme() {
  try {
    return localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light';
  } catch {
    return inMemoryTheme ?? 'light';
  }
}

function subscribeScroll(notify: () => void) {
  window.addEventListener('scroll', notify, { passive: true });
  return () => window.removeEventListener('scroll', notify);
}

function BuildLink() {
  return (
    <Link
      to="/studio"
      className={cn(
        buttonVariants({ size: 'lg' }),
        'bg-sl-action text-sl-action-ink hover:bg-sl-action/90'
      )}
    >
      Build your design
      <PendingIcon to="/studio">
        <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
      </PendingIcon>
    </Link>
  );
}

function LandingPage() {
  const { viewer } = Route.useRouteContext();
  const { billing = 'yearly', pricing } = Route.useSearch();
  useEffect(() => {
    if (pricing === 'return')
      document.getElementById('pricing')?.scrollIntoView();
  }, [pricing]);
  const { data: currentPlan } = useQuery({
    ...designAccessQuery(viewer?.id ?? ''),
    enabled: Boolean(viewer),
    select: (access) => access?.plan,
  });
  const theme = useSyncExternalStore<'light' | 'dark'>(
    subscribeTheme,
    readTheme,
    () => 'light'
  );
  const compact = useSyncExternalStore(
    subscribeScroll,
    () => window.scrollY > 32,
    () => false
  );

  return (
    <div className="sl-landing" data-appearance={theme}>
      <a href="#main" className="sl-skip">
        Skip to content
      </a>
      <header className="sl-nav" data-compact={compact}>
        <div className="sl-wrap sl-nav-inner">
          <Link to="/" aria-label="Unfold home" className="sl-brand">
            <Logo />
          </Link>
          <nav aria-label="Main navigation" className="sl-nav-links">
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                render={<Button variant="ghost" />}
                className="sl-product-trigger"
              >
                <span className="hidden sm:inline">Product</span>
                <Menu className="sm:hidden" aria-hidden="true" />
                <span className="sr-only sm:hidden">Product menu</span>
                <ChevronDown className="hidden sm:block" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="sl-site-popup min-w-52 bg-sl-card text-sl-ink"
                data-appearance={theme}
              >
                {sections.map(({ href, label }) => (
                  <DropdownMenuItem
                    key={href}
                    render={<a href={href}>{label}</a>}
                  />
                ))}
                {!viewer && (
                  <DropdownMenuItem
                    className="sm:hidden"
                    render={<Link to="/sign-in" search={{ next: '/studio' }} />}
                  >
                    Sign in
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <a
              href="#workflow"
              className="sl-nav-link hidden items-center md:inline-flex"
            >
              How it works
            </a>
            <a
              href="#explore"
              className="sl-nav-link hidden items-center md:inline-flex"
            >
              Explore
            </a>
            <a
              href="#pricing"
              className="sl-nav-link hidden items-center lg:inline-flex"
            >
              Pricing
            </a>
          </nav>
          <div className="sl-nav-actions">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Dark appearance"
              aria-pressed={theme === 'dark'}
              onClick={() => {
                const next = theme === 'light' ? 'dark' : 'light';
                inMemoryTheme = next;
                try {
                  localStorage.setItem(themeKey, next);
                } catch {
                  // The current tab can still switch when storage is blocked.
                }
                window.dispatchEvent(new Event(themeChange));
              }}
            >
              {theme === 'light' ? <Moon /> : <Sun />}
            </Button>
            {viewer ? (
              <div className="sl-nav-account">
                <AccountButton settingsTo="/settings" />
              </div>
            ) : (
              <Link
                to="/sign-in"
                search={{ next: '/studio' }}
                className={cn(
                  buttonVariants({ size: 'lg', variant: 'ghost' }),
                  'hidden items-center sm:inline-flex'
                )}
              >
                <PendingIcon to="/sign-in">
                  <LogIn aria-hidden="true" />
                </PendingIcon>
                Sign in
              </Link>
            )}
            <div className="sl-nav-build">
              <BuildLink />
            </div>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="sl-wrap sl-hero" aria-labelledby="hero-title">
          <Reveal className="sl-hero-copy">
            <p className="sl-kicker">
              <span /> The prompt-to-prototype studio
            </p>
            <h1 id="hero-title">From prompt to prototype.</h1>
            <p className="sl-intro">
              Describe a web or app screen. Unfold turns it into an HTML
              prototype you can preview and revise. Paid plans unlock downloads.
            </p>
            <div className="sl-hero-actions">
              <BuildLink />
            </div>
            <a className="sl-text-link sl-hero-jump" href="#preview">
              Try the product preview <ArrowDown aria-hidden="true" />
            </a>
          </Reveal>
          <LandingPreview />
        </section>
        <LandingChapters theme={theme} />
        <LandingExplorer />
        <PricingCards
          key={billing}
          defaultPeriod={billing}
          signedIn={Boolean(viewer)}
          currentPlan={currentPlan}
        />
        <section className="sl-final" aria-labelledby="final-title">
          <div className="sl-wrap sl-final-inner">
            <div>
              <p className="sl-final-label">Your next screen</p>
              <h2 id="final-title">What will you design?</h2>
              <p>
                Start with the one screen you want to see. Preview it in Unfold
                and export the HTML with Pro or Team.
              </p>
              <BuildLink />
            </div>
            <UnfoldMark className="sl-final-mark" />
          </div>
        </section>
      </main>
      <footer className="sl-footer">
        <div className="sl-wrap sl-footer-inner">
          <div>
            <Link to="/" aria-label="Unfold home" className="sl-brand">
              <Logo />
            </Link>
            <p>From prompt to HTML prototype.</p>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#preview">Preview</a>
            <a href="#workflow">How it works</a>
            <a href="#explore">Features</a>
            <a href="#pricing">Pricing</a>
            {viewer && <Link to="/my-plan">My plan</Link>}
            <Link to="/studio">Studio</Link>
            <PrivacyChoices className="sl-privacy-link" />
          </nav>
        </div>
      </footer>
    </div>
  );
}
