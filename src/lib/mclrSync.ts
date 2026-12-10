import seed from '../data/sbi-mclr.json';
import type { MclrRow } from './types';

export interface MclrSync {
  state: 'checking' | 'ok' | 'failed';
  /** 'live': read from SBI just now (local server). 'build': the copy built into the site. */
  source?: 'live' | 'build';
  /** When SBI's page was read (ISO timestamp), for state = ok. */
  fetchedAt?: string;
  /** Rows that were new or changed compared with the saved table. */
  changed?: MclrRow[];
  error?: string;
}

/**
 * SBI's latest MCLR table.
 * Local dev server: asks /api/sbi-mclr, which reads SBI's page on the page's behalf.
 * Static site (GitHub Pages): there is no server, so it uses the copy built into the site;
 * the site is rebuilt from SBI's page every day.
 */
export async function fetchLatestMclr(timeoutMs = 25000): Promise<{ rows: MclrRow[]; fetchedAt: string; source: 'live' | 'build' }> {
  if (!import.meta.env.DEV) {
    const s = seed as { rows: MclrRow[]; fetchedOn: string; fetchedAt?: string };
    return { rows: s.rows, fetchedAt: s.fetchedAt ?? s.fetchedOn, source: 'build' };
  }
  const res = await fetch('/api/sbi-mclr', { signal: AbortSignal.timeout(timeoutMs) });
  const body = (await res.json().catch(() => ({}))) as { rows?: MclrRow[]; fetchedAt?: string; error?: string };
  if (!res.ok || !Array.isArray(body.rows)) throw new Error(body.error ?? `HTTP ${res.status}`);
  const rows = body.rows.filter((r) => typeof r.effectiveDate === 'string' && Number.isFinite(r.y3));
  if (rows.length === 0) throw new Error('No rates in the reply');
  return { rows, fetchedAt: body.fetchedAt ?? new Date().toISOString(), source: 'live' };
}

/**
 * Rows in `incoming` (from SBI) that are missing from, or differ from, `existing`.
 * Rates added or changed by hand are left alone: SBI's value never overwrites them.
 */
export function diffMclr(existing: MclrRow[], incoming: MclrRow[]): MclrRow[] {
  const have = new Map(existing.map((r) => [r.effectiveDate, r]));
  return incoming.filter((r) => {
    const mine = have.get(r.effectiveDate);
    return !mine || (!mine.manual && mine.y3 !== r.y3);
  });
}
