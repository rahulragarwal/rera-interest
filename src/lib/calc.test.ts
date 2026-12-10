import { describe, expect, it } from 'vitest';
import { calculate, calculateBoth, lookupMclr, resolveEnd, resolveRate } from './calc';
import { daysBetween, parseFlexibleDate } from './dates';
import { formatINR } from './format';
import { mergeMclr, parsePastedMclr, seedMclr } from './mclr';
import { parsePaymentsCsv, toCsv } from './csv';
import { buildResultCsv } from './export';
import { migratePayments } from './storage';
import type { MclrRow, Payment, Settings } from './types';

// Test fixture rates (not real SBI values).
const TABLE: MclrRow[] = [
  { effectiveDate: '2024-06-15', y3: 9.1 },
  { effectiveDate: '2023-01-15', y3: 8.5 },
  { effectiveDate: '2025-03-15', y3: 8.95 },
];

const TODAY = '2026-12-10';

function settings(p: Partial<Settings> = {}): Settings {
  return {
    flatName: '',
    plannedPossession: '2024-01-01',
    actualPossession: '',
    marginPct: 2,
    rateDate: '',
    mclrOverridePct: null,
    endMode: 'today',
    includeProjected: true,
    chartView: 'both',
    ...p,
  };
}

function pay(date: string, amount: number): Payment {
  return { id: `${date}-${amount}`, date, amount, description: '' };
}

describe('dates', () => {
  it('counts days including leap years', () => {
    expect(daysBetween('2024-01-01', '2025-01-01')).toBe(366);
    expect(daysBetween('2025-01-01', '2026-01-01')).toBe(365);
  });
  it('parses SBI and Indian date formats', () => {
    expect(parseFlexibleDate('15.10.2026')).toBe('2026-10-15');
    expect(parseFlexibleDate('5/3/2024')).toBe('2024-03-05');
    expect(parseFlexibleDate('2024-03-05')).toBe('2024-03-05');
    expect(parseFlexibleDate('31.02.2024')).toBeNull();
  });
});

describe('rate', () => {
  it('uses the latest MCLR on or before the rate date', () => {
    expect(lookupMclr(TABLE, '2024-06-14')?.y3).toBe(8.5);
    expect(lookupMclr(TABLE, '2024-06-15')?.y3).toBe(9.1);
    expect(lookupMclr(TABLE, '2022-01-01')).toBeUndefined();
  });
  it('defaults the rate date to today', () => {
    const { rate } = resolveRate(settings(), TABLE, TODAY);
    expect(rate?.rateDate).toBe(TODAY);
    expect(rate?.mclrPct).toBe(8.95);
    expect(rate?.ratePct).toBeCloseTo(10.95);
  });
  it('accepts a past rate date', () => {
    const { rate } = resolveRate(settings({ rateDate: '2024-07-01' }), TABLE, TODAY);
    expect(rate?.mclrPct).toBe(9.1);
    expect(rate?.effectiveDate).toBe('2024-06-15');
  });
  it('rejects a future rate date', () => {
    const { rate, error } = resolveRate(settings({ rateDate: '2027-01-01' }), TABLE, TODAY);
    expect(rate).toBeUndefined();
    expect(error).toMatch(/future/);
  });
  it('honours margin and MCLR overrides', () => {
    const { rate } = resolveRate(settings({ marginPct: 1.5, mclrOverridePct: 9 }), TABLE, TODAY);
    expect(rate?.source).toBe('override');
    expect(rate?.ratePct).toBeCloseTo(10.5);
  });
});

describe('end date', () => {
  it('today mode stops at actual possession if it is already past', () => {
    expect(resolveEnd(settings({ actualPossession: '2025-06-30' }), TODAY).endDate).toBe('2025-06-30');
  });
  it('actual mode with no actual date falls back to today as an estimate', () => {
    const e = resolveEnd(settings({ endMode: 'actual' }), TODAY);
    expect(e.endDate).toBe(TODAY);
    expect(e.isEstimate).toBe(true);
  });
  it('actual mode with a future actual date is a projection', () => {
    const e = resolveEnd(settings({ endMode: 'actual', actualPossession: '2027-03-31' }), TODAY);
    expect(e.endDate).toBe('2027-03-31');
    expect(e.isEstimate).toBe(true);
  });
});

