import { ChevronDown, Copy, Download } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import {
  designExportFile,
  downloadDesignFile,
  type DesignExport,
  type ExportFormat,
} from '@/lib/design-export';
import { errorMessage, PublicError } from '@/lib/public-error';

const visualFormats = [
  { format: 'png', label: 'PNG' },
  { format: 'jpg', label: 'JPG' },
  { format: 'svg', label: 'SVG with embedded PNG' },
  { format: 'pdf', label: 'PDF image snapshot' },
] as const;

export function DesignExportMenu({
  design,
  loading,
}: {
  design: DesignExport;
  loading: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState<ExportFormat | 'copy' | null>(null);
  const [dialog, setDialog] = useState<{ html: string } | null>(null);

  async function download(format: ExportFormat) {
    if (busy || loading) return;
    setBusy(format);
    try {
      const file = await designExportFile(format, design);
      const width = design.width <= 390 ? 'phone' : 'wide';
      const filename =
        format === 'jsx'
          ? 'UnfoldDesign.jsx'
          : `unfold-design${format === 'html' ? '' : `-${width}`}.${format}`;
      downloadDesignFile(file, filename);
      toast.add({ title: 'Download requested', description: filename });
    } catch (error) {
      toast.add({
        title: `Couldn’t export ${format === 'jsx' ? 'React code' : format.toUpperCase()}`,
        description: errorMessage(
          error instanceof PublicError || format === 'html' || format === 'jsx'
            ? error
            : new PublicError(
                'Try again, or use HTML + CSS to keep the original layout.'
              )
        ),
        type: 'error',
      });
    } finally {
      setBusy(null);
    }
  }

  async function copyHtml() {
    if (busy || loading) return;
    setBusy('copy');
    try {
      await navigator.clipboard.writeText(design.html);
      toast.add({ title: 'HTML copied' });
    } catch {
      setDialog({ html: design.html });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              ref={trigger}
              size="sm"
              variant="outline"
              loading={Boolean(busy) || loading}
            />
          }
        >
          <Download aria-hidden="true" />
          Export
          <ChevronDown aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Visual snapshots</DropdownMenuLabel>
            {visualFormats.map(({ format, label }) => (
              <DropdownMenuItem
                key={format}
                onClick={() => void download(format)}
              >
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Editable source</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => void download('html')}>
              HTML + CSS (.html)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void download('jsx')}>
              React component (.jsx)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void copyHtml()}>
              <Copy aria-hidden="true" /> Copy HTML
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent initialFocus={copyField} finalFocus={trigger}>
          <DialogHeader className="pr-7">
            <DialogTitle>Copy HTML manually</DialogTitle>
            <DialogDescription>
              Your browser didn’t allow automatic copying. Select and copy the
              HTML below. It includes the CSS and any loaded images.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            ref={copyField}
            aria-label="Design HTML"
            className="h-40 resize-y font-mono"
            value={dialog?.html ?? ''}
            onFocus={(event) => event.currentTarget.select()}
            spellCheck={false}
            readOnly
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
