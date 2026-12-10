const DAY_MS = 86_400_000;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isValidISO(s: string | undefined | null): s is string {
  if (!s) return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function toUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b) - toUTC(a)) / DAY_MS);
}

/** The date n days after iso. */
export function addDays(iso: string, n: number): string {
  return fromUTC(toUTC(iso) + n * DAY_MS);
}

export function maxISO(a: string, b: string): string {
  return a > b ? a : b;
}

export function minISO(a: string, b: string): string {
  return a < b ? a : b;
}

/** Today's date in the user's local time zone, as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function monthStart(iso: string): string {
  return iso.slice(0, 8) + '01';
}

export function nextMonthStart(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return fromUTC(Date.UTC(y, m, 1));
}

/** YYYY-MM-DD -> DD-MMM-YYYY, e.g. 15-Oct-2026 (English month; used in downloads) */
export function formatDMY(iso: string): string {
  if (!isValidISO(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
}

/** Last day of the month that iso falls in. */
export function monthEnd(iso: string): string {
  return addDays(nextMonthStart(iso), -1);
}

/** YYYY-MM -> "Mar 2025" */
export function formatMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/**
 * Parse common Indian/ISO date spellings into YYYY-MM-DD.
 * Accepts DD.MM.YYYY, DD-MM-YYYY, DD/MM/YYYY and YYYY-MM-DD.
 */
export function parseFlexibleDate(s: string): string | null {
  const t = s.trim();
  if (isValidISO(t)) return t;
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t);
  if (m) return toISO(m[3], m[2], m[1]);
  // DD-MMM-YYYY with an English month name: 15-Oct-2026, 15 October 2026
  const n = /^(\d{1,2})[\s./-]+([A-Za-z]{3,})\.?[\s./-]+(\d{4})$/.exec(t);
  if (n) {
    const i = MONTHS.findIndex((mon) => n[2].toLowerCase().startsWith(mon.toLowerCase()));
    if (i >= 0) return toISO(n[3], String(i + 1), n[1]);
  }
  return null;
}

function toISO(y: string, m: string, d: string): string | null {
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isValidISO(iso) ? iso : null;
}
