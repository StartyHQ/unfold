/**
 * <SettingsLayout back={<Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Chats</Link>}
 *   value={search.section ?? null} onValueChange={(section) => navigate({ search: { section: section ?? undefined } })}
 *   sections={[{ id: 'general', label: 'General', icon: Settings2, content: <GeneralSettings /> },
 *     { id: 'personalisation', label: 'Personalisation', icon: History, content: <MemorySettings … /> },
 *     { id: 'account', label: 'Account', icon: CircleUser, content: <><AccountSettings /><ConnectedAccounts heading="h3" /></> }]} />
 * <SettingsSection title="Notifications">
 *   <SettingsRow label="Weekly summary" help="An email every Monday with what Coach did.">
 *     <Switch checked={weekly} onCheckedChange={(on) => save.mutate({ weekly: on })} />
 *   </SettingsRow>
 *   <SettingsRow variant="danger" label="Delete all chats" action="Delete all"
 *     confirm={{ title: 'Delete all chats?' }} onConfirm={() => wipe.mutate()} />
 * </SettingsSection>
 * <SettingsSection title="Memory">
 *   <SettingsRow label="What Coach remembers" help="Your name and goals. Tell Coach in a chat to change them.">
 *     <Link to="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Open chat</Link>
 *   </SettingsRow>
 * </SettingsSection>
 * Desktop: a 200 px list beside the open section; one section alone is a centred column. Phones: the list, then each section
 * as its own screen with a back button. `back` (the way out of settings) is a text link like the one above, so it sits
 * over the title, lined up with it.
 * A section's words go in its `description` or a row's `help`; its action sits at a row's right (size sm or default),
 * never full width.
 * <ConnectedAccounts /> brings its own heading (`heading="h3"` beside a section list) and shows nothing until the owner
 * turns a connector on: put it last in the Account section's content, never as a section or page of its own.
 * A row labels its control. Changes save at once, never with a Save button: the page's mutation shows toast.add({ title: 'Saved' }).
 */
import type { LucideIcon } from 'lucide-react';
import type { ReactElement, ReactNode, RefObject } from 'react';
import { Field } from '@base-ui/react/field';
import { cn } from 'cn';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

export type SettingsLayoutSection = {
  id: string;
  label: string;
  icon?: LucideIcon;
  content: ReactNode;
};

export type SettingsLayoutProps = {
  sections: SettingsLayoutSection[];
  title?: string;
  back?: ReactNode;
  value?: string | null;
  onValueChange?: (id: string | null) => void;
  className?: string;
};

type Confirm = {
  title: string;
  description?: string;
  finalFocus?: RefObject<HTMLElement | null>;
};

export type SettingsRowProps = {
  label: string;
  help?: string;
} & (
  | { variant?: 'default'; children: ReactNode }
  | {
      variant: 'danger';
      action: string;
      confirm: Confirm;
      onConfirm: () => void;
    }
);

const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
const PHONE = '(width < 48rem)';
const NAV_ROW = cn(
  'flex h-12 w-full items-center gap-3 text-left text-[15px] transition-colors md:h-8 md:gap-2 md:rounded-md md:px-2 md:text-[13px] md:text-muted-foreground md:hover:bg-muted md:hover:text-foreground md:data-active:bg-accent md:data-active:font-medium md:data-active:text-foreground',
  FOCUS
);
const SECTION_TITLE = 'text-sm leading-5 font-medium';
const NestedSection = createContext(false);

