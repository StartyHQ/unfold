import { Link2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';

export function PrivateProjectLink({ id }: { id: string }) {
  const [fallback, setFallback] = useState('');
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Copy private project link"
        title="Copy private project link"
        onClick={async () => {
          const link = new URL(
            `/studio/design/${encodeURIComponent(id)}`,
            window.location.origin
          ).href;
          try {
            await navigator.clipboard.writeText(link);
            toast.add({
              title: 'Private link copied',
              description: 'Only your account can open this project.',
              timeout: 4000,
            });
          } catch {
            setFallback(link);
          }
        }}
      >
        <Link2 />
      </Button>
      <Dialog
        open={Boolean(fallback)}
        onOpenChange={(open) => {
          if (!open) setFallback('');
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Private project link</DialogTitle>
            <DialogDescription>
              Only your account can open this project. Select the address to
              copy it.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={fallback}
            aria-label="Private project link"
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
