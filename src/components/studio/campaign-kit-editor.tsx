import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useFileUpload } from '@/hooks/use-file-upload';
import { kitInput, type IdeaKit } from '@/lib/campaign-ideas';
import { updateIdeaKit } from '@/lib/campaign-ideas.functions';
import { errorMessage } from '@/lib/public-error';

export function KitEditor({
  id,
  kit,
  busy,
  refresh,
}: {
  id: string;
  kit: IdeaKit;
  busy: boolean;
  refresh: () => Promise<void>;
}) {
  const fieldId = useId();
  const [name, setName] = useState(kit.name);
  const [colors, setColors] = useState(kit.colors.join(', '));
  const [fonts, setFonts] = useState(kit.fonts);
  const [style, setStyle] = useState(kit.style);
  const [file, setFile] = useState<File>();
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState('');
  const upload = useFileUpload();
  const save = useMutation({
    mutationFn: async () => {
      const next = kitInput.safeParse({
        name,
        colors: colors.split(/[\s,]+/).filter(Boolean),
        fonts,
        style,
      });
      if (!next.success) {
        setMessage(
          'Enter up to five colours as six-digit hex values, such as #234567.'
        );
        return false;
      }
      const logo = file
        ? (await upload.mutateAsync(file)).fileId
        : remove
          ? undefined
          : kit.logo;
      await updateIdeaKit({ data: { id, kit: { ...next.data, logo } } });
      await refresh();
      return true;
    },
    onSuccess: (saved) => {
      if (saved) {
        setFile(undefined);
        setRemove(false);
        setMessage('Brand kit saved. Unfold will use it for new media.');
      }
    },
  });
  return (
    <form
      className="grid max-w-2xl gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage('');
        save.mutate();
      }}
    >
      <div>
        <h2 className="font-heading text-xl font-semibold">Brand kit</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          All fields are optional. Your original evidence and previous media
          versions stay as they were.
        </p>
      </div>
      <fieldset
        disabled={busy || save.isPending}
        className="grid min-w-0 gap-4 sm:grid-cols-2 sm:items-start"
      >
        <label
          htmlFor={`${fieldId}-name`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Brand name
          <Input
            id={`${fieldId}-name`}
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-colors`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Colours
          <Input
            id={`${fieldId}-colors`}
            value={colors}
            placeholder="#234567, #F3E9D2"
            onChange={(event) => setColors(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-fonts`}
          className="grid gap-1.5 text-sm font-medium"
        >
          Fonts
          <Input
            id={`${fieldId}-fonts`}
            value={fonts}
            maxLength={120}
            onChange={(event) => setFonts(event.target.value)}
          />
        </label>
        <label
          htmlFor={`${fieldId}-style`}
          className="grid gap-1.5 text-sm font-medium sm:col-span-2"
        >
          Visual style
          <Textarea
            id={`${fieldId}-style`}
            value={style}
            maxLength={240}
            onChange={(event) => setStyle(event.target.value)}
          />
        </label>
        <div className="grid gap-2 sm:col-span-2">
          {kit.logoUrl && !remove && (
            <img
              src={kit.logoUrl}
              alt="Saved brand logo"
              width={72}
              height={48}
              className="h-12 w-[72px] object-contain"
            />
          )}
          <label
            htmlFor={`${fieldId}-logo`}
            className="grid gap-1.5 text-sm font-medium"
          >
            Upload logo
            <Input
              id={`${fieldId}-logo`}
              key={kit.logo ?? 'no-logo'}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setRemove(false);
              }}
            />
          </label>
          {(kit.logo || file) && !remove && (
            <Button
              size="sm"
              variant="ghost"
              className="justify-self-start"
              onClick={() => {
                setFile(undefined);
                setRemove(true);
              }}
            >
              Remove logo
            </Button>
          )}
        </div>
      </fieldset>
      <Button
        type="submit"
        className="justify-self-start"
        disabled={busy}
        loading={save.isPending}
      >
        {upload.isPending ? 'Uploading logo' : 'Save brand kit'}
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {save.error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(save.error)}
        </p>
      )}
    </form>
  );
}
