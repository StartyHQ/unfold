import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { myChats, renameDesignProject } from '@/lib/chats.functions';
import { errorMessage } from '@/lib/public-error';

export function ProjectTitle({
  chat,
  title,
  viewerId,
}: {
  chat: string;
  title: string;
  viewerId: string | undefined;
}) {
  const query = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const rename = useMutation({
    mutationFn: () =>
      renameDesignProject({ data: { chat, title: draft.trim() } }),
    onSuccess: (result) => {
      const key = ['chats', 'conversational_agent', viewerId];
      void query.cancelQueries({ queryKey: key }, { silent: true }).then(() => {
        query.setQueryData<Awaited<ReturnType<typeof myChats>>>(
          key,
          (projects) =>
            projects?.map((entry) =>
              entry.chat === chat ? { ...entry, title: result.title } : entry
            )
        );
        void query.invalidateQueries({ queryKey: key, exact: true });
      });
      setOpen(false);
      toast.add({ title: 'Project renamed', timeout: 4000 });
    },
  });
  return (
    <div className="flex min-w-0 items-center gap-1">
      <h1 className="truncate text-sm font-medium" title={title}>
        {title}
      </h1>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) {
            rename.reset();
            setDraft(title);
          }
          setOpen(next);
        }}
      >
        <DialogTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Rename project"
              title="Rename project"
              className="shrink-0 text-muted-foreground"
            />
          }
        >
          <Pencil />
        </DialogTrigger>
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
              aria-label="Project title"
              maxLength={80}
              required
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            {rename.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {errorMessage(rename.error)}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="submit"
                disabled={!draft.trim()}
                loading={rename.isPending}
              >
                Save title
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