export function SettingsLayout({
  sections,
  title = 'Settings',
  back,
  value,
  onValueChange,
  className,
}: SettingsLayoutProps) {
  const [own, setOwn] = useState<string | null>(null);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useRef<HTMLElement | null>(null);
  const open = value === undefined ? own : value;
  const picked = sections.find((section) => section.id === open);
  const active = picked ?? sections[0];

  useEffect(() => {
    focusNext.current?.focus();
    focusNext.current = null;
  }, [picked?.id]);

  if (!active) return null;

  const select = (id: string | null) => {
    setOwn(id);
    onValueChange?.(id);
    // On phones the list and the screen swap; focus follows once a routed `value` has changed too.
    if (window.matchMedia(PHONE).matches)
      focusNext.current = id
        ? heading.current
        : (list.current?.querySelector<HTMLElement>(
            `[data-id="${CSS.escape(active.id)}"]`
          ) ?? null);
  };

  return (
    <div
      className={cn(
        'mx-auto w-full px-4 pt-4 pb-12 md:px-8 md:pt-10',
        sections.length === 1
          ? 'max-w-[calc(680px+--spacing(16))]'
          : 'max-w-5xl',
        className
      )}
    >
      {back ? (
        <div className={cn('mb-6', { 'max-md:hidden': picked })}>{back}</div>
      ) : null}
      <h1
        className={cn('font-heading text-2xl font-semibold tracking-tight', {
          'max-md:sr-only': picked,
        })}
      >
        {title}
      </h1>
      {sections.length === 1 ? (
        <div className="mt-6 flex flex-col gap-8">{active.content}</div>
      ) : (
        <div className="mt-4 md:mt-8 md:grid md:grid-cols-[200px_minmax(0,680px)] md:items-start md:gap-12">
          <nav
            aria-label={title}
            className={cn('md:sticky md:top-8', { 'max-md:hidden': picked })}
          >
            <ul
              ref={list}
              className="flex flex-col max-md:divide-y max-md:divide-border md:gap-px"
            >
              {sections.map((section) => {
                const Icon = section.icon;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      data-id={section.id}
                      data-active={section.id === active.id || undefined}
                      aria-current={section.id === picked?.id || undefined}
                      onClick={() => select(section.id)}
                      className={NAV_ROW}
                    >
                      {Icon ? (
                        <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                      ) : null}
                      <span className="truncate">{section.label}</span>
                      <ChevronRight
                        className="ml-auto size-4 shrink-0 text-muted-foreground md:hidden"
                        strokeWidth={1.75}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <section
            aria-labelledby={headingId}
            className={cn('flex min-w-0 flex-col', {
              'max-md:hidden': !picked,
            })}
          >
            <button
              type="button"
              onClick={() => select(null)}
              className={cn(
                '-ml-1.5 flex h-9 w-fit items-center gap-1 rounded-md pr-2 pl-1 text-sm text-muted-foreground transition-colors hover:text-foreground md:hidden',
                FOCUS
              )}
            >
              <ChevronLeft className="size-4" strokeWidth={1.75} />
              {title}
            </button>
            <h2
              ref={heading}
              id={headingId}
              tabIndex={-1}
              className="mt-2 font-heading text-xl font-semibold tracking-tight outline-none md:mt-0 md:text-lg"
            >
              {active.label}
            </h2>
            <div className="mt-6 flex flex-col gap-8">
              <NestedSection value>{active.content}</NestedSection>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  id,
  children,
}: {
  title: string;
  description?: string;
  id?: string;
  children: ReactNode;
}) {
  const nested = useContext(NestedSection);
  const titleId = useId();
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className="flex scroll-mt-20 flex-col"
    >
      <div className="flex flex-col gap-0.5 pb-2">
        {nested ? (
          <h3 id={titleId} className={SECTION_TITLE}>
            {title}
          </h3>
        ) : (
          <h2 id={titleId} className={SECTION_TITLE}>
            {title}
          </h2>
        )}
        {description ? (
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col divide-y divide-border border-t border-border [&>:is(a,button)]:my-3 [&>:is(a,button)]:self-start [&>p]:py-3">
        {children}
      </div>
    </section>
  );
}

export function SettingsRow(props: SettingsRowProps) {
  return (
    <Field.Root
      data-slot="settings-row"
      className="flex min-h-12 items-center justify-between gap-4 py-2"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <Field.Label
          nativeLabel={false}
          render={<span />}
          className="text-sm leading-5"
        >
          {props.label}
        </Field.Label>
        {props.help ? (
          <Field.Description className="text-[13px] leading-[18px] text-muted-foreground">
            {props.help}
          </Field.Description>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {props.variant === 'danger' ? (
          <ConfirmButton
            {...props.confirm}
            trigger={<Button variant="destructive" size="sm" />}
            action={props.action}
            onConfirm={props.onConfirm}
          >
            {props.action}
          </ConfirmButton>
        ) : (
          props.children
        )}
      </div>
    </Field.Root>
  );
}

export function ConfirmButton({
  trigger,
  children,
  title,
  description = 'This can’t be undone.',
  action,
  onConfirm,
  finalFocus,
}: Confirm & {
  trigger: ReactElement;
  children: ReactNode;
  action: string;
  onConfirm: () => void;
}) {
  const [state, setState] = useState<'closed' | 'open' | 'done'>('closed');
  return (
    <AlertDialog
      open={state === 'open'}
      onOpenChange={(open) => setState(open ? 'open' : 'closed')}
    >
      <AlertDialogTrigger render={trigger}>{children}</AlertDialogTrigger>
      <AlertDialogContent
        finalFocus={state === 'done' && finalFocus ? finalFocus : true}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setState('done');
              onConfirm();
            }}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
