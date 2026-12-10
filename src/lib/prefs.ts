import { isLang, type Lang } from '../i18n';

/** Display preferences, kept apart from the calculation data. */
export interface Prefs {
  lang: Lang;
  /** Chosen theme; absent = follow the device setting. */
  theme?: 'light' | 'dark';
}

// Also read by the inline script in index.html (sets the theme before the page paints).
export const PREFS_KEY = 'rera-interest:ui';

/** Saved preferences; ?lang=hi|mr|en and ?theme=dark|light in the address override them (for shared links). */
export function loadPrefs(): Prefs {
  let p: Partial<Prefs> = {};
  try {
    p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<Prefs>;
  } catch {
    /* ignore */
  }
  const q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const lang = q.get('lang') ?? p.lang;
  const theme = q.get('theme') ?? p.theme;
  return {
    lang: isLang(lang) ? lang : 'en',
    theme: theme === 'light' || theme === 'dark' ? theme : undefined,
  };
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage disabled: ignore */
  }
}

export function systemPrefersDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}
