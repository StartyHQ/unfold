/**
 * <AccountButton settingsTo="/settings" signInTo="/sign-in"
 *   accounts={<Link to="/settings" search={{ section: 'account' }} hash="connected-accounts" />} />
 * Signed in: a 24 px avatar and the name in one 32 px row, opening Settings, Connected accounts and Sign out.
 * `accounts` links to the settings section holding <ConnectedAccounts />; without it the menu has no such item.
 * Nobody signed in: a quiet Sign in link, or nothing in an app without sign-in. The shell hides the name in a rail
 * and on phones.
 */
import type { LinkProps } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { Link, useRouteContext } from '@tanstack/react-router';
import { cn } from 'cn';
import { CreditCard, LogOut, Plug, Settings } from 'lucide-react';
import { useState } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSignInChange } from '@/hooks/use-sign-in-change';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import { toast } from '@/components/ui/toast';
import { useDesignDraft } from '@/stores/design-draft';

const ROW =
  'flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

export function AccountButton({
  settingsTo,
  signInTo,
  accounts,
  tone = 'default',
}: {
  settingsTo?: LinkProps['to'];
  signInTo?: LinkProps['to'];
  accounts?: ReactElement;
  tone?: 'default' | 'inverse';
}) {
  const { viewer } = useRouteContext({ from: '__root__' });
  const signInChange = useSignInChange();
  const [signingOut, setSigningOut] = useState(false);
  const inverse = tone === 'inverse';
  const inverseRow =
    'text-landing-paper hover:bg-landing-paper/15 hover:text-landing-paper focus-visible:ring-landing-paper';

  if (!viewer)
    return signInTo ? (
      <Link to={signInTo} className={cn(ROW, { [inverseRow]: inverse })}>
        Sign in
      </Link>
    ) : null;

  const name = viewer.name || viewer.email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={signingOut}
        aria-label={signingOut ? 'Signing out' : `Account menu for ${name}`}
        className={cn(ROW, inverse ? inverseRow : 'text-foreground')}
      >
        <Avatar size="sm">
          <AvatarFallback
            className={cn('text-[11px]', {
              'bg-sky-board text-landing-deep': inverse,
            })}
          >
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <span data-slot="account-name" className="truncate">
          {signingOut ? 'Signing out…' : name}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="bottom" className="w-56">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
          {viewer.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {settingsTo ? (
          <DropdownMenuItem render={<Link to={settingsTo} />}>
            <Settings strokeWidth={1.75} />
            Settings
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem render={<Link to="/my-plan" />}>
          <CreditCard strokeWidth={1.75} />
          My plan
        </DropdownMenuItem>
        {accounts ? (
          <DropdownMenuItem render={accounts}>
            <Plug strokeWidth={1.75} />
            Connected accounts
          </DropdownMenuItem>
        ) : null}
        {settingsTo || accounts ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem
          onClick={async () => {
            setSigningOut(true);
            try {
              const result = await authClient.signOut();
              if (result.error) throw result.error;
              useDesignDraft.setState({ prompt: '', format: 'desktop' });
              await signInChange('signed_out', '/');
            } catch (error) {
              toast.add({
                title: 'Couldn’t sign out',
                description: authErrorMessage(error),
                type: 'error',
              });
            } finally {
              setSigningOut(false);
            }
          }}
        >
          <LogOut strokeWidth={1.75} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function initials(name: string) {
  const words = name.split(/[\s@._-]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}
