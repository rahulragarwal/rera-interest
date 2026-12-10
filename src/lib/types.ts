/**
 * A consideration payment. A payment dated after today is "projected"
 * (planned, not yet made); that is derived from the date, not stored.
 */
export interface Payment {
  id: string;
  /** ISO date YYYY-MM-DD */
  date: string;
  amount: number;
  description: string;
}

/** One row of SBI MCLR history; only the 3Y tenor is used. */
export interface MclrRow {
  /** ISO date YYYY-MM-DD */
  effectiveDate: string;
  y3: number;
  /** Added or changed by hand: SBI updates leave this rate alone (until "Reset to SBI data"). */
  manual?: boolean;
}

export type EndMode = 'today' | 'actual';
export type ChartView = 'both' | 'monthly' | 'cumulative';

export interface Settings {
  flatName: string;
  /** ISO date; interest starts here (or from the payment date if later). */
  plannedPossession: string;
  /** ISO date; blank while possession is pending. */
  actualPossession: string;
  /** Added to SBI 3Y MCLR. Default 2. */
  marginPct: number;
  /** ISO date whose MCLR is used; blank = today. Never in the future. */
  rateDate: string;
  /** Manual 3Y MCLR %; null = look up from the MCLR table. */
  mclrOverridePct: number | null;
  endMode: EndMode;
  /** Whether future-dated (projected) payments earn interest in the totals. */
  includeProjected: boolean;
  chartView: ChartView;
}

export interface AppState {
  settings: Settings;
  payments: Payment[];
  mclr: MclrRow[];
}
