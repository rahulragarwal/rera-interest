import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatDMY, parseFlexibleDate } from '../lib/dates';
import { DICT } from './dict';
import { formatDate, monthLabel, parseDate, translate } from './index';

const SRC = join(__dirname, '..');

/** Every literal passed to t('...') / tx('...') in the components and App, plus label tables. */
function usedKeys(): string[] {
  const files = [join(SRC, 'App.tsx'), ...readdirSync(join(SRC, 'components')).map((f) => join(SRC, 'components', f))];
  const keys = new Set<string>();
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/\b(?:t|tx)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)) keys.add(m[1] ?? m[2]);
    // tx(cond ? 'a' : 'b', ...) and label tables such as ['payments', 'Interest per payment']
    for (const m of text.matchAll(/\?\s*'([A-Z][^']* [^']*)'\s*:\s*'([A-Z][^']* [^']*)'/g)) (keys.add(m[1]), keys.add(m[2]));
    for (const m of text.matchAll(/\[\s*'\w+',\s*'([^']+)'\s*\]/g)) keys.add(m[1]);
  }
  return [...keys];
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  it('has Hindi and Marathi for every text the app shows', () => {
    const missing = usedKeys().filter((k) => !DICT[k]?.hi || !DICT[k]?.mr);
    expect(missing).toEqual([]);
  });

  it('keeps the same {placeholders} in every translation', () => {
    for (const [key, v] of Object.entries(DICT)) {
      expect([key, placeholders(v.hi)]).toEqual([key, placeholders(key)]);
      expect([key, placeholders(v.mr)]).toEqual([key, placeholders(key)]);
    }
  });

  it('covers the calculation messages', () => {
    for (const msg of [
      'Enter the possession date in the agreement.',
      'Actual possession date is before the possession date in the agreement: there is no delay.',
      'Future payments are excluded',
      'Not paid yet',
      'Paid on or after the end date',
    ]) {
      expect(DICT[msg]).toBeDefined();
    }
  });

  it('fills placeholders and falls back to English', () => {
    expect(translate('hi', '{n} days', { n: 5 })).toBe('5 दिन');
    expect(translate('mr', 'Not in the dictionary {x}', { x: 1 })).toBe('Not in the dictionary 1');
    expect(translate('en', '{n} days', { n: 5 })).toBe('5 days');
  });
});

describe('dates as DD-MMM-YYYY', () => {
  it('formats in English for downloads', () => {
    expect(formatDMY('2026-10-15')).toBe('15-Oct-2026');
    expect(formatDate('en', '2026-10-05')).toBe('05-Oct-2026');
  });

  it('formats with the month in Hindi or Marathi and Western digits', () => {
    for (const lang of ['hi', 'mr'] as const) {
      const s = formatDate(lang, '2026-10-15');
      expect(s).toMatch(/^15-\D+-2026$/);
      expect(parseDate(lang, s)).toBe('2026-10-15');
      expect(monthLabel(lang, '2026-10')).toMatch(/2026$/);
    }
  });

  it('reads typed dates in several forms', () => {
    expect(parseFlexibleDate('15-Oct-2026')).toBe('2026-10-15');
    expect(parseFlexibleDate('5 October 2026')).toBe('2026-10-05');
    expect(parseFlexibleDate('31-Feb-2026')).toBeNull();
    expect(parseDate('hi', '15-10-2026')).toBe('2026-10-15');
    expect(parseDate('mr', '15-Oct-2026')).toBe('2026-10-15');
  });
});
