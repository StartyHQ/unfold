import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CreditGuide } from './credit-guide';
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
  if (deck?.latest && deck.versions.length)
    return (
      <DeckEditor
        chat={chat}
        viewerId={viewerId}
        title={deck.title}
        latest={deck.latest}
        versions={deck.versions}
      />
    );
  return (
    <main className="min-w-0 overflow-y-auto">
      <header className="flex min-h-12 flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Link
          to={presentations.to}
          className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
          aria-label="Back to presentations"
        >
          <ArrowLeft />
        </Link>
        <h1 className="mr-auto min-w-0 truncate text-sm font-semibold">
          {deck?.title || title || 'Untitled presentation'}
        </h1>
        <span className="text-xs text-muted-foreground">
          1 Outline → 2 Slides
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
        />
      ) : (
        <p className="p-4 text-sm text-muted-foreground">
          This presentation has no saved outline or slides.
        </p>
      )}
    </main>
  );
}
