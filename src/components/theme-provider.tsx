import { ScriptOnce } from '@tanstack/react-router';
import { useEffect, type ReactNode } from 'react';
import {
  applyTheme,
  LEGACY_HOME_THEME_KEY,
  RESTORE_THEME_SCRIPT,
  THEME_STORAGE_KEY,
  watchSystemTheme,
} from '@/lib/theme';
import { useThemeStore } from '@/stores/theme-store';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useThemeStore((state) => state.theme);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      await useThemeStore.persist?.rehydrate();
      // The stored theme can equal the default even if the root lost its class.
      if (active) applyTheme(useThemeStore.getState().theme);
    };

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === THEME_STORAGE_KEY ||
        event.key === LEGACY_HOME_THEME_KEY ||
        event.key === null
      )
        void restore();
    };

    window.addEventListener('storage', handleStorage);
    void restore();

    return () => {
      active = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    return watchSystemTheme(() => applyTheme('system'));
  }, [theme]);

  return (
    <>
      <ScriptOnce>{RESTORE_THEME_SCRIPT}</ScriptOnce>
      {children}
    </>
  );
}
