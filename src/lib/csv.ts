import { parseFlexibleDate } from './dates';
import type { Payment } from './types';

export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(','),
    )
    .join('\r\n');
}

/** Minimal CSV parser with quote support. */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    out.push(row);
  }
  return out.filter((r) => r.some((c) => c.trim() !== ''));
}

let idCounter = 0;
export function newId(): string {
  idCounter++;
  return `p${Date.now().toString(36)}${idCounter}`;
}

const DATE_HEADERS = ['date', 'payment date', 'paid on'];
const DESC_HEADERS = ['description', 'note'];

/**
 * Import consideration payments from CSV. Accepts:
 *  - a simple file with header date,amount[,description]
 *  - a file downloaded from this app (any version): case details above the table, "Payment date"/"Amount"
 *    columns, total rows and a month-by-month section below, all skipped.
 * Other columns are ignored. Rows with a Type other than Consideration are skipped.
 * Future-dated payments are treated as projected automatically.
 */
export interface ParsedPayments {
  payments: Payment[];
  errors: string[];
  /** Possession dates found above the table in a file exported by this app. */
  plannedPossession?: string;
  actualPossession?: string;
}

export function parsePaymentsCsv(text: string): ParsedPayments {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  const errors: string[] = [];
  if (rows.length === 0) return { payments: [], errors: ['File is empty.'] };

  const norm = (r: string[]) => r.map((h) => h.trim().toLowerCase());
  const headerAt = rows.findIndex((r) => {
    const h = norm(r);
    return h.some((c) => DATE_HEADERS.includes(c)) && h.includes('amount');
  });
  if (headerAt < 0) return { payments: [], errors: ['Could not find a header row with "date" and "amount" columns.'] };

  let plannedPossession: string | undefined;
  let actualPossession: string | undefined;
  for (const r of rows.slice(0, headerAt)) {
    const key = (r[0] ?? '').trim().toLowerCase();
    const d = parseFlexibleDate(r[1] ?? '');
    if (d && (key === 'planned possession' || key === 'possession date in agreement')) plannedPossession = d;
    if (d && key === 'actual possession') actualPossession = d;
  }

  const header = norm(rows[headerAt]);
  const iDate = header.findIndex((c) => DATE_HEADERS.includes(c));
  const iAmt = header.indexOf('amount');
  const iDesc = header.findIndex((c) => DESC_HEADERS.includes(c));
  const iType = header.indexOf('type');

  const payments: Payment[] = [];
  let skippedTypes = 0;
  for (let k = headerAt + 1; k < rows.length; k++) {
    const r = rows[k];
    const first = (r[0] ?? '').trim().toLowerCase();
    if (first === 'month') break; // start of the month-by-month section in an exported file
    const rawDate = (r[iDate] ?? '').trim();
    if (!rawDate) continue; // total / blank rows
    const line = k + 1;
    const date = parseFlexibleDate(rawDate);
    const amount = Number(String(r[iAmt] ?? '').replace(/[₹,\s]/g, ''));
    if (!date) {
      errors.push(`Row ${line}: invalid date "${rawDate}".`);
      continue;
    }
    if (!Number.isFinite(amount)) {
      errors.push(`Row ${line}: invalid amount "${r[iAmt]}".`);
      continue;
    }
    if (iType >= 0) {
      const type = (r[iType] ?? '').trim().toLowerCase();
      if (type && type !== 'consideration') {
        skippedTypes++;
        continue;
      }
    }
    payments.push({ id: newId(), date, amount, description: iDesc >= 0 ? (r[iDesc] ?? '').trim() : '' });
  }
  if (skippedTypes) errors.push(`Skipped ${skippedTypes} non-consideration row(s) (stamp duty, GST etc.).`);
  return { payments, errors, plannedPossession, actualPossession };
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob(['﻿' + text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
