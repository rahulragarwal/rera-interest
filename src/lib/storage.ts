import { seedMclr } from './mclr';
import type { AppState, Payment, Settings } from './types';

const KEY = 'maharera-interest:v1';

export const DEFAULT_MARGIN = 2;

export function defaultSettings(): Settings {
  return {
    flatName: '',
    plannedPossession: '',
    actualPossession: '',
    marginPct: DEFAULT_MARGIN,
    rateDate: '',
    mclrOverridePct: null,
    endMode: 'today',
    includeProjected: true,
    chartView: 'both',
  };
}

export function defaultState(): AppState {
  return { settings: defaultSettings(), payments: [], mclr: seedMclr() };
}

/**
 * Upgrade saved payments from earlier versions: drop non-consideration payments
 * (old `type` field) and the old `status` field (projected now follows the date).
 */
export function migratePayments(raw: unknown[]): Payment[] {
  const out: Payment[] = [];
  for (const item of raw) {
    const p = item as Partial<Payment> & { type?: string };
    if (!p || typeof p !== 'object' || !p.id) continue;
    if (p.type && p.type !== 'Consideration') continue;
    out.push({
      id: p.id,
      date: p.date ?? '',
      amount: typeof p.amount === 'number' ? p.amount : NaN,
      description: p.description ?? '',
    });
  }
  return out;
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      settings: { ...defaultSettings(), ...parsed.settings },
      payments: Array.isArray(parsed.payments) ? migratePayments(parsed.payments) : [],
      mclr: Array.isArray(parsed.mclr) && parsed.mclr.length ? parsed.mclr : seedMclr(),
    };
  } catch {
    return defaultState();
  }
}

export function saveState(s: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or disabled: ignore */
  }
}
