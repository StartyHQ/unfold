import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useConversationFollow } from '@/hooks/use-conversation-follow';
import { designPageId } from '@/lib/design-studio';
import type { DeckMessage } from '@/lib/deck';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';
import {
  ConversationComposer,
  ConversationDisclaimer,
  ConversationHeader,
  ConversationHistory,
  ConversationInput,
  ConversationLog,
  ConversationPanel,
  ConversationSend,
  ScrollToBottom,
} from './conversation-panel';

export function DeckConversation({
  viewerId,
  chat,
  open,
  pastChats,
  onCloseEdge,
  messages,
  card,
  savedVersions,
  status,
  placeholder,
  controls,
  cost,
  suggestions,
  onSuggestion,
  pending,
  pendingLabel,
  disabled,
  error,
  onSend,
  renderReply,
}: {
  viewerId: string;
  chat: string;
  open: boolean;
  pastChats?: { open: boolean; onOpenChange: (open: boolean) => void };
  onCloseEdge?: () => void;
  messages: DeckMessage[];
  card?: ReactNode;
  savedVersions?: ReactNode;
  status?: ReactNode;
  placeholder: string;
  controls?: ReactNode;
  cost: string;
  suggestions?: readonly string[];
  onSuggestion?: (suggestion: string) => boolean;
  pending: boolean;
  pendingLabel: string;
  disabled: boolean;
  error?: string;
  onSend: (text: string) => Promise<void>;
  renderReply?: (message: DeckMessage) => ReactNode;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const projects = useQuery(presentationProjectsQuery(viewerId));
  const [draft, setDraft] = useState('');
  const [optimistic, setOptimistic] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const { thread, content, away, follow, onScroll, toBottom } =
    useConversationFollow();
  const generation = messages.findIndex(({ scope }) => scope === 'generate');
  const firstEdit = messages.findIndex(({ scope }) => scope !== 'outline');
  const cardIndex = generation >= 0 ? generation : firstEdit;
  async function send() {
    const text = draft.trim();
    if (!text || disabled || pending || optimistic) return;
    setOptimistic(text);
    follow();
    toBottom();
    try {
      await onSend(text);
      setDraft('');
    } catch {
      // The workspace shows the error; the prompt stays editable.
    } finally {
      setOptimistic('');
    }
  }
  return (
    <ConversationPanel
      id="deck-conversation"
      hidden={!open}
      onCloseEdge={onCloseEdge}
      className={
        open
          ? 'sight-workbench-chat flex flex-col'
          : 'sight-workbench-chat hidden'
      }
    >
      <ConversationHeader className="sight-chat-header">
        {!pastChats && <h2 className="text-sm font-medium">Conversation</h2>}
        <ConversationHistory
          title="Presentation history"
          open={pastChats?.open ?? historyOpen}
          onOpenChange={pastChats?.onOpenChange ?? setHistoryOpen}
          hideTrigger={Boolean(pastChats)}
        >
          {pastChats && (
            <Link
              to="/studio"
              search={{ product: 'presentations' }}
              className="block px-2 py-2 text-sm hover:bg-accent"
            >
              New presentation
            </Link>
          )}
          {projects.isPending ? (
            <p
              className="px-2 py-1.5 text-xs text-muted-foreground"
              role="status"
            >
              Finding presentations…
            </p>
          ) : projects.isError ? (
            <Button
              variant="ghost"
              size="sm"
              loading={projects.isFetching}
              onClick={() => void projects.refetch()}
            >
              Retry History
            </Button>
          ) : (
            <ul className="max-h-72 overflow-y-auto">
              {projects.data.map((entry) => {
                const id = designPageId(entry.chat);
                if (!id) return null;
                return (
                  <li key={entry.chat}>
                    <Link
                      to="/studio/presentations/$presentationId"
                      params={{ presentationId: id }}
                      aria-current={entry.chat === chat ? 'page' : undefined}
                      onClick={() =>
                        (pastChats?.onOpenChange ?? setHistoryOpen)(false)
                      }
                      className="block truncate rounded-md px-2 py-1.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-muted"
                    >
                      {entry.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </ConversationHistory>
      </ConversationHeader>
      <ConversationLog
        ref={thread}
        tabIndex={0}
        onScroll={onScroll}
        aria-busy={pending || undefined}
        className="sight-chat-thread flex-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div
          ref={content}
          className="flex flex-col gap-3 px-3 py-3 text-sm wrap-anywhere"
        >
          {messages.map((message, index) => (
            <div
              data-calm-reply={message.role === 'assistant' ? '' : undefined}
              key={`${messages.length - index}:${message.role}:${message.text.slice(0, 32)}`}
              className="flex min-w-0 flex-col gap-3"
            >
              {index === cardIndex && card}
              {message.role === 'user' ? (
                <p className="max-w-[92%] self-end rounded-lg bg-muted px-3 py-2 leading-5 whitespace-pre-wrap">
                  {message.text}
                </p>
              ) : (
                (renderReply?.(message) ?? (
                  <p className="leading-5">{message.text}</p>
                ))
              )}
            </div>
          ))}
          {optimistic && messages.at(-2)?.text !== optimistic && (
            <p className="max-w-[92%] self-end rounded-lg bg-muted px-3 py-2 leading-5 whitespace-pre-wrap">
              {optimistic}
            </p>
          )}
          {pending && (
            <p className="text-xs text-muted-foreground" role="status">
              {pendingLabel}
            </p>
          )}
          {cardIndex < 0 && card}
          {savedVersions}
        </div>
      </ConversationLog>
      <div className="sight-chat-dock flex w-full shrink-0 flex-col">
        {status}
        {open && away && <ScrollToBottom onClick={toBottom} input={input} />}
        {suggestions && suggestions.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1 py-1"
            aria-label="Suggested edits"
          >
            {suggestions.map((suggestion) => (
              <Button
                key={suggestion}
                variant="outline"
                size="sm"
                className="rounded-full"
                disabled={disabled || pending}
                onClick={() => {
                  if (onSuggestion?.(suggestion)) return;
                  setDraft(suggestion);
                  input.current?.focus();
                }}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        )}
        {error && (
          <p className="px-1 text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
        <ConversationComposer
          className="sight-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <ConversationInput
            compact
            ref={input}
            aria-label="Presentation message"
            placeholder={placeholder}
            value={draft}
            disabled={pending || disabled}
            maxLength={2200}
            rows={1}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <div className="flex flex-wrap items-center justify-end gap-1.5 px-2.5 pt-1 pb-2.5">
            {controls}
            <span
              className="ml-auto text-xs text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              {cost}
            </span>
            <ConversationSend
              loading={Boolean(optimistic) || pending}
              disabled={disabled || !draft.trim()}
              className="shrink-0 rounded-full"
            />
          </div>
        </ConversationComposer>
        <ConversationDisclaimer className="px-1 pt-1" />
      </div>
    </ConversationPanel>
  );
}
