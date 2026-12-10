import seed from '../data/sbi-mclr.json';
import { parseFlexibleDate } from './dates';
import type { MclrRow } from './types';

export const SBI_MCLR_URL = seed.source;
export const SEED_FETCHED_ON: string = seed.fetchedOn;

export function seedMclr(): MclrRow[] {
  return sortDesc(seed.rows.map((r) => ({ effectiveDate: r.effectiveDate, y3: r.y3 })));
}

export function sortDesc(rows: MclrRow[]): MclrRow[] {
  return [...rows].sort((a, b) => (a.effectiveDate < b.effectiveDate ? 1 : a.effectiveDate > b.effectiveDate ? -1 : 0));
}

/**
 * Parse rows copied from the SBI MCLR history page.
 * Each line needs a date (DD.MM.YYYY etc.) followed by rate columns; the LAST number is taken as 3Y,
 * matching SBI's column order: ON, 1M, 3M, 6M, 1Y, 2Y, 3Y. A line with a single number is also accepted.
 */
export function parsePastedMclr(text: string): { rows: MclrRow[]; skipped: number } {
  const rows: MclrRow[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const tokens = line.split(/[\s,;|]+/).filter(Boolean);
    const date = tokens.length ? parseFlexibleDate(tokens[0]) : null;
    const nums = tokens.slice(1).map(Number).filter((n) => Number.isFinite(n));
    if (!date || nums.length === 0) {
      skipped++;
      continue;
    }
    rows.push({ effectiveDate: date, y3: nums[nums.length - 1] });
  }
  return { rows, skipped };
}

/** Merge rows; incoming rows replace existing rows with the same effective date. */
export function mergeMclr(existing: MclrRow[], incoming: MclrRow[]): MclrRow[] {
  const map = new Map(existing.map((r) => [r.effectiveDate, r]));
  for (const r of incoming) map.set(r.effectiveDate, r);
  return sortDesc([...map.values()]);
}
