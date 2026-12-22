import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useConnectors } from '@/hooks/use-connectors';
import { renderPlatformImage } from '@/lib/campaign-download';
import {
  confirmInstagramPublish,
  getInstagramDestination,
  getInstagramPublication,
  refreshInstagramPublication,
} from '@/lib/campaign-instagram.functions';
import { platformDraftInput, type PlatformDraft } from '@/lib/campaign-ideas';
import type { CampaignRun } from '@/lib/campaign-platform-media';
import { PublicError, errorMessage } from '@/lib/public-error';
import { uploadFile } from '@/lib/uploads';

export function CampaignInstagramPublish({
  campaign,
  idea,
  viewerId,
  media,
  draft,
  dirty,
}: {
  campaign: string;
  idea: string;
  viewerId: string;
  media: CampaignRun;
  draft: PlatformDraft;
  dirty: boolean;
}) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const destinationKey = ['campaign-instagram-destination', viewerId];
  const {
    connectors,
    connect,
    query: connections,
  } = useConnectors({
    onConnected: (item) => {
      if (item.toolkit === 'instagram')
        void client.invalidateQueries({ queryKey: destinationKey });
    },
  });
  const instagram = connectors.find((item) => item.toolkit === 'instagram');
  const destination = useQuery({
    queryKey: destinationKey,
    queryFn: () => getInstagramDestination(),
    enabled: instagram?.status === 'connected',
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  const account = destination.data?.account;
  const data = { campaign, idea };
  const statusKey = ['campaign-instagram-publication', viewerId, data];
  const publication = useQuery({
    queryKey: statusKey,
    queryFn: () => getInstagramPublication({ data }),
    retry: false,
  });
  const status = publication.data?.status;
  const verify = useMutation({
    mutationFn: () => refreshInstagramPublication({ data }),
    onSuccess: (value) => client.setQueryData(statusKey, value),
  });
  const publish = useMutation({
    mutationFn: async () => {
      if (!account || dirty || !media.url)
        throw new PublicError(
          'Review and save the Instagram draft before publishing.'
        );
      const approved = platformDraftInput.safeParse(draft);
      if (!approved.success)
        throw new PublicError(
          'Add a caption of up to 2,200 characters and save it first.'
        );
      const imageFile =
        media.kind === 'image'
          ? (
              await uploadFile(
                new File(
                  [
                    await renderPlatformImage(
                      media.url,
                      'instagram',
                      approved.data.artworkText,
                      !media.artwork?.cleanImage
                    ),
                  ],
                  'instagram-post.jpg',
                  { type: 'image/jpeg' }
                )
              )
            ).fileId
          : undefined;
      return confirmInstagramPublish({
        data: {
          ...data,
          media: media.id,
          accountId: account.id,
          draft: approved.data,
          imageFile,
        },
      });
    },
    onSuccess: (value) => {
      client.setQueryData(statusKey, value);
      setOpen(false);
    },
    onError: () => client.invalidateQueries({ queryKey: statusKey }),
  });

  if (!instagram && !publication.data)
    return connections.isError ? (
      <div className="grid gap-2">
        <p role="alert" className="text-sm text-muted-foreground">
          Couldn’t check your Instagram connection.
        </p>
        <Button
          size="xl"
          variant="outline"
          loading={connections.isFetching}
          onClick={() => void connections.refetch()}
        >
          Check Instagram connection
        </Button>
      </div>
    ) : null;
  if (status === 'published')
    return (
      <p role="status" className="px-2 text-sm font-medium">
        This post was published to @{publication.data?.username} on Instagram.
      </p>
    );

  const awaiting =
    status === 'preparing' || status === 'sending' || status === 'uncertain';
  const reconnect =
    instagram &&
    (instagram.status !== 'connected' || destination.data?.connect);
  const notice = verify.error ?? connect.error ?? destination.error;

  return (
    <div className="grid gap-2 pt-1">
      {publication.isError ? (
        <Button
          size="xl"
          variant="outline"
          loading={publication.isFetching}
          onClick={() => void publication.refetch()}
        >
          Reload Instagram status
        </Button>
      ) : (
        <>
          {status && (
            <p role="status" className="px-2 text-sm text-muted-foreground">
              {status === 'failed'
                ? 'Not sent. Instagram could not publish this post.'
                : status === 'uncertain'
                  ? 'Publication isn’t confirmed. Check the status before posting elsewhere.'
                  : 'Instagram publication is in progress. It hasn’t been confirmed.'}
            </p>
          )}
          {reconnect ? (
            <>
              <Button
                size="xl"
                variant="outline"
                loading={connect.isPending}
                onClick={() => connect.mutate('instagram')}
              >
                {instagram.status === 'not_connected'
                  ? 'Connect Instagram'
                  : 'Reconnect Instagram'}
              </Button>
              <p className="px-2 text-sm text-muted-foreground">
                Use an Instagram Business or Creator account to publish.
              </p>
            </>
          ) : awaiting ? (
            <Button
              size="xl"
              variant="outline"
              loading={verify.isPending}
              onClick={() => verify.mutate()}
            >
              Check Instagram status
            </Button>
          ) : account && publication.isSuccess ? (
            <Dialog
              open={open}
              onOpenChange={(next) => {
                if (!publish.isPending) {
                  setOpen(next);
                  if (next) publish.reset();
                }
              }}
            >
              <DialogTrigger
                render={
                  <Button
                    size="xl"
                    variant="outline"
                    disabled={dirty || !draft.caption.trim()}
                  />
                }
              >
                Publish to Instagram
              </DialogTrigger>
              <DialogContent
                className="max-h-[85dvh] overflow-y-auto"
                showCloseButton={!publish.isPending}
              >
                <DialogHeader>
                  <DialogTitle>Publish to @{account.username}?</DialogTitle>
                  <DialogDescription>
                    Send{' '}
                    {media.kind === 'video'
                      ? 'the selected video as a Reel'
                      : 'the selected artwork as a single image'}{' '}
                    with this saved caption.
                  </DialogDescription>
                </DialogHeader>
                <p className="max-h-36 overflow-y-auto rounded-md bg-muted p-3 wrap-break-word whitespace-pre-wrap">
                  {draft.caption}
                </p>
                {publish.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {errorMessage(publish.error)}
                  </p>
                )}
                <DialogFooter>
                  <Button
                    variant="outline"
                    disabled={publish.isPending}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    loading={publish.isPending}
                    onClick={() => publish.mutate()}
                  >
                    Publish now
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : destination.isError ? (
            <Button
              size="xl"
              variant="outline"
              loading={destination.isFetching}
              onClick={() => void destination.refetch()}
            >
              Check Instagram connection
            </Button>
          ) : instagram?.status === 'connected' &&
            (destination.isFetching || publication.isPending) ? (
            <Button size="xl" variant="outline" loading>
              Checking Instagram
            </Button>
          ) : null}
          {account && !awaiting && dirty && (
            <p className="px-2 text-sm text-muted-foreground">
              Save your edits before publishing.
            </p>
          )}
        </>
      )}
      {notice && (
        <p role="alert" className="px-2 text-sm text-destructive">
          {errorMessage(notice)}
        </p>
      )}
    </div>
  );
}
