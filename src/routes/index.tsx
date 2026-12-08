import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useRouter } from '@tanstack/react-router';
import { cn } from 'cn';
import { ArrowUpRight, ChevronDown, Menu, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { PendingIcon } from '@/components/page-pending';
import { PricingCards } from '@/components/pricing-cards';
import { PrivacyChoices } from '@/components/privacy-choices';
import { AccountButton } from '@/components/studio/account-button';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { designRequest } from '@/lib/design';
import { errorMessage } from '@/lib/public-error';
import { stageLandingDraft } from '@/stores/design-draft';
import { LandingNight, LandingStars } from './-landing-night';
import { LandingPrompt, type LandingTarget } from './-landing-prompt';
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
  { href: '#examples', label: 'Examples' },
  { href: '#preview', label: 'Interactive preview' },
  { href: '#workflow', label: 'How it works' },
  { href: '#explore', label: 'Explore features' },
  { href: '#pricing', label: 'Pricing' },
] as const;

const themeKey = 'sightline-public-theme';
const themeChange = 'sightline-public-theme-change';
let inMemoryTheme: 'light' | 'dark' | undefined;

function subscribeTheme(notify: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', notify);
  window.addEventListener('storage', notify);
  window.addEventListener(themeChange, notify);
  return () => {
    media.removeEventListener('change', notify);
    window.removeEventListener('storage', notify);
    window.removeEventListener(themeChange, notify);
  };
}

function readTheme() {
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
  try {
    const stored = localStorage.getItem(themeKey);
    return stored === 'dark' || stored === 'light' ? stored : preferred;
  } catch {
    return inMemoryTheme ?? preferred;
  }
}

function subscribeScroll(notify: () => void) {
  window.addEventListener('scroll', notify, { passive: true });
  return () => window.removeEventListener('scroll', notify);
}

function BuildLink({
  light = false,
  label = 'Build your design',
}: {
  light?: boolean;
  label?: string;
}) {
  return (
    <Link
      to="/studio"
      className={cn(
        buttonVariants({ size: 'xl' }),
        light
          ? 'bg-ul-white text-ul-navy hover:bg-ul-white/90'
          : 'bg-ul-blue text-ul-white hover:bg-ul-blue-hover'
      )}
    >
      {label}
      <PendingIcon to="/studio">
        <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
      </PendingIcon>
    </Link>
  );
}

