import { useRef, useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { MessagesSquare, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function EditorShell({
  header,
  children,
  className,
}: {
  header: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [fullChat, setFullChat] = useState(false);
  const startY = useRef<number | null>(null);
  return (
    <main
      className={cn(
        'calm-ui calm-editor flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden',
        className
      )}
      data-full-chat={fullChat || undefined}
      onTouchStartCapture={(event) => {
        startY.current =
          event.target instanceof Element &&
          event.target.closest('.sight-chat-thread')
            ? (event.touches[0]?.clientY ?? null)
            : null;
      }}
      onTouchEndCapture={(event) => {
        const end = event.changedTouches[0]?.clientY;
        if (
          startY.current !== null &&
          end !== undefined &&
          startY.current - end > 42
        )
          setFullChat(true);
        startY.current = null;
      }}
    >
      <header className="calm-editor-header">{header}</header>
      <Button
        className="calm-mobile-chat-toggle"
        variant="secondary"
        size="icon-xl"
        aria-expanded={fullChat}
        aria-label={fullChat ? 'Close full chat' : 'Show full chat'}
        onClick={() => setFullChat(!fullChat)}
      >
        {fullChat ? <X /> : <MessagesSquare />}
      </Button>
      {children}
    </main>
  );
}

export function EditorTools({
  mode,
  onMode,
  edit,
  style,
  play,
  disabled,
}: {
  mode: 'edit' | 'style' | 'play' | null;
  onMode: (mode: 'edit' | 'style' | 'play' | null) => void;
  edit: ReactNode;
  style?: ReactNode;
  play: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="calm-editor-tools">
      {mode === 'style' && style}
      <div className="calm-editor-tool-row">
        {mode === 'edit' ? (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1">
              {edit}
            </div>
            <Button
              size="xl"
              variant="secondary"
              className="shrink-0"
              onClick={() => onMode(null)}
            >
              Done
            </Button>
          </>
        ) : (
          <>
            <Button
              size="xl"
              variant="ghost"
              disabled={disabled}
              onClick={() => onMode('edit')}
            >
              Edit
            </Button>
            <Button
              size="xl"
              variant="ghost"
              aria-pressed={mode === 'style'}
              onClick={() => onMode(mode === 'style' ? null : 'style')}
            >
              Style
            </Button>
            <Button
              size="xl"
              variant="ghost"
              aria-pressed={mode === 'play'}
              onClick={() => onMode(mode === 'play' ? null : 'play')}
            >
              Play
            </Button>
            {mode === 'play' && play}
          </>
        )}
      </div>
    </div>
  );
}
