import { createContext, Fragment, useContext, useMemo, type ReactNode } from 'react';
import { formatDMY, isValidISO, parseFlexibleDate } from '../lib/dates';
import { DICT } from './dict';

export type Lang = 'en' | 'hi' | 'mr';

/** Language choices, each named in its own script. English is the default. */
export const LANGS: [Lang, string][] = [
  ['en', 'English'],
  ['hi', 'हिन्दी'],
  ['mr', 'मराठी'],
];

export function isLang(v: unknown): v is Lang {
  return v === 'en' || v === 'hi' || v === 'mr';
}

type Vars = Record<string, string | number>;

/** The English text is the key; Hindi and Marathi come from DICT, falling back to English. */
function lookup(lang: Lang, key: string): string {
  if (lang === 'en') return key;
  return DICT[key]?.[lang] || key;
}

/** Translate and fill {placeholders} with plain values. */
export function translate(lang: Lang, key: string, vars?: Vars): string {
  const s = lookup(lang, key);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Translate and fill {placeholders} with React nodes (for bold figures and links inside a sentence). */
export function translateNodes(lang: Lang, key: string, vars: Record<string, ReactNode>): ReactNode {
  const parts = lookup(lang, key).split(/(\{\w+\})/);
  return parts.map((p, i) => {
    const m = /^\{(\w+)\}$/.exec(p);
    return <Fragment key={i}>{m && m[1] in vars ? vars[m[1]] : p}</Fragment>;
  });
}

/** Month label such as "Mar 2025" / "मार्च 2025", always with Western digits. */
export function monthLabel(lang: Lang, ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat(locale(lang), { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(Date.UTC(y, m - 1, 1))
    .replace(/[॰]/g, '');
}

const locale = (lang: Lang) => (lang === 'en' ? 'en-IN' : `${lang}-IN-u-nu-latn`);

function monthNames(lang: Lang, style: 'short' | 'long'): string[] {
  const f = new Intl.DateTimeFormat(locale(lang), { month: style, timeZone: 'UTC' });
  // Drop the abbreviation mark Hindi short months carry (दिस॰ -> दिस).
  return Array.from({ length: 12 }, (_, i) => f.format(Date.UTC(2024, i, 1)).replace(/[॰.]/g, ''));
}

/** DD-MMM-YYYY, with the month in the chosen language: 15-Oct-2026, 15-अक्तू॰-2026. */
export function formatDate(lang: Lang, iso: string): string {
  if (!isValidISO(iso)) return '';
  if (lang === 'en') return formatDMY(iso);
  const [y, m, d] = iso.split('-');
  return `${d}-${monthNames(lang, 'short')[Number(m) - 1]}-${y}`;
}

/** Read a typed date: DD-MM-YYYY, DD.MM.YYYY, YYYY-MM-DD, or DD-MMM-YYYY in English or the chosen language. */
export function parseDate(lang: Lang, text: string): string | null {
  const plain = parseFlexibleDate(text);
  if (plain || lang === 'en') return plain;
  const m = /^(\d{1,2})[\s./-]+(.+?)[\s./-]+(\d{4})$/u.exec(text.trim());
  if (!m) return null;
  const clean = (s: string) => s.replace(/[.॰]/g, '').trim().toLowerCase();
  const word = clean(m[2]);
  for (const style of ['short', 'long'] as const) {
    const i = monthNames(lang, style).findIndex((n) => clean(n) === word);
    if (i >= 0) {
      const iso = `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return isValidISO(iso) ? iso : null;
    }
  }
  return null;
}

const LangContext = createContext<Lang>('en');

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useI18n() {
  const lang = useContext(LangContext);
  return useMemo(
    () => ({
      lang,
      t: (key: string, vars?: Vars) => translate(lang, key, vars),
      tx: (key: string, vars: Record<string, ReactNode>) => translateNodes(lang, key, vars),
      date: (iso: string) => formatDate(lang, iso),
    }),
    [lang],
  );
}
