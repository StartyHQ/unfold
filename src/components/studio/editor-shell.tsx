import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

const EditorSlots = createContext<{
  tools: HTMLDivElement | null;
  edit: HTMLDivElement | null;
  style: HTMLElement | null;
} | null>(null);

export function EditorShell({
  header,
  children,
  className,
}: {
  header: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const [edit, setEdit] = useState<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<HTMLElement | null>(null);
  return (
    <EditorSlots.Provider value={{ tools, edit, style }}>
      <main
        className={cn(
          'calm-ui calm-editor flex h-dvh min-h-0 min-w-0 flex-col overflow-hidden',
          className
        )}
      >
        <header className="calm-editor-header">
          {header}
          <div ref={setTools} className="round-tools-slot" />
        </header>
        <div ref={setEdit} className="round-edit-slot" />
        <div className="round-editor-body">
          {children}
          <aside
            ref={setStyle}
            className="round-style-slot"
            aria-label="Style"
          />
        </div>
      </main>
    </EditorSlots.Provider>
  );
}

export function EditorTools({
  mode,
  onMode,
  edit,
  style,
  play,
  disabled,
}: {
  mode: 'edit' | 'style' | 'play' | null;
  onMode: (mode: 'edit' | 'style' | 'play' | null) => void;
  edit: ReactNode;
  style?: ReactNode;
  play: ReactNode;
  disabled?: boolean;
}) {
  const slots = useContext(EditorSlots);
  const controls = (
    <div className="calm-editor-tool-row">
      <Button
        size="lg"
        variant={mode === 'edit' ? 'secondary' : 'ghost'}
        aria-pressed={mode === 'edit'}
        disabled={disabled}
        onClick={() => onMode(mode === 'edit' ? null : 'edit')}
      >
        Edit
      </Button>
      <Button
        size="lg"
        variant={mode === 'style' ? 'secondary' : 'ghost'}
        aria-pressed={mode === 'style'}
        onClick={() => onMode(mode === 'style' ? null : 'style')}
      >
        Style
      </Button>
      <Button
        size="lg"
        variant={mode === 'play' ? 'secondary' : 'ghost'}
        aria-pressed={mode === 'play'}
        onClick={() => onMode(mode === 'play' ? null : 'play')}
      >
        Play
      </Button>
    </div>
  );
  const editRow = mode === 'edit' && (
    <div className="calm-editor-tool-row">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1">
        {edit}
      </div>
      <Button
        size="xl"
        variant="secondary"
        className="shrink-0"
        onClick={() => onMode(null)}
      >
        Done
      </Button>
    </div>
  );
  return (
    <>
      {slots?.tools && createPortal(controls, slots.tools)}
      {slots?.edit &&
        createPortal(editRow || (mode === 'play' && play), slots.edit)}
      {slots?.style && createPortal(mode === 'style' && style, slots.style)}
    </>
  );
}
