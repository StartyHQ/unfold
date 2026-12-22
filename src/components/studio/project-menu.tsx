import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ChevronDown, Ellipsis } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { campaignsQuery } from '@/lib/campaigns.functions';
import { ideaCampaignQuery } from '@/lib/campaign-ideas.functions';
import { websiteCampaignQuery } from '@/lib/campaign-media.functions';
import {
  deleteStudioProject,
  renameStudioProject,
  type ManagedProject,
} from '@/lib/project-management.functions';
import { errorMessage } from '@/lib/public-error';
import { presentationProjectsQuery } from '@/lib/studio-products.functions';

export function ProjectMenu({
  project,
  title,
  viewerId,
  header = false,
  onHistory,
}: {
  project: ManagedProject;
  title: string;
  viewerId: string;
  header?: boolean;
  onHistory?: () => void;
}) {
  const [action, setAction] = useState<'rename' | 'delete' | null>(null);
  const [draft, setDraft] = useState(title);
  const client = useQueryClient();
  const navigate = useNavigate();
  const product =
    project.kind === 'designs' || project.kind === 'presentations'
      ? project.kind
      : 'campaigns';
  const key =
    product === 'designs'
      ? ['chats', 'conversational_agent', viewerId]
      : product === 'presentations'
        ? presentationProjectsQuery(viewerId).queryKey
        : campaignsQuery(viewerId).queryKey;
  function refresh() {
    void client.invalidateQueries({ queryKey: key, exact: true });
    if (project.kind === 'website') {
      void client.invalidateQueries({
        queryKey: websiteCampaignQuery(viewerId, project.id).queryKey,
      });
      void client.invalidateQueries({
        queryKey: ideaCampaignQuery(viewerId, project.id).queryKey,
      });
    }
    if (project.kind === 'presentations')
      void client.invalidateQueries({
        queryKey: ['deck-workspace', viewerId, project.id],
      });
    if (project.kind === 'legacy')
      void client.invalidateQueries({
        queryKey: ['campaign', viewerId, project.id],
      });
  }
  const rename = useMutation({
    mutationFn: () =>
      renameStudioProject({ data: { ...project, title: draft.trim() } }),
    onSuccess: () => {
      refresh();
      setAction(null);
      toast.add({ title: 'Project renamed' });
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteStudioProject({ data: project }),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: key, exact: true });
      client.setQueryData(key, (rows: { chat: string }[] | undefined) =>
        rows?.filter((row) => row.chat !== project.id)
      );
      if (header)
        await navigate({ to: '/studio', search: { product }, replace: true });
      refresh();
      setAction(null);
      toast.add({ title: 'Project deleted' });
    },
  });
  const confirmation = (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => setAction(null)}
        >
          Keep it
        </Button>
        <Button
          variant="destructive"
          loading={remove.isPending}
          onClick={() => remove.mutate()}
        >
          Delete
        </Button>
      </div>
      {remove.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(remove.error) || 'Couldn’t delete it. Try again.'}
        </p>
      )}
    </>
  );
  if (!header && action === 'delete')
    return (
      <div className="grid gap-2 rounded-xl bg-card p-3 motion-safe:animate-change">
        <p className="text-sm">
          Delete for good? Shared links stop working too.
        </p>
        {confirmation}
      </div>
    );
  const trigger: ReactNode = header ? (
    <>
      <span className="truncate">{title}</span>
      <ChevronDown aria-hidden className="shrink-0" />
    </>
  ) : (
    <Ellipsis aria-hidden />
  );
  return (
    <>
      {header && <h1 className="sr-only">{title}</h1>}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size={header ? 'lg' : 'icon-xl'}
              aria-label={
                header ? `${title}, project menu` : `Actions for ${title}`
              }
              className={header ? 'max-w-full min-w-0' : undefined}
            />
          }
        >
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={header ? 'start' : 'end'}>
          <DropdownMenuItem
            onClick={() => {
              rename.reset();
              setDraft(title);
              setAction('rename');
            }}
          >
            Rename
          </DropdownMenuItem>
          {onHistory && (
            <DropdownMenuItem onClick={onHistory}>Past chats</DropdownMenuItem>
          )}
          <DropdownMenuItem
            className="text-destructive"
            onClick={() => {
              remove.reset();
              setAction('delete');
            }}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={action === 'rename'}
        onOpenChange={(open) => {
          if (!open && !rename.isPending) setAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim() && !rename.isPending) rename.mutate();
            }}
          >
            <Input
              aria-label="Project name"
              maxLength={80}
              required
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            {rename.isError && (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(rename.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                type="submit"
                disabled={!draft.trim()}
                loading={rename.isPending}
              >
                Save name
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {header && (
        <Dialog
          open={action === 'delete'}
          onOpenChange={(open) => {
            if (!open && !remove.isPending) setAction(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete for good?</DialogTitle>
              <DialogDescription>
                Shared links stop working too.
              </DialogDescription>
            </DialogHeader>
            {confirmation}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
