import { addDays, daysBetween, formatMonth, isValidISO, maxISO, minISO, monthStart, nextMonthStart } from './dates';
import type { MclrRow, Payment, Settings } from './types';

/** Interest = amount × rate% × days / DAYS_IN_YEAR (fixed; not configurable). */
export const DAYS_IN_YEAR = 365;

export interface RateInfo {
  mclrPct: number;
  marginPct: number;
  ratePct: number;
  /** The date whose MCLR applies (rate date, or today when blank). */
  rateDate: string;
  source: 'table' | 'override';
  /** Effective date of the MCLR table row used, when source = table. */
  effectiveDate?: string;
}

export interface EndInfo {
  /** The date interest runs to: today, or the actual possession date. */
  endDate: string;
  /**
   * The last day that earns interest. The day possession is given is not counted, so for a
   * possession date this is the day before it; for "so far" it is today.
   */
  lastDay: string;
  /** True when the figure is not final (possession not yet given). */
  isEstimate: boolean;
  note?: string;
}

export interface PaymentResult {
  payment: Payment;
  /** Dated after today: a planned payment, not yet made. */
  projected: boolean;
  eligible: boolean;
  /** Why the payment earns nothing, if it doesn't. */
  reason?: string;
  from?: string;
  to?: string;
  days: number;
  interest: number;
}

export interface MonthPoint {
  month: string; // YYYY-MM
  label: string; // Mar 2025
  /** Interest accrued in this month on paid / projected payments. */
  paid: number;
  projected: number;
  interest: number;
  cumulativePaid: number;
  cumulativeProjected: number;
  cumulative: number;
}

export interface Totals {
  /** Sum of Paid payments. */
  paid: number;
  /** Sum of Projected payments. */
  projected: number;
  interestPaid: number;
  interestProjected: number;
  interest: number;
  delayDays: number;
  /** Sum of payments that earn some interest up to the end date. */
  principalEarning: number;
  /** Interest accruing per day at the end date (on payments still earning). */
  dailyAccrual: number;
}

export interface CalcResult {
  errors: string[];
  rate?: RateInfo;
  end?: EndInfo;
  rows: PaymentResult[];
  monthly: MonthPoint[];
  totals: Totals;
}

/** A payment dated after today has not been made yet. */
export function isProjected(p: Payment, today: string): boolean {
  return isValidISO(p.date) && p.date > today;
}

/** Latest MCLR row whose effective date is on or before `date`. */
export function lookupMclr(table: MclrRow[], date: string): MclrRow | undefined {
  let best: MclrRow | undefined;
  for (const r of table) {
    if (r.effectiveDate <= date && (!best || r.effectiveDate > best.effectiveDate)) best = r;
  }
  return best;
}

export function resolveRate(
  s: Settings,
  table: MclrRow[],
  today: string,
): { rate?: RateInfo; error?: string } {
  const rateDate = s.rateDate || today;
  if (!isValidISO(rateDate)) return { error: 'Rate date is not a valid date.' };
  if (rateDate > today) return { error: 'Rate date cannot be in the future: future MCLR is not known.' };
  if (!Number.isFinite(s.marginPct)) return { error: 'Margin must be a number.' };

  if (s.mclrOverridePct != null) {
    if (!Number.isFinite(s.mclrOverridePct)) return { error: 'MCLR override must be a number.' };
    return {
      rate: {
        mclrPct: s.mclrOverridePct,
        marginPct: s.marginPct,
        ratePct: s.mclrOverridePct + s.marginPct,
        rateDate,
        source: 'override',
      },
    };
  }

  const row = lookupMclr(table, rateDate);
  if (!row) return { error: 'No 3Y MCLR in the table on or before the rate date. Add a rate or enter the MCLR yourself.' };
  return {
    rate: {
      mclrPct: row.y3,
      marginPct: s.marginPct,
      ratePct: row.y3 + s.marginPct,
      rateDate,
      source: 'table',
      effectiveDate: row.effectiveDate,
    },
  };
}

export function resolveEnd(s: Settings, today: string): EndInfo {
  const actual = isValidISO(s.actualPossession) ? s.actualPossession : '';
  if (s.endMode === 'today') {
    if (actual && actual <= today) {
      return {
        endDate: actual,
        lastDay: addDays(actual, -1),
        isEstimate: false,
        note: 'Possession was given before today, so interest stops at the actual possession date.',
      };
    }
    // Exact up to and including today; the interest keeps growing until possession.
    return { endDate: today, lastDay: today, isEstimate: false };
  }
  if (!actual) {
    return {
      endDate: today,
      lastDay: today,
      isEstimate: true,
      note: 'Actual possession date is not set, so this shows interest till today.',
    };
  }
  if (actual > today) {
    return {
      endDate: actual,
      lastDay: addDays(actual, -1),
      isEstimate: true,
      note: 'Actual possession date is in the future: this is a projection at the current rate.',
    };
  }
  return { endDate: actual, lastDay: addDays(actual, -1), isEstimate: false };
}

