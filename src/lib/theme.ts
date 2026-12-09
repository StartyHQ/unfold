export type Theme = 'light' | 'dark' | 'system';

type ResolvedTheme = Exclude<Theme, 'system'>;

// Keep the app's dark-first appearance until a visitor chooses a mode.
export const DEFAULT_THEME = 'dark' satisfies ResolvedTheme;

export const THEME_STORAGE_KEY = 'theme';
export const LEGACY_HOME_THEME_KEY = 'sightline-public-theme';

const DARK_COLOR_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export function getSystemTheme(): ResolvedTheme {
  return window.matchMedia(DARK_COLOR_SCHEME_QUERY).matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme) {
  restoreTheme(theme, DARK_COLOR_SCHEME_QUERY);
}

export function watchSystemTheme(onChange: () => void) {
  const mediaQuery = window.matchMedia(DARK_COLOR_SCHEME_QUERY);
  mediaQuery.addEventListener('change', onChange);
  return () => mediaQuery.removeEventListener('change', onChange);
}

// Also serialized into the pre-paint script. Keep this free of outer references.
function readStoredTheme(
  storageKey: string,
  legacyHomeKey: string,
  fallback: Theme
): Theme {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === 'light' || saved === 'dark' || saved === 'system')
      return saved;
    const home = window.localStorage.getItem(legacyHomeKey);
    if (home === 'light' || home === 'dark') return home;
  } catch {
    // Some browser contexts block storage.
  }
  return fallback;
}

export function readAppearance(): Theme {
  return readStoredTheme(
    THEME_STORAGE_KEY,
    LEGACY_HOME_THEME_KEY,
    DEFAULT_THEME
  );
}

// Runs before the page paints; all dependencies are passed in explicitly.
function restoreTheme(theme: Theme, darkColorSchemeQuery: string) {
  const resolvedTheme =
    theme === 'system'
      ? window.matchMedia(darkColorSchemeQuery).matches
        ? 'dark'
        : 'light'
      : theme;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(resolvedTheme);
  root.style.colorScheme = resolvedTheme;
}

const STORED_THEME_ARGUMENTS = [
  THEME_STORAGE_KEY,
  LEGACY_HOME_THEME_KEY,
  DEFAULT_THEME,
]
  .map((argument) => JSON.stringify(argument))
  .join(',');

export const RESTORE_THEME_SCRIPT = `(${restoreTheme.toString()})((${readStoredTheme.toString()})(${STORED_THEME_ARGUMENTS}),${JSON.stringify(DARK_COLOR_SCHEME_QUERY)})`;
