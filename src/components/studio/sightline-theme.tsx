import { SlidersHorizontal } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useStudioLook } from '@/stores/studio-look';
import { useThemeStore } from '@/stores/theme-store';

export function SightlineTheme() {
  const look = useStudioLook((s) => s.look);
  const save = useStudioLook((s) => s.save);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(look);
  const [scheme, setScheme] = useState<'dark' | 'light'>('dark');
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(look);
          setScheme(theme === 'light' ? 'light' : 'dark');
        }
        setOpen(next);
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Studio theme"
                />
              }
            />
          }
        >
          <SlidersHorizontal />
        </TooltipTrigger>
        <TooltipContent>Studio theme</TooltipContent>
      </Tooltip>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Studio theme</DialogTitle>
          <DialogDescription>
            Preview the studio’s appearance. Your exported designs won’t change.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 items-start gap-3">
          <LookOption
            label="Appearance"
            value={scheme}
            items={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            change={setScheme}
          />
          <LookOption
            label="Accent"
            value={draft.accent}
            items={[
              { value: 'signature', label: 'Hot pink' },
              { value: 'soft', label: 'Soft pink' },
            ]}
            change={(accent) => setDraft({ ...draft, accent })}
          />
          <LookOption
            label="Typeface"
            value={draft.font}
            items={[
              { value: 'google', label: 'Google Sans Flex' },
              { value: 'system', label: 'System sans' },
            ]}
            change={(font) => setDraft({ ...draft, font })}
          />
          <LookOption
            label="Corners"
            value={draft.corners}
            items={[
              { value: 'compact', label: 'Compact' },
              { value: 'soft', label: 'Soft' },
              { value: 'round', label: 'Round' },
            ]}
            change={(corners) => setDraft({ ...draft, corners })}
          />
        </div>
        <div
          data-theme-sample={scheme}
          data-sight-accent={draft.accent}
          data-sight-font={draft.font}
          data-sight-corners={draft.corners}
          className="sight-theme-example flex items-center justify-between border p-4"
        >
          <div>
            <p className="font-medium">Design workspace</p>
            <p className="text-xs">Theme preview</p>
          </div>
          <span className="rounded-md px-2 py-1 text-xs">Accent</span>
        </div>
        <DialogFooter>
          <Button
            onClick={() => {
              setTheme(scheme);
              save(draft);
              setOpen(false);
              toast.add({ title: 'Studio theme applied', timeout: 4000 });
            }}
          >
            Apply theme
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LookOption<T extends string>({
  label,
  value,
  items,
  change,
}: {
  label: string;
  value: T;
  items: { value: T; label: string }[];
  change: (value: T) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
      {label}
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next) change(next);
        }}
      >
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
