import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CreditGuide } from './credit-guide';
import { ConversationToggle } from './conversation-panel';
import { DeckOutline } from './deck-outline';
import { DeckEditor } from './deck-editor';
import { deckWorkspaceQuery } from '@/lib/decks.functions';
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
  const result = useQuery(deckWorkspaceQuery(viewerId, chat));
  const deck = result.data;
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
        <h1 className="mr-auto min-w-0 truncate text-sm font-semibold">
          {deck?.title || title || 'Untitled presentation'}
        </h1>
        <span className="text-xs text-muted-foreground">
          Step 1 of 2 · Plan the slides
        </span>
        <CreditGuide />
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
