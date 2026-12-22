import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { CreditGuide } from './credit-guide';
import { ConversationToggle } from './conversation-panel';
import { ProjectMenu } from './project-menu';
import { DeckOutline } from './deck-outline';
import { DeckEditor } from './deck-editor';
import { DeckMaking } from './deck-making';
import {
  continueDeckGeneration,
  deckWorkspaceQuery,
  stopDeckGeneration,
} from '@/lib/decks.functions';
import { designAccessQuery } from '@/lib/design-plans.functions';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import { errorMessage } from '@/lib/public-error';
import { presentations } from '@/lib/products';

export function DeckWorkspace({
  chat,
  viewerId,
  title,
}: {
  chat: string;
  viewerId: string;
  title: string;
}) {
  const client = useQueryClient();
  const result = useQuery({
    ...deckWorkspaceQuery(viewerId, chat),
    refetchInterval: (query) => (query.state.data?.generation ? 1900 : false),
    refetchIntervalInBackground: true,
  });
  const deck = result.data;
  const run = deck?.generation;
  const revision = deck?.revision ?? 0;
  const shouldAdvance = Boolean(run?.canAdvance);
  const stop = useMutation({
    mutationFn: stopDeckGeneration,
    onSuccess: () => void result.refetch(),
  });
  const wasRunning = useRef(false);
  useEffect(() => {
    if (shouldAdvance)
      void continueDeckGeneration({ data: { chat, revision } }).catch(() => {});
  }, [chat, revision, shouldAdvance, result.dataUpdatedAt]);
  useEffect(() => {
    if (!run && wasRunning.current) {
      void client.invalidateQueries({
        queryKey: designAccessQuery(viewerId).queryKey,
      });
      void client.invalidateQueries({
        queryKey: presentationProjectsQuery(viewerId).queryKey,
      });
    }
    wasRunning.current = Boolean(run);
  }, [run, client, viewerId]);
  const [chatOpen, setChatOpen] = useState(true);
  const toggleChat = useCallback(() => setChatOpen((open) => !open), []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 'h' ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        !(event.target instanceof Element) ||
        event.target.closest(
          'input, textarea, select, button, [contenteditable], [role="dialog"], [role="menu"]'
        )
      )
        return;
      event.preventDefault();
      toggleChat();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [toggleChat]);
  const chatToggle = (
    <ConversationToggle
      className={chatOpen ? 'round-chat-close' : 'round-chat-open'}
      open={chatOpen}
      controls="deck-conversation"
      shortcut="H"
      onClick={toggleChat}
    />
  );
  if (deck?.latest && deck.versions.length)
    return (
      <DeckEditor
        chat={chat}
        viewerId={viewerId}
        title={deck.title}
        latest={deck.latest}
        versions={deck.versions}
        outline={deck.outline}
        chatOpen={chatOpen}
        chatToggle={chatToggle}
        openChat={() => setChatOpen(true)}
        closeChat={() => setChatOpen(false)}
      />
    );
  return (
    <main className="flex min-h-0 min-w-0 flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Link
          to={presentations.to}
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label="Back to presentations"
        >
          <ArrowLeft />
        </Link>
        {deck?.outline && chatToggle}
        <div className="mr-auto min-w-0">
          {deck && (
            <ProjectMenu
              project={{ id: chat, kind: 'presentations' }}
              title={deck.title || title || 'Untitled presentation'}
              viewerId={viewerId}
              header
            />
          )}
        </div>
        <span
          className="flex items-center gap-2 text-xs text-muted-foreground"
          role="status"
        >
          {run ? (
            <>
              <Spinner className="motion-reduce:animate-none" /> Making slides ·{' '}
              {run.plan.filter(({ slide }) => slide).length} of{' '}
              {run.plan.length} written
            </>
          ) : (
            'Step 1 of 2 · Plan the slides'
          )}
        </span>
        <CreditGuide />
        {run && !chatOpen && (
          <Button
            size="sm"
            variant="outline"
            loading={stop.isPending}
            onClick={() => stop.mutate({ data: { chat, revision } })}
          >
            Stop · keep finished slides
          </Button>
        )}
      </header>
      {result.isPending ? (
        <div className="space-y-3 p-4">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : result.isError ? (
        <div className="space-y-3 p-4">
          <p role="alert">{errorMessage(result.error)}</p>
          <Button
            loading={result.isFetching}
            onClick={() => void result.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : run ? (
        <DeckMaking
          run={run}
          outline={deck?.outline ?? null}
          chat={chat}
          viewerId={viewerId}
          chatOpen={chatOpen}
          stopping={stop.isPending}
          error={stop.error ? errorMessage(stop.error) : ''}
          stop={() => stop.mutate({ data: { chat, revision } })}
        />
      ) : deck?.outline ? (
        <DeckOutline
          outline={deck.outline}
          initialRevision={deck.revision}
          viewerId={viewerId}
          chat={chat}
          chatOpen={chatOpen}
        />
      ) : (
        <p className="p-4 text-sm text-muted-foreground">
          This presentation has no saved outline or slides.
        </p>
      )}
    </main>
  );
}