function LandingPage() {
  const { viewer } = Route.useRouteContext();
  const { billing = 'yearly', pricing } = Route.useSearch();
  const router = useRouter();
  const [prompt, setPrompt] = useState('');
  const [target, setTarget] = useState<LandingTarget>('web');
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const walkthrough = useRef<HTMLDetailsElement>(null);
  function openWalkthrough() {
    if (walkthrough.current) walkthrough.current.open = true;
  }
  useEffect(() => {
    function followWalkthroughLink() {
      const id = window.location.hash.slice(1);
      const destination = document.getElementById(id);
      if (!destination || !walkthrough.current?.contains(destination)) return;
      walkthrough.current.open = true;
      destination.scrollIntoView();
    }
    followWalkthroughLink();
    window.addEventListener('hashchange', followWalkthroughLink);
    return () =>
      window.removeEventListener('hashchange', followWalkthroughLink);
  }, []);
  async function startDesign() {
    setProblem('');
    if (prompt.trim()) {
      const parsed = designRequest.safeParse({
        prompt,
        format: target === 'web' ? 'desktop' : 'mobile',
      });
      if (!parsed.success) {
        setProblem(
          parsed.error.issues[0]?.message ?? 'Check your design prompt.'
        );
        input.current?.focus();
        return;
      }
      stageLandingDraft(parsed.data);
    }
    setStarting(true);
    try {
      await router.navigate({ to: '/studio' });
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setStarting(false);
    }
  }
  function useExample(example: string, format: LandingTarget) {
    setPrompt(example);
    setTarget(format);
    setProblem('');
    input.current?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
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
    () => window.scrollY > 8,
    () => false
  );

  return (
    <div className="sl-landing ul-home" data-appearance={theme} id="top">
      <a href="#main" className="sl-skip">
        Skip to content
      </a>
      <header className="sl-nav" data-compact={compact}>
        <div className="sl-wrap sl-nav-inner">
          <Link to="/" aria-label="Unfold home" className="sl-brand">
            <img
              className="ul-logo-light"
              src="/images/unfold-landing/unfold-logo-blue.svg"
              width={120}
              height={30}
              alt=""
            />
            <img
              className="ul-logo-dark"
              src="/images/unfold-landing/unfold-logo-blue-reversed.svg"
              width={120}
              height={30}
              alt=""
            />
          </Link>
          <nav aria-label="Main navigation" className="sl-nav-links">
            <a href="#examples" className="ul-direct">
              Examples
            </a>
            <a href="#pricing" className="ul-direct">
              Pricing
            </a>
            <Link to="/studio" className="ul-direct">
              Studio
            </Link>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="text-ul-ink hover:bg-ul-soft hover:text-ul-ink"
                  />
                }
                className="sl-product-trigger ul-product-menu"
                aria-label="Product menu"
              >
                <span className="ul-product-label">Product</span>
                <Menu className="ul-menu-icon" aria-hidden="true" />
                <ChevronDown className="ul-product-label" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="sl-site-popup ul-popup min-w-52 bg-ul-card text-ul-ink"
                data-appearance={theme}
              >
                {sections.map(({ href, label }) => (
                  <DropdownMenuItem
                    key={href}
                    render={
                      <a
                        href={href}
                        onClick={
                          href !== '#pricing' && href !== '#examples'
                            ? openWalkthrough
                            : undefined
                        }
                      >
                        {label}
                      </a>
                    }
                  />
                ))}
                {!viewer && (
                  <DropdownMenuItem
                    render={<Link to="/sign-in" search={{ next: '/studio' }} />}
                  >
                    Sign in
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem render={<Link to="/studio" />}>
                  Studio
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
          <div className="sl-nav-actions">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-ul-ink hover:bg-ul-soft hover:text-ul-ink"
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
                  buttonVariants({ size: 'xl', variant: 'ghost' }),
                  'text-ul-ink hover:bg-ul-soft hover:text-ul-ink max-[860px]:hidden'
                )}
              >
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
        <LandingPrompt
          input={input}
          prompt={prompt}
          target={target}
          onPrompt={setPrompt}
          onTarget={setTarget}
          onStart={() => void startDesign()}
          starting={starting}
          problem={problem}
        />
        <PricingCards
          key={billing}
          defaultPeriod={billing}
          signedIn={Boolean(viewer)}
          currentPlan={currentPlan}
        />
        <LandingNight
          onChoose={useExample}
          action={<BuildLink light label="Start for free" />}
        />
        <details className="ul-walkthrough" ref={walkthrough}>
          <summary className="sl-wrap">Product walkthrough</summary>
          <div className="sl-wrap ul-walkthrough-preview">
            <LandingPreview />
          </div>
          <LandingChapters theme={theme} />
          <LandingExplorer />
        </details>
      </main>
      <footer className="ul-footer">
        <LandingStars count={140} />
        <div className="sl-wrap">
          <img
            src="/images/unfold-landing/footer-wordmark.svg"
            width={920}
            height={280}
            alt=""
            className="ul-footer-word"
            loading="lazy"
          />
          <div className="ul-footer-grid">
            <div className="ul-footer-start">
              <h2>Start designing</h2>
              <p>
                From prompt to HTML prototype. The Free plan includes 30 credits
                a month.
              </p>
              <BuildLink light />
            </div>
            <nav aria-label="Product">
              <h2>Product</h2>
              <ul>
                <li>
                  <Link to="/studio">Studio</Link>
                </li>
                <li>
                  <a href="#examples">Examples</a>
                </li>
                <li>
                  <a href="#pricing">Pricing</a>
                </li>
              </ul>
            </nav>
            <nav aria-label="Account">
              <h2>Account</h2>
              <ul>
                {viewer ? (
                  <>
                    <li>
                      <Link to="/settings">Settings</Link>
                    </li>
                    <li>
                      <Link to="/my-plan">My plan</Link>
                    </li>
                  </>
                ) : (
                  <li>
                    <Link to="/sign-in" search={{ next: '/studio' }}>
                      Sign in
                    </Link>
                  </li>
                )}
                <li>
                  <a href="#pricing">Upgrade to Pro</a>
                </li>
                <li>
                  <a href="#pricing">Start a team</a>
                </li>
              </ul>
            </nav>
            <div>
              <h2>Legal</h2>
              <PrivacyChoices className="ul-footer-privacy" />
            </div>
          </div>
          <div className="ul-footer-base">
            <span>© 2026 Unfold</span>
            <nav
              aria-label="Product walkthrough"
              className="ul-footer-walkthrough"
            >
              <a href="#preview" onClick={openWalkthrough}>
                Preview
              </a>
              <a href="#workflow" onClick={openWalkthrough}>
                How it works
              </a>
              <a href="#explore" onClick={openWalkthrough}>
                Features
              </a>
            </nav>
            <a
              href="#top"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'lg' }),
                'border-ul-white/45 bg-transparent text-ul-white hover:bg-ul-white/10 hover:text-ul-white'
              )}
            >
              Back to top <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
