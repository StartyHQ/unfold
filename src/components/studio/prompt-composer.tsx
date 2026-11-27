/**
 * <PromptComposer value={prompt} onValueChange={setPrompt} onSubmit={() => start.mutate()} maxLength={4000}
 *   placeholder="Describe the shot: subject, place, light and camera move" options={<OptionPicker … />}
 *   attachments={refs} onAttach={(file) => setRefs((current) => [...current, file])} onRemoveAttachment={remove}
 *   onAttachError={(title) => toast.add({ title })} submit={{ label: 'Make video', busy: start.isPending }} dock />
 * Inside StudioPanel's form: <PromptComposer layout="card" … /> (the panel submits it).
 * An empty submit keeps Generate lit: it focuses the prompt and says what's missing.
 */
import type { ClipboardEvent, KeyboardEvent, ReactNode } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from 'cn';
import { Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { toDataUrl } from '@/lib/media';
import { uuidv7 } from '@/lib/uuidv7';

export type GenerateButtonProps = {
  label?: string;
  cost?: { amount: number; unit: string };
  busy?: boolean;
  disabled?: boolean;
  size?: 'bar' | 'block';
  type?: 'submit' | 'button';
  onClick?: () => void;
  className?: string;
};

export type ComposerAttachment = {
  id: string;
  name: string;
  src: string;
};

export type PromptComposerProps = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  label?: string;
  maxLength?: number;
  attachments?: ComposerAttachment[];
  onAttach?: (file: ComposerAttachment) => void;
  onRemoveAttachment?: (id: string) => void;
  onAttachError?: (message: string) => void;
  maxAttachments?: number;
  options?: ReactNode;
  submit?: GenerateButtonProps;
  dock?: boolean;
  autoFocus?: boolean;
  className?: string;
} & (
  | { layout?: 'bar'; onSubmit: () => void }
  | { layout: 'card'; onSubmit?: undefined }
);

const numbers = new Intl.NumberFormat('en-US');

export function GenerateButton({
  label = 'Generate',
  cost,
  busy = false,
  disabled = false,
  size = 'bar',
  type = 'submit',
  onClick,
  className,
}: GenerateButtonProps) {
  const amount = cost ? numbers.format(cost.amount) : null;
  // In the panel the cost takes a second line, so the label never truncates beside the count.
  const stacked = size === 'block' && cost;
  return (
    <Button
      type={type}
      size="lg"
      loading={busy}
      disabled={disabled}
      onClick={onClick}
      aria-label={cost ? `${label}, ${amount} ${cost.unit}` : undefined}
      className={cn(
        'min-w-0',
        { 'w-full': size === 'block', 'flex-col gap-0 leading-tight': stacked },
        className
      )}
    >
      <span className="min-w-0 truncate">{label}</span>
      {cost ? (
        <span
          aria-hidden="true"
          className={cn(
            'shrink-0 font-medium text-primary-foreground/70 tabular-nums',
            stacked
              ? 'text-[11px]'
              : 'border-l border-primary-foreground/25 pl-2'
          )}
        >
          {amount} {cost.unit}
        </span>
      ) : null}
    </Button>
  );
}

