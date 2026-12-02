import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Share2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import {
  createDesignShare,
  getDesignShare,
  revokeDesignShare,
} from '@/lib/design-shares.functions';
import { errorMessage } from '@/lib/public-error';

export function ProjectShare({
  chat,
  id,
  viewerId,
}: {
  chat: string;
  id: string;
  viewerId: string;
}) {
  const [origin, setOrigin] = useState('');
  const [open, setOpen] = useState(false);
  const [privateFallback, setPrivateFallback] = useState('');
  const [copying, setCopying] = useState(false);
  const client = useQueryClient();
  const router = useRouter();
  const queryKey = ['design-share', viewerId, chat];
  const share = useQuery({
    queryKey,
    queryFn: () => getDesignShare({ data: chat }),
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  const change = useMutation({
    mutationFn: (enabled: boolean) =>
      enabled
        ? createDesignShare({ data: chat })
        : revokeDesignShare({ data: chat }),
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: (key) => {
      client.setQueryData(queryKey, key);
      toast.add({ title: key ? 'View link created' : 'View link turned off' });
    },
  });
  const link =
    origin && share.data
      ? new URL(
          router.buildLocation({ to: '/view', hash: share.data }).href,
          origin
        ).href
      : '';

  async function copy(value: string, privateLink = false) {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(value);
      toast.add({
        title: privateLink ? 'Private link copied' : 'View link copied',
      });
    } catch {
      if (privateLink) setPrivateFallback(value);
      else {
        const field = document.getElementById('project-view-link');
        if (field instanceof HTMLInputElement) {
          field.focus();
          field.select();
        }
        toast.add({
          title: 'Copy the selected address',
          description: 'Automatic copying didn’t work.',
        });
      }
    } finally {
      setCopying(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOrigin(window.location.origin);
        else {
          setPrivateFallback('');
          change.reset();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label="Share project"
            title="Share project"
          />
        }
      >
        <Share2 aria-hidden="true" />
        <span className="hidden lg:inline">Share</span>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-md">
        <DialogHeader className="pr-8">
          <DialogTitle>Share project</DialogTitle>
          <DialogDescription>
            Anyone with the view link can see the latest finished design. The
            conversation and editor stay private.
          </DialogDescription>
        </DialogHeader>
        {share.isPending ? (
          <Skeleton className="h-8 w-full" />
        ) : share.isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert">{errorMessage(share.error)}</p>
            <Button
              variant="outline"
              loading={share.isFetching}
              onClick={() => void share.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : link ? (
          <div className="grid gap-2 motion-safe:animate-change">
            <label htmlFor="project-view-link" className="font-medium">
              View-only link
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="project-view-link"
                className="min-w-0"
                value={link}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button
                loading={copying}
                disabled={change.isPending}
                onClick={() => void copy(link)}
              >
                Copy link
              </Button>
            </div>
            <Button
              variant="outline"
              className="justify-self-start"
              loading={change.isPending}
              onClick={() => change.mutate(false)}
            >
              Turn off link
            </Button>
            <p className="text-xs text-muted-foreground">
              Turning it off stops this address from opening the design.
            </p>
          </div>
        ) : (
          <Button
            className="justify-self-start"
            loading={change.isPending}
            onClick={() => change.mutate(true)}
          >
            Create view link
          </Button>
        )}
        {change.isError && (
          <p role="alert" className="text-destructive">
            {errorMessage(change.error)}
          </p>
        )}
        <div className="grid gap-2 border-t pt-2">
          <Button
            variant="link"
            className="justify-self-start"
            disabled={copying}
            onClick={() => {
              const href = router.buildLocation({
                to: '/studio/design/$designId',
                params: { designId: id },
              }).href;
              void copy(new URL(href, window.location.origin).href, true);
            }}
          >
            Copy private editing link
          </Button>
          {privateFallback && (
            <Input
              aria-label="Private editing link"
              value={privateFallback}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
