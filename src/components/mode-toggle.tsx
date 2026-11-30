import { Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useThemeStore } from '@/stores/theme-store';

export function ModeToggle() {
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <Button
      size="icon-sm"
      variant="ghost"
      className="text-muted-foreground"
      title="Toggle studio color mode"
      onClick={() =>
        setTheme(
          document.documentElement.classList.contains('dark') ? 'light' : 'dark'
        )
      }
    >
      <Moon aria-hidden="true" className="dark:hidden" />
      <Sun aria-hidden="true" className="hidden dark:block" />
      <span className="sr-only dark:hidden">Switch studio to dark mode</span>
      <span className="sr-only hidden dark:block">
        Switch studio to light mode
      </span>
    </Button>
  );
}
