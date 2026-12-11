import type { ComponentProps, ReactNode, Ref } from 'react';
import { cn } from 'cn';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  PanelLeft,
  PanelLeftClose,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';

export function ConversationPanel(props: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={cn('min-h-0 min-w-0 items-stretch', props.className)}
    />
  );
}

export function ConversationHeader(props: ComponentProps<'header'>) {
  return (
    <header
      {...props}
      className={cn(
        'flex shrink-0 items-center justify-between gap-2 px-2',
        props.className
      )}
    />
  );
}

export function ConversationHistory({
  children,
  title,
  triggerRef,
  finalFocus,
  ...props
}: Omit<ComponentProps<typeof Popover>, 'children'> & {
  children: ReactNode;
  title: string;
  triggerRef?: Ref<HTMLButtonElement>;
  finalFocus?: boolean;
}) {
  return (
    <Popover {...props}>
      <PopoverTrigger
        ref={triggerRef}
        render={
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-muted-foreground"
          />
        }
      >
        History <ChevronDown data-icon="inline-end" strokeWidth={1.5} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72 max-w-[calc(100vw-2rem)] gap-1"
        finalFocus={finalFocus}
      >
        <PopoverTitle className="sr-only">{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function ConversationLog(props: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      role="log"
      aria-label="Conversation"
      className={cn(
        'min-h-0 overflow-y-auto overscroll-contain',
        props.className
      )}
    />
  );
}

export function ConversationComposer(props: ComponentProps<'form'>) {
  return <form {...props} className={cn('flex flex-col', props.className)} />;
}

export function ConversationInput({
  compact,
  ...props
}: ComponentProps<'textarea'> & { compact?: boolean }) {
  return (
    <textarea
      {...props}
      enterKeyHint="send"
      className={cn(
        'block field-sizing-content w-full resize-none bg-transparent text-base outline-none placeholder:text-muted-foreground disabled:opacity-60',
        compact
          ? 'max-h-[min(22dvh,7rem)] min-h-10 px-3 pt-2.5 leading-5 sm:text-sm'
          : 'max-h-[40svh] px-4 pt-3.5 leading-6',
        props.className
      )}
    />
  );
}

export function ConversationSend({
  label,
  ...props
}: { label?: string } & ComponentProps<typeof Button>) {
  return (
    <Button
      {...props}
      type="submit"
      size={label ? 'default' : 'icon'}
      aria-label={label ?? 'Send'}
    >
      {label ?? <ArrowUp />}
    </Button>
  );
}

export function ConversationDisclaimer({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn('text-xs text-muted-foreground', className)}>
      {children ?? "You're chatting with AI. It can make mistakes."}
    </p>
  );
}

export function ConversationToggle({
  open,
  controls,
  shortcut,
  ...props
}: {
  open: boolean;
  controls: string;
  shortcut?: string;
} & ComponentProps<typeof Button>) {
  const label = open ? 'Collapse chat' : 'Expand chat';
  return (
    <Button
      {...props}
      variant="outline"
      size="sm"
      aria-label={label}
      aria-controls={controls}
      aria-expanded={open}
      aria-keyshortcuts={shortcut}
      title={shortcut ? `${label} (${shortcut})` : label}
    >
      {open ? (
        <PanelLeftClose aria-hidden="true" />
      ) : (
        <PanelLeft aria-hidden="true" />
      )}
    </Button>
  );
}

// Hand keyboard focus to the composer without opening a phone keyboard on a tap.
export function ScrollToBottom({
  onClick,
  input,
}: {
  onClick: () => void;
  input: { current: HTMLTextAreaElement | null };
}) {
  return (
    <button
      type="button"
      aria-label="Scroll to bottom"
      onClick={(event) => {
        onClick();
        if (event.detail === 0) input.current?.focus({ preventScroll: true });
      }}
      className="absolute bottom-full left-1/2 mb-3 flex size-7 -translate-x-1/2 items-center justify-center rounded-full bg-card text-muted-foreground shadow-sm ring-1 ring-foreground/10 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:animate-in motion-safe:fade-in"
    >
      <ArrowDown className="size-4" strokeWidth={1.75} />
    </button>
  );
}
