import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { DEFAULT_THEME, getSystemTheme, watchSystemTheme } from '@/lib/theme';
import { useThemeStore } from '@/stores/theme-store';

export function ModeToggle({
  size = 'icon-sm',
  className = 'text-muted-foreground',
}: {
  size?: 'icon' | 'icon-sm';
  className?: string;
}) {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const systemTheme = useSyncExternalStore(
    watchSystemTheme,
    getSystemTheme,
    () => DEFAULT_THEME
  );

  return (
    <Button
      size={size}
      variant="ghost"
      className={className}
      aria-label="Dark appearance"
      aria-pressed={(theme === 'system' ? systemTheme : theme) === 'dark'}
      title="Dark appearance"
      onClick={() =>
        setTheme(
          document.documentElement.classList.contains('dark') ? 'light' : 'dark'
        )
      }
    >
      <Moon aria-hidden="true" className="dark:hidden" />
      <Sun aria-hidden="true" className="hidden dark:block" />
    </Button>
  );
}