describe('calculate', () => {
  const s = settings({ actualPossession: '2025-01-01', endMode: 'actual', mclrOverridePct: 8.95 });

  it('payment before planned possession earns from the planned date', () => {
    const r = calculate([pay('2021-05-01', 1_000_000)], s, TABLE, TODAY);
    expect(r.errors).toEqual([]);
    // Interest starts the day after the possession date in the agreement (planned 01-01-2024)
    expect(r.rows[0].from).toBe('2024-01-02');
    // The possession day (01-01-2025) is not counted: the last day earning interest is 31-12-2024.
    expect(r.rows[0].to).toBe('2024-12-31');
    expect(r.rows[0].days).toBe(365);
    // 10,00,000 × 10.95% × 365 / 365 = 1,09,500
    expect(r.rows[0].interest).toBeCloseTo(109_500, 6);
  });

  it('payment between planned and actual possession earns from its own date', () => {
    const r = calculate([pay('2024-07-01', 500_000)], s, TABLE, TODAY);
    expect(r.rows[0].from).toBe('2024-07-02');
    expect(r.rows[0].days).toBe(183); // 02-07-2024 to 31-12-2024
    expect(r.rows[0].interest).toBeCloseTo((500_000 * 0.1095 * 183) / 365, 6);
  });

  it('payment after the end date earns nothing', () => {
    const r = calculate([pay('2025-02-01', 500_000)], s, TABLE, TODAY);
    expect(r.rows[0].days).toBe(0);
    expect(r.rows[0].interest).toBe(0);
  });

  it('treats future-dated payments as projected, kept separate', () => {
    const proj = settings({ actualPossession: '2027-12-31', endMode: 'actual', mclrOverridePct: 8.95 });
    const r = calculate([pay('2021-05-01', 1_000_000), pay('2027-06-30', 365_000)], proj, TABLE, TODAY);
    expect(r.totals.paid).toBe(1_000_000);
    expect(r.totals.projected).toBe(365_000);
    expect(r.rows[1].from).toBe('2027-07-01');
    expect(r.rows[1].days).toBe(183); // 01-07-2027 to 30-12-2027
    // 3,65,000 × 10.95% × 183 / 365 = 20,038.50
    expect(r.totals.interestProjected).toBeCloseTo(20_038.5, 6);
    expect(r.totals.interest).toBeCloseTo(r.totals.interestPaid + r.totals.interestProjected, 6);
    const last = r.monthly[r.monthly.length - 1];
    expect(last.cumulativeProjected).toBeCloseTo(r.totals.interestProjected, 6);
    expect(last.cumulativePaid).toBeCloseTo(r.totals.interestPaid, 6);
  });

  it('can exclude projected payments', () => {
    const proj = settings({ actualPossession: '2027-12-31', endMode: 'actual', includeProjected: false });
    const r = calculate([pay('2021-05-01', 1_000_000), pay('2027-06-30', 365_000)], proj, TABLE, TODAY);
    expect(r.rows[1].interest).toBe(0);
    expect(r.rows[1].reason).toMatch(/excluded/);
    expect(r.totals.interestProjected).toBe(0);
    expect(r.totals.projected).toBe(365_000);
  });

  it('a future payment earns nothing up to today', () => {
    const r = calculate([pay('2021-05-01', 100_000), pay('2027-06-30', 365_000)], settings(), TABLE, TODAY);
    expect(r.rows[1].days).toBe(0);
    expect(r.rows[1].reason).toBe('Not paid yet');
    expect(r.totals.principalEarning).toBe(100_000);
    expect(r.end?.isEstimate).toBe(false);
  });

  it('month-wise accrual adds up to the total', () => {
    const r = calculate([pay('2021-05-01', 1_000_000), pay('2024-03-20', 750_000)], s, TABLE, TODAY);
    expect(r.monthly[0].month).toBe('2024-01');
    // The possession day (01-01-2025) is not counted, so the last month is December 2024.
    expect(r.monthly[r.monthly.length - 1].month).toBe('2024-12');
    const sum = r.monthly.reduce((a, m) => a + m.interest, 0);
    expect(sum).toBeCloseTo(r.totals.interest, 6);
    expect(r.monthly[r.monthly.length - 1].cumulative).toBeCloseTo(r.totals.interest, 6);
    // January 2024: 2nd to 31st = 30 days on 10 lakh
    expect(r.monthly[0].interest).toBeCloseTo((1_000_000 * 0.1095 * 30) / 365, 6);
  });

  it('reports a missing planned possession date', () => {
    const r = calculate([pay('2021-05-01', 1)], settings({ plannedPossession: '' }), TABLE, TODAY);
    expect(r.errors[0]).toMatch(/possession date in the agreement/);
    expect(r.totals.interest).toBe(0);
  });

  it('reports interest accruing per day on payments still earning', () => {
    const r = calculate([pay('2021-05-01', 1_000_000), pay('2025-02-01', 500_000)], s, TABLE, TODAY);
    // Only the first payment is earning at the end date (the second is after it).
    expect(r.totals.dailyAccrual).toBeCloseTo((1_000_000 * 0.1095) / 365, 6);
  });

  it('starts the day after the agreement possession date and does not count the possession day (worked example)', () => {
    const mine = settings({ plannedPossession: '2025-04-30', actualPossession: '2027-12-31', endMode: 'actual', mclrOverridePct: 8.95 });
    const r = calculate([pay('2024-11-15', 1_200_000)], mine, TABLE, TODAY);
    expect(r.rows[0].from).toBe('2025-05-01');
    expect(r.rows[0].days).toBe(974); // 01-05-2025 to 30-12-2027; 31-12-2027 (possession) not counted
    expect(r.rows[0].interest).toBeCloseTo(350_640, 2);
  });

  it('shows both figures: so far, and by a future possession date', () => {
    const both = calculateBoth([pay('2021-05-01', 1_000_000)], settings({ actualPossession: '2027-12-31' }), TABLE, TODAY);
    expect(both.today.end?.endDate).toBe(TODAY);
    expect(both.possession?.end?.endDate).toBe('2027-12-31');
    expect(both.possession!.totals.interest).toBeGreaterThan(both.today.totals.interest);
    expect(both.full).toBe(both.possession);
  });

  it('shows one figure once possession has been given', () => {
    const both = calculateBoth([pay('2021-05-01', 1_000_000)], settings({ actualPossession: '2025-06-30' }), TABLE, TODAY);
    expect(both.possession).toBeUndefined();
    expect(both.today.end?.endDate).toBe('2025-06-30');
  });

  it('matches an order: possession day not counted, MCLR as on the possession date', () => {
    const order = settings({ plannedPossession: '2025-04-30', actualPossession: '2026-09-24', rateDate: '2026-09-24', mclrOverridePct: null });
    const table = [{ effectiveDate: '2026-09-15', y3: 8.8 }, { effectiveDate: '2026-10-15', y3: 8.95 }];
    const r = calculate([pay('2024-11-15', 1_200_000)], order, table, '2026-12-11');
    expect(r.rate?.ratePct).toBeCloseTo(10.8, 9);
    expect(r.rows[0].days).toBe(511); // 01-05-2025 to 23-09-2026
    expect(r.rows[0].interest).toBeCloseTo((1_200_000 * 0.108 * 511) / 365, 6);
  });

  it('counts delay days from planned possession to the day before possession', () => {
    const r = calculate([], s, TABLE, TODAY);
    expect(r.totals.delayDays).toBe(365);
  });
});

