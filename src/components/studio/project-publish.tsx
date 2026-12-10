import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe } from 'lucide-react';
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  getDesignSite,
  publishDesignSite,
  unpublishDesignSite,
} from '@/lib/design-sites.functions';
import { publishSiteInput, suggestedSiteSlug } from '@/lib/design-sites';
import { errorMessage } from '@/lib/public-error';

type Site = Awaited<ReturnType<typeof getDesignSite>>;

export function ProjectPublish({
  chat,
  title,
  viewerId,
  dirty,
}: {
  chat: string;
  title: string;
  viewerId: string;
  dirty: boolean;
}) {
  const [origin, setOrigin] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const queryKey = ['design-site', viewerId, chat];
  const site = useQuery({
    queryKey,
    queryFn: () => getDesignSite({ data: chat }),
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) setOrigin(window.location.origin);
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            aria-label="Publish site"
            title="Publish site"
          />
        }
      >
        <Globe aria-hidden="true" />
        <span className="hidden lg:inline">Publish</span>
      </DialogTrigger>
      <DialogContent
        showCloseButton={!busy}
        className="max-h-[calc(100dvh-2rem)] overflow-auto sm:max-w-md"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Publish site</DialogTitle>
          <DialogDescription>
            Publish the newest saved design as a standalone website. Later
            design changes won’t appear there until you choose Update site.
          </DialogDescription>
        </DialogHeader>
        {site.isPending ? (
          <div className="grid gap-3" aria-label="Getting site details">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : site.isError ? (
          <div className="grid justify-items-start gap-2">
            <p role="alert">{errorMessage(site.error)}</p>
            <Button
              variant="outline"
              loading={site.isFetching}
              onClick={() => void site.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : (
          <PublishForm
            key={site.data?.revision ?? 'new'}
            site={site.data}
            chat={chat}
            defaultTitle={title}
            origin={origin}
            dirty={dirty}
            onBusy={setBusy}
            onSaved={(result) => client.setQueryData(queryKey, result)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PublishForm({
  site,
  chat,
  defaultTitle,
  origin,
  dirty,
  onBusy,
  onSaved,
}: {
  site: Site;
  chat: string;
  defaultTitle: string;
  origin: string;
  dirty: boolean;
  onBusy: (busy: boolean) => void;
  onSaved: (site: Site) => void;
}) {
  const [slug, setSlug] = useState(
    site?.slug ?? suggestedSiteSlug(defaultTitle)
  );
  const [title, setTitle] = useState(site?.title ?? defaultTitle);
  const [description, setDescription] = useState(site?.description ?? '');
  const [noindex, setNoindex] = useState(site?.noindex ?? false);
  const [validation, setValidation] = useState('');
  const [confirm, setConfirm] = useState(false);
  const live = Boolean(site?.publishedAt);
  const link =
    live && site && origin ? new URL(`/p/${site.slug}`, origin).href : '';
  const publish = useMutation({
    mutationFn: (data: Parameters<typeof publishDesignSite>[0]['data']) =>
      publishDesignSite({ data }),
    onMutate: () => onBusy(true),
    onSuccess: (result) => {
      onSaved(result);
      toast.add({ title: live ? 'Site updated' : 'Site published' });
    },
    onSettled: () => onBusy(false),
  });
  const unpublish = useMutation({
    mutationFn: (revision: string) =>
      unpublishDesignSite({ data: { chat, revision } }),
    onMutate: () => onBusy(true),
    onSuccess: (result) => {
      onSaved(result);
      toast.add({ title: 'Site unpublished' });
    },
    onSettled: () => onBusy(false),
  });
  const busy = publish.isPending || unpublish.isPending;
  if (confirm && site) {
    return (
      <div className="grid gap-3 motion-safe:animate-change">
        <p>
          Unpublish this site? Visitors will see a “Site not found” page. Your
          design and Share link won’t change.
        </p>
        {unpublish.error && (
          <p role="alert" className="text-destructive">
            {errorMessage(unpublish.error)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setConfirm(false)}
          >
            Keep published
          </Button>
          <Button
            variant="destructive"
            loading={unpublish.isPending}
            onClick={() => unpublish.mutate(site.revision)}
          >
            Unpublish
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || dirty) return;
        setValidation('');
        const result = publishSiteInput.safeParse({
          chat,
          slug: slug.trim(),
          title,
          description,
          noindex,
          revision: site?.revision ?? null,
        });
        if (!result.success) {
          setValidation(
            result.error.issues[0]?.path[0] === 'slug'
              ? 'Use 3–63 lowercase letters or numbers, separated by single hyphens.'
              : 'Enter a page title and check that the description is at most 160 characters.'
          );
          return;
        }
        publish.mutate(result.data);
      }}
    >
      {link && (
        <div className="grid gap-1 rounded-lg border p-3">
          <p className="font-medium">Published</p>
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="wrap-anywhere text-primary underline underline-offset-4"
          >
            {link}
          </a>
        </div>
      )}
      <div className="grid gap-1.5">
        <label htmlFor="publish-slug" className="font-medium">
          Site address
        </label>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-muted-foreground">
            /p/
          </span>
          <Input
            id="publish-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            maxLength={63}
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy}
            readOnly={Boolean(site)}
            required
          />
        </div>
        {site && (
          <p className="text-xs text-muted-foreground">
            This address stays the same when you update or republish.
          </p>
        )}
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="publish-title" className="font-medium">
          Page title
        </label>
        <Input
          id="publish-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={80}
          disabled={busy}
          required
        />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="publish-description" className="font-medium">
          Search and link description
        </label>
        <Textarea
          id="publish-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={160}
          rows={2}
          disabled={busy}
          placeholder="What visitors will find on this page"
        />
        <p className="text-xs text-muted-foreground">
          The first image is used for link previews and the tab icon.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="publish-noindex"
          checked={noindex}
          disabled={busy}
          onCheckedChange={(value) => setNoindex(value === true)}
        />
        <label htmlFor="publish-noindex">
          Ask search engines not to list this site
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Anyone with the public address can open the published copy.
      </p>
      {dirty && (
        <p role="status">
          Save or discard your design edits before publishing.
        </p>
      )}
      {validation && (
        <p role="alert" className="text-destructive">
          {validation}
        </p>
      )}
      {publish.error && (
        <p role="alert" className="text-destructive">
          {errorMessage(publish.error)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {live && (
          <>
            <Button
              variant="ghost"
              className="mr-auto text-destructive"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Unpublish
            </Button>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              Open site
            </a>
          </>
        )}
        <Button type="submit" disabled={dirty} loading={publish.isPending}>
          {live ? 'Update site' : 'Publish'}
        </Button>
      </div>
    </form>
  );
}
