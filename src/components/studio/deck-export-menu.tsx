import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { exportDeck } from '@/lib/deck-export';
import { errorMessage } from '@/lib/public-error';

export function DeckExportMenu({
  title,
  deck,
  active,
}: {
  title: string;
  deck: Parameters<typeof exportDeck>[1];
  active: string;
}) {
  const save = useMutation({
    mutationFn: (format: 'pdf' | 'png' | 'html') =>
      exportDeck(title, deck, format, active),
    onSuccess: () => toast.add({ title: 'Download ready', type: 'success' }),
    onError: (error) =>
      toast.add({
        title: 'Couldn’t export presentation',
        description: errorMessage(error),
        type: 'error',
      }),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="sm" loading={save.isPending} />}
      >
        Export
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => save.mutate('pdf')}>
          PDF · All slides
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => save.mutate('png')}>
          PNG · This slide
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => save.mutate('html')}>
          HTML · All slides
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
