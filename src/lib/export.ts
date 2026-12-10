import type { BothResults } from './calc';
import { downloadText, toCsv } from './csv';
import { formatDMY } from './dates';
import type { Payment, Settings } from './types';

/**
 * CSV text (opens in Excel): case details, per-payment interest so far and by possession,
 * totals and month-by-month figures. Import reads the payments table back.
 */
export function buildResultCsv(payments: Payment[], both: BothResults, s: Settings): string {
  const { today: now, possession: pos, full } = both;
  const rate = now.rate;
  const nowById = new Map(now.rows.map((r) => [r.payment.id, r]));
  const posById = new Map((pos?.rows ?? []).map((r) => [r.payment.id, r]));
  const nowEnd = now.end ? formatDMY(now.end.endDate) : '';
  const posEnd = pos?.end ? formatDMY(pos.end.lastDay) : '';

  const rows: (string | number)[][] = [
    ['RERA delay interest'],
    ['Case', s.flatName],
    ['Possession date in agreement', formatDMY(s.plannedPossession)],
    ['Actual possession', s.actualPossession ? formatDMY(s.actualPossession) : 'Pending'],
    [
      'Rate % p.a.',
      rate ? rate.ratePct.toFixed(2) : '',
      rate
        ? `3Y MCLR ${rate.mclrPct.toFixed(2)}% ${rate.source === 'table' ? `(effective ${formatDMY(rate.effectiveDate!)})` : '(override)'} + margin ${rate.marginPct.toFixed(2)}%`
        : '',
    ],
    ['Method', 'Simple interest, actual days / 365; the day possession is given is not counted'],
    [`Interest so far (to ${nowEnd})`, now.totals.interest.toFixed(2)],
    ...(pos ? [[`Interest by possession (to ${posEnd}, estimate)`, pos.totals.interest.toFixed(2)]] : []),
    [],
  ];

  // Import reads this table back: keep the "Payment date", "Description" and "Amount" headers.
  const header = ['Sr. No.', 'Payment date', 'Description', 'Status', 'Amount', 'Interest from', `Days to ${nowEnd}`, `Interest to ${nowEnd}`];
  if (pos) header.push(`Days to ${posEnd}`, `Interest to ${posEnd}`);
  rows.push(header);

  payments.forEach((p, i) => {
    const a = nowById.get(p.id);
    const b = posById.get(p.id);
    const from = b?.from ?? a?.from;
    const row: (string | number)[] = [
      i + 1,
      formatDMY(p.date),
      p.description,
      a?.projected ? 'Future' : 'Paid',
      p.amount,
      from ? formatDMY(from) : '',
      a?.days ?? 0,
      (a?.interest ?? 0).toFixed(2),
    ];
    if (pos) row.push(b?.days ?? 0, (b?.interest ?? 0).toFixed(2));
    rows.push(row);
  });

  const totalRow = (label: string, amount: number, x: number, y?: number) => {
    const r: (string | number)[] = ['', '', label, '', amount, '', '', x.toFixed(2)];
    if (pos) r.push('', (y ?? 0).toFixed(2));
    rows.push(r);
  };
  const t = now.totals;
  if (t.projected > 0) {
    totalRow('Total paid', t.paid, t.interestPaid, pos?.totals.interestPaid);
    totalRow('Total future', t.projected, t.interestProjected, pos?.totals.interestProjected);
  }
  totalRow('Total', t.paid + t.projected, t.interest, pos?.totals.interest);

  rows.push([], ['Month', 'Interest on paid', 'Interest on future', 'Interest in month', 'Cumulative']);
  for (const m of full.monthly) {
    rows.push([m.label, m.paid.toFixed(2), m.projected.toFixed(2), m.interest.toFixed(2), m.cumulative.toFixed(2)]);
  }
  return toCsv(rows);
}

export function exportResultCsv(payments: Payment[], both: BothResults, s: Settings, today: string) {
  downloadText(`rera-interest-${today}.csv`, buildResultCsv(payments, both, s));
}
