import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  configureDeckShare,
  getDeckShare,
  revokeDesignShare,
} from '@/lib/design-shares.functions';
import { errorMessage } from '@/lib/public-error';

const subscribeOrigin = () => () => {};
const currentOrigin = () => window.location.origin;
const noOrigin = () => '';

export function DeckShareDialog({ chat }: { chat: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const origin = useSyncExternalStore(subscribeOrigin, currentOrigin, noOrigin);
  const client = useQueryClient();
  const key = ['deck-share', chat];
  const share = useQuery({
    queryKey: key,
    queryFn: () => getDeckShare({ data: chat }),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: ({
      allowDownload,
      rotate,
    }: {
      allowDownload: boolean;
      rotate?: boolean;
    }) =>
      configureDeckShare({
        data: { chat, allowDownload, rotate: rotate ?? false },
      }),
    onSuccess: (data) => {
      client.setQueryData(key, data);
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const revoke = useMutation({
    mutationFn: () => revokeDesignShare({ data: chat }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: (err) => setError(errorMessage(err)),
  });
  async function copy(mode?: 'present') {
    const current = share.data?.key;
    if (!current) return;
    const link = new URL('/view', window.location.origin);
    if (mode) link.searchParams.set('mode', mode);
    link.hash = current;
    try {
      await navigator.clipboard.writeText(link.href);
      toast.add({ title: 'Link copied', type: 'success' });
    } catch {
      setError(
        'Couldn’t copy the link. Select and copy it from the link field.'
      );
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setError('');
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Share
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share presentation</DialogTitle>
          <DialogDescription>
            Anyone with this unlisted link can see the latest saved slides.
            Speaker notes stay private.
          </DialogDescription>
        </DialogHeader>
        {share.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : share.isError && !share.data ? (
          <div className="space-y-2">
            <p role="alert">{errorMessage(share.error)}</p>
            <Button
              variant="outline"
              loading={share.isFetching}
              onClick={() => void share.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          share.data && (
            <>
              {share.data.key ? (
                <>
                  <label
                    className="flex items-center justify-between gap-3 text-sm"
                    htmlFor="deck-allow-download"
                  >
                    Allow PDF download
                    <Switch
                      id="deck-allow-download"
                      checked={share.data.paid && share.data.allowDownload}
                      disabled={
                        !share.data.paid || save.isPending || revoke.isPending
                      }
                      onCheckedChange={(allowDownload) => {
                        setError('');
                        save.mutate({ allowDownload });
                      }}
                    />
                  </label>
                  {!share.data.paid && (
                    <p className="text-xs text-muted-foreground">
                      Free links show every slide without a PDF download.
                    </p>
                  )}
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    View link
                    <input
                      className="h-8 w-full rounded-md border bg-background px-2 text-foreground"
                      readOnly
                      value={
                        origin
                          ? new URL(`/view#${share.data.key}`, origin).href
                          : ''
                      }
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      onClick={() => void copy()}
                      disabled={revoke.isPending || save.isPending}
                    >
                      Copy link
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void copy('present')}
                      disabled={revoke.isPending || save.isPending}
                    >
                      Copy presentation link
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                    <Button
                      variant="ghost"
                      loading={save.isPending}
                      disabled={revoke.isPending}
                      onClick={() => {
                        setError('');
                        if (share.data)
                          save.mutate({
                            allowDownload: share.data.allowDownload,
                            rotate: true,
                          });
                      }}
                    >
                      Replace link
                    </Button>
                    <Button
                      variant="ghost"
                      loading={revoke.isPending}
                      disabled={save.isPending}
                      onClick={() => {
                        setError('');
                        revoke.mutate();
                      }}
                    >
                      Turn off link
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  loading={save.isPending}
                  onClick={() => {
                    setError('');
                    save.mutate({ allowDownload: true });
                  }}
                >
                  Create view link
                </Button>
              )}
            </>
          )
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
