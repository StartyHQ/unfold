import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  ScriptOnce,
} from '@tanstack/react-router';
import { useEffect, type ReactNode } from 'react';
import { PrivacyBanner } from '@/components/privacy-choices';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAnalytics } from '@/hooks/use-analytics';
import { useStartyPreviewPicker } from '@/hooks/use-starty-preview-picker';
import { useStartyPreviewRouteReports } from '@/hooks/use-starty-preview-route-reports';
import { useViewerCheck } from '@/hooks/use-viewer-check';
import { viewerQueryOptions } from '@/lib/auth.functions';
import { privacyQueryOptions } from '@/lib/privacy.functions';
import { shareMeta, siteLinksQueryOptions } from '@/lib/site.functions';
import { HOLD_UNTIL_READY_SCRIPT } from '@/lib/until-ready';
import appCss from '@/styles.css?url';

interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => {
    const [viewer, privacy] = await Promise.all([
      context.queryClient.ensureQueryData(viewerQueryOptions),
      context.queryClient.ensureQueryData(privacyQueryOptions),
    ]);
    return { viewer, privacy };
  },
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(siteLinksQueryOptions),
  head: ({ loaderData }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Unfold | HTML designs from one prompt' },
      {
        name: 'description',
        content:
          'Turn one prompt into a desktop or mobile interface design. Preview the result and download standalone HTML.',
      },
      ...shareMeta(loaderData),
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      ...(loaderData?.icon
        ? [{ rel: 'apple-touch-icon', href: loaderData.icon }]
        : []),
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="antialiased">
        <ScriptOnce>{HOLD_UNTIL_READY_SCRIPT}</ScriptOnce>
        <ThemeProvider>{children}</ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}

function RootLayout() {
  // Marks the page as interactive, so browser automation can wait for
  // html[data-hydrated] before it clicks or types.
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);
  useEffect(() => {
    // Keep Boo out of the server-rendered head, which the preview also modifies.
    const src = new URL('/boo-mascot.js', window.location.origin).href;
    if (Array.from(document.scripts).some((script) => script.src === src))
      return;
    const script = document.createElement('script');
    script.src = src;
    document.head.appendChild(script);
  }, []);
  // A page cross-fade cut short by the next navigation rejects with "Transition was skipped",
  // which the router doesn't catch. It's expected, so it isn't reported as an error.
  useEffect(() => {
    const skipped = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      if (
        reason instanceof DOMException &&
        reason.name === 'AbortError' &&
        reason.message.includes('Transition')
      )
        event.preventDefault();
    };
    window.addEventListener('unhandledrejection', skipped);
    return () => window.removeEventListener('unhandledrejection', skipped);
  }, []);
  useStartyPreviewRouteReports();
  useStartyPreviewPicker();
  useAnalytics();
  useViewerCheck();

  return (
    <TooltipProvider delay={400}>
      <Toaster>
        <Outlet />
        <PrivacyBanner />
      </Toaster>
    </TooltipProvider>
  );
}