export function PromptComposer({
  value,
  onValueChange,
  onSubmit,
  placeholder,
  label = 'Prompt',
  layout = 'bar',
  maxLength,
  attachments = [],
  onAttach,
  onRemoveAttachment,
  onAttachError,
  maxAttachments,
  options,
  submit,
  dock = false,
  autoFocus = false,
  className,
}: PromptComposerProps) {
  const id = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [reading, setReading] = useState<{ id: string; name: string }[]>([]);
  const [asked, setAsked] = useState(false);
  const counted =
    maxLength !== undefined && value.length > maxLength * 0.8
      ? `${numbers.format(value.length)}/${numbers.format(maxLength)}`
      : null;
  const card = layout === 'card';
  const tile = card ? 'bg-background' : 'bg-muted';
  const empty = value.trim() === '';
  const hint =
    asked && (empty || reading.length > 0)
      ? empty
        ? 'Write a prompt first.'
        : 'Wait until your images are added.'
      : null;

  useEffect(() => {
    if (autoFocus) textarea.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  async function attach(files: File[]) {
    if (!onAttach || files.length === 0) return;
    const room =
      maxAttachments === undefined
        ? files.length
        : maxAttachments - attachments.length - reading.length;
    const picked = files
      .slice(0, Math.max(0, room))
      .map((file) => ({ id: uuidv7(), file }));
    if (picked.length < files.length) {
      onAttachError?.(
        maxAttachments === 1
          ? 'You can add one image.'
          : `You can add up to ${maxAttachments} images.`
      );
    }
    setReading((current) => [
      ...current,
      ...picked.map((item) => ({ id: item.id, name: item.file.name })),
    ]);
    await Promise.all(
      picked.map(async ({ id: fileId, file }) => {
        let src: string;
        try {
          src = await toDataUrl(file);
        } catch {
          onAttachError?.(
            `Couldn't add ${file.name}. Use a JPEG, PNG or WebP image.`
          );
          return;
        } finally {
          setReading((current) => current.filter((item) => item.id !== fileId));
        }
        onAttach({ id: fileId, name: file.name, src });
      })
    );
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Safari ends IME composition before keydown, so the committing Enter arrives with keyCode 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    const form = event.currentTarget.form;
    if (!form) return onSubmit?.();
    const generate = form.querySelector('button[type="submit"]');
    if (generate?.matches(':disabled, [aria-disabled="true"]')) return;
    form.requestSubmit();
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (!onAttach) return;
    const images = Array.from(event.clipboardData.files).filter((file) =>
      file.type.startsWith('image/')
    );
    if (images.length === 0) return;
    event.preventDefault();
    void attach(images);
  }

  const references =
    onAttach || attachments.length > 0 ? (
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {attachments.map((item) => (
          <div
            key={item.id}
            className={cn(
              'relative size-14 overflow-hidden rounded-lg ring-1 ring-foreground/10',
              tile
            )}
          >
            <img
              src={item.src}
              alt={item.name}
              className="size-full object-cover"
            />
            {onRemoveAttachment ? (
              <button
                type="button"
                aria-label={`Remove ${item.name}`}
                onClick={() => onRemoveAttachment(item.id)}
                className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/60 text-white outline-none hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        ))}
        {reading.map((item) => (
          <div
            key={item.id}
            className={cn(
              'flex size-14 animate-pulse items-center justify-center rounded-lg text-muted-foreground ring-1 ring-foreground/10',
              tile
            )}
          >
            <Spinner aria-label={`Adding ${item.name}`} />
          </div>
        ))}
        {onAttach &&
        (maxAttachments === undefined ||
          attachments.length + reading.length < maxAttachments) ? (
          <label
            className={cn(
              'flex size-14 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/50',
              tile
            )}
          >
            <Plus className="size-5" strokeWidth={1.5} />
            <span className="sr-only">Add images</span>
            <input
              type="file"
              accept="image/*"
              multiple={maxAttachments !== 1}
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = '';
                void attach(files);
              }}
            />
          </label>
        ) : null}
      </div>
    ) : null;

  const field = (
    <textarea
      ref={textarea}
      id={`${id}-prompt`}
      value={value}
      placeholder={placeholder}
      maxLength={maxLength}
      aria-label={card ? undefined : label}
      aria-describedby={counted ? `${id}-count` : undefined}
      onChange={(event) => {
        setAsked(false);
        onValueChange(event.target.value);
      }}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      className={cn(
        'block field-sizing-content max-h-[40svh] w-full resize-none bg-transparent placeholder:text-muted-foreground focus-visible:outline-none',
        card
          ? 'min-h-24 text-sm leading-5'
          : 'min-h-12 px-1 text-base leading-6'
      )}
    />
  );

  if (card) {
    return (
      <div
        className={cn(
          'rounded-lg bg-muted p-3 focus-within:ring-2 focus-within:ring-ring/40',
          className
        )}
      >
        <label
          htmlFor={`${id}-prompt`}
          className="mb-1.5 block text-xs font-medium text-muted-foreground"
        >
          {label}
        </label>
        {references}
        {field}
        {counted ? (
          <p
            id={`${id}-count`}
            className="mt-1 text-right text-xs text-muted-foreground tabular-nums"
          >
            {counted}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (submit?.disabled || submit?.busy) return;
        if (empty || reading.length > 0) {
          setAsked(true);
          textarea.current?.focus();
          return;
        }
        setAsked(false);
        onSubmit?.();
      }}
      className={cn(
        'w-full max-w-3xl rounded-2xl bg-card p-3 ring-1 ring-foreground/8 focus-within:ring-2 focus-within:ring-ring/40 md:p-4',
        dock &&
          'sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mx-auto bg-card/95 backdrop-blur-sm md:bottom-4',
        className
      )}
    >
      <label
        htmlFor={`${id}-prompt`}
        className="mb-2 block px-1 text-sm font-medium"
      >
        {label}
      </label>
      {references}
      {field}
      <div className="mt-3 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <div className="-m-0.5 flex min-w-0 flex-1 [scrollbar-width:none] flex-nowrap items-center gap-1.5 overflow-x-auto p-0.5 sm:flex-wrap">
          {options}
        </div>
        <div className="flex shrink-0 items-center">
          {/* Stays mounted: a live region added along with its message is not read out. */}
          <span
            aria-live="polite"
            className="text-xs text-muted-foreground not-empty:mr-3"
          >
            {hint}
          </span>
          {counted ? (
            <span
              id={`${id}-count`}
              className="mr-3 text-xs text-muted-foreground tabular-nums"
            >
              {counted}
            </span>
          ) : null}
          <GenerateButton
            {...submit}
            type="submit"
            className={cn('w-full sm:w-auto', submit?.className)}
          />
        </div>
      </div>
    </form>
  );
}