describe('MCLR data', () => {
  it('parses rows pasted from the SBI page (last column = 3Y)', () => {
    const text = 'Effective Date\n15.10.2026\t7.85\t7.85\t8.40\t8.75\t8.85\t8.90\t8.95\n15.09.2026 7.85 7.85 8.25 8.60 8.70 8.75 8.80';
    const { rows, skipped } = parsePastedMclr(text);
    expect(skipped).toBe(1);
    expect(rows).toEqual([
      { effectiveDate: '2026-10-15', y3: 8.95 },
      { effectiveDate: '2026-09-15', y3: 8.8 },
    ]);
  });
  it('merges by effective date, newest first', () => {
    const m = mergeMclr(TABLE, [{ effectiveDate: '2024-06-15', y3: 9.2 }]);
    expect(m.map((r) => r.effectiveDate)).toEqual(['2025-03-15', '2024-06-15', '2023-01-15']);
    expect(m[1].y3).toBe(9.2);
  });
  it('bundled SBI data is sorted and valid', () => {
    const rows = seedMclr();
    expect(rows.length).toBeGreaterThan(100);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].effectiveDate > rows[i].effectiveDate).toBe(true);
    for (const r of rows) expect(r.y3).toBeGreaterThan(5);
  });
});

describe('CSV and formatting', () => {
  it('imports a simple payments CSV (old status column ignored)', () => {
    const { payments, errors } = parsePaymentsCsv(
      'date,description,amount,status\n15-03-2021,Booking,"5,00,000",Paid\n2027-04-20,Possession,45000,Projected\n',
    );
    expect(errors).toEqual([]);
    expect(payments.map((p) => [p.date, p.amount, p.description])).toEqual([
      ['2021-03-15', 500000, 'Booking'],
      ['2027-04-20', 45000, 'Possession'],
    ]);
  });
  it('imports a file with a byte-order mark and the date column first', () => {
    const { payments, errors } = parsePaymentsCsv('﻿date,amount\r\n15-11-2024,1200000\r\n');
    expect(errors).toEqual([]);
    expect(payments).toHaveLength(1);
  });
  it('imports a file downloaded from the first version of the app', () => {
    const text =
      '﻿#,Payment date,Description,Type,Amount,Interest from,Interest to,Days,Rate %,Interest\r\n' +
      '1,15-11-2024,,Consideration,1200000,30-04-2025,31-12-2027,975,10.95,351000.00\r\n' +
      '2,09-01-2025,,Consideration,3700000,30-04-2025,31-12-2027,975,10.95,1081500.00\r\n' +
      '3,10-01-2025,Stamp,Stamp Duty,50000,,,0,,0.00\r\n' +
      ',,Total,,4950000,,,,,1432500.00\r\n';
    const { payments, errors } = parsePaymentsCsv(text);
    expect(payments.map((p) => [p.date, p.amount])).toEqual([
      ['2024-11-15', 1200000],
      ['2025-01-09', 3700000],
    ]);
    expect(errors).toEqual(['Skipped 1 non-consideration row(s) (stamp duty, GST etc.).']);
  });
  it('round-trips: a downloaded file imports back with the same payments and dates', () => {
    const s = settings({ plannedPossession: '2025-04-30', actualPossession: '2027-12-31', endMode: 'actual', flatName: 'A, "B"' });
    const original = [pay('2024-11-15', 1_200_000), pay('2025-07-28', 400_000), pay('2027-03-01', 100_000)];
    const csv = buildResultCsv(original, calculateBoth(original, s, TABLE, TODAY), s);
    const back = parsePaymentsCsv('﻿' + csv);
    expect(back.errors).toEqual([]);
    expect(back.payments.map((p) => [p.date, p.amount])).toEqual(original.map((p) => [p.date, p.amount]));
    expect(back.plannedPossession).toBe('2025-04-30');
    expect(back.actualPossession).toBe('2027-12-31');
  });
  it('upgrades saved payments from earlier versions', () => {
    const old = [
      { id: 'a', date: '2021-01-01', amount: 10, description: '', type: 'Consideration' },
      { id: 'b', date: '2021-01-01', amount: 5, description: '', type: 'Stamp Duty' },
      { id: 'c', date: '2027-01-01', amount: 7, description: '', status: 'Projected' },
    ];
    expect(migratePayments(old)).toEqual([
      { id: 'a', date: '2021-01-01', amount: 10, description: '' },
      { id: 'c', date: '2027-01-01', amount: 7, description: '' },
    ]);
  });
  it('writes CSV cells with commas and quotes safely', () => {
    expect(toCsv([['a,b', 'say "hi"']])).toBe('"a,b","say ""hi"""');
  });
  it('formats rupees with Indian grouping', () => {
    expect(formatINR(1234567.5)).toBe('₹12,34,567.50');
  });
});