export function calculate(
  payments: Payment[],
  s: Settings,
  table: MclrRow[],
  today: string,
): CalcResult {
  const errors: string[] = [];
  const sum = (projected: boolean) =>
    payments.reduce((a, p) => a + (isProjected(p, today) === projected && Number.isFinite(p.amount) ? p.amount : 0), 0);
  const base = { paid: sum(false), projected: sum(true) };
  const empty: CalcResult = {
    errors,
    rows: payments.map((p) => ({ payment: p, projected: isProjected(p, today), eligible: false, days: 0, interest: 0 })),
    monthly: [],
    totals: { ...base, interestPaid: 0, interestProjected: 0, interest: 0, delayDays: 0, principalEarning: 0, dailyAccrual: 0 },
  };

  if (!isValidISO(s.plannedPossession)) errors.push('Enter the possession date in the agreement.');
  if (s.actualPossession && !isValidISO(s.actualPossession)) errors.push('Actual possession date is not valid.');
  if (
    isValidISO(s.plannedPossession) &&
    isValidISO(s.actualPossession) &&
    s.actualPossession < s.plannedPossession
  ) {
    errors.push('Actual possession date is before the possession date in the agreement: there is no delay.');
  }
  const { rate, error } = resolveRate(s, table, today);
  if (error) errors.push(error);
  if (errors.length || !rate) return { ...empty, rate };

  const end = resolveEnd(s, today);
  const planned = s.plannedPossession;
  const ratePerDay = rate.ratePct / 100 / DAYS_IN_YEAR;

  const rows: PaymentResult[] = payments.map((p) => {
    const projected = isProjected(p, today);
    const none = (reason: string): PaymentResult => ({ payment: p, projected, eligible: false, reason, days: 0, interest: 0 });
    if (projected && !s.includeProjected) return none('Future payments are excluded');
    if (!isValidISO(p.date)) return none('Enter a valid date');
    if (!Number.isFinite(p.amount) || p.amount <= 0) return none('Enter an amount');
    // Interest starts the day after the possession date in the agreement (or the day after payment, if later)
    // and runs to the last day counted: today, or the day before possession (the possession day is not counted).
    const from = addDays(maxISO(p.date, planned), 1);
    const to = end.lastDay;
    const days = Math.max(0, daysBetween(from, to) + 1);
    const reason = days > 0 ? undefined : projected && to <= today ? 'Not paid yet' : 'Paid on or after the end date';
    return { payment: p, projected, eligible: true, reason, from, to, days, interest: p.amount * ratePerDay * days };
  });

  const interestOf = (projected: boolean) => rows.reduce((a, r) => a + (r.projected === projected ? r.interest : 0), 0);
  const interestPaid = interestOf(false);
  const interestProjected = interestOf(true);
  const totals: Totals = {
    ...base,
    interestPaid,
    interestProjected,
    interest: interestPaid + interestProjected,
    delayDays: Math.max(0, daysBetween(planned, end.lastDay)),
    principalEarning: rows.reduce((a, r) => a + (r.days > 0 ? r.payment.amount : 0), 0),
    dailyAccrual: rows.reduce((a, r) => a + (r.days > 0 ? r.payment.amount * ratePerDay : 0), 0),
  };

  return { errors, rate, end, rows, monthly: monthlyAccrual(rows, ratePerDay, planned, end.lastDay), totals };
}

export interface BothResults {
  /** Interest up to today (or up to the actual possession date, if that has passed). */
  today: CalcResult;
  /** Interest up to a future actual possession date; absent when there is no such date. */
  possession?: CalcResult;
  /** The longer of the two, for the month-by-month view. */
  full: CalcResult;
}

/** Both figures shown side by side: owed so far, and the total by a future possession date. */
export function calculateBoth(payments: Payment[], s: Settings, table: MclrRow[], today: string): BothResults {
  const soFar = calculate(payments, { ...s, endMode: 'today' }, table, today);
  const future = isValidISO(s.actualPossession) && s.actualPossession > today;
  const possession = future ? calculate(payments, { ...s, endMode: 'actual' }, table, today) : undefined;
  return { today: soFar, possession, full: possession ?? soFar };
}

/** Interest accrued in each calendar month between the planned possession and end dates. */
export function monthlyAccrual(
  rows: PaymentResult[],
  ratePerDay: number,
  start: string,
  end: string,
): MonthPoint[] {
  const out: MonthPoint[] = [];
  if (end <= start) return out;
  let cumulativePaid = 0;
  let cumulativeProjected = 0;
  for (let ms = monthStart(start); ms <= end; ms = nextMonthStart(ms)) {
    const me = nextMonthStart(ms);
    let paid = 0;
    let projected = 0;
    for (const r of rows) {
      if (!r.from || !r.to || r.days <= 0) continue;
      const a = maxISO(r.from, ms);
      const b = minISO(addDays(r.to, 1), me); // the end date itself counts
      const d = daysBetween(a, b);
      if (d <= 0) continue;
      const i = r.payment.amount * ratePerDay * d;
      if (r.projected) projected += i;
      else paid += i;
    }
    cumulativePaid += paid;
    cumulativeProjected += projected;
    const month = ms.slice(0, 7);
    out.push({
      month,
      label: formatMonth(month),
      paid,
      projected,
      interest: paid + projected,
      cumulativePaid,
      cumulativeProjected,
      cumulative: cumulativePaid + cumulativeProjected,
    });
  }
  return out;
}
