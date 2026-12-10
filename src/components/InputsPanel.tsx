import { useRef } from 'react';
import { isProjected } from '../lib/calc';
import { newId, parsePaymentsCsv } from '../lib/csv';
import { isValidISO } from '../lib/dates';
import { formatINRWhole } from '../lib/format';
import type { Payment, Settings } from '../lib/types';
import { AmountInput } from './AmountInput';

interface Props {
  settings: Settings;
  payments: Payment[];
  today: string;
  onSettings: (patch: Partial<Settings>) => void;
  onPayments: (payments: Payment[]) => void;
  onMessage: (msg: string) => void;
  onClear: () => void;
}

export function InputsPanel({ settings: s, payments, today, onSettings, onPayments, onMessage, onClear }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const total = payments.reduce((a, p) => a + (Number.isFinite(p.amount) ? p.amount : 0), 0);
  const actualBeforePlanned =
    isValidISO(s.plannedPossession) && isValidISO(s.actualPossession) && s.actualPossession < s.plannedPossession;

  // Sr. No. follows the order of this list; the interest table and download use the same order.
  const dated = payments.filter((p) => p.date);
  const sortedByDate = dated.every((p, i) => i === 0 || dated[i - 1].date <= p.date);
  const sortByDate = () =>
    onPayments([...payments].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')));

  const update = (id: string, patch: Partial<Payment>) =>
    onPayments(payments.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const remove = (id: string) => onPayments(payments.filter((p) => p.id !== id));
  const add = () => {
    onPayments([...payments, { id: newId(), date: '', amount: 0, description: '' }]);
    // Focus the new row's date field once it renders.
    requestAnimationFrame(() => {
      const inputs = listRef.current?.querySelectorAll<HTMLInputElement>('input[type="date"]');
      inputs?.[inputs.length - 1]?.focus();
    });
  };
  const importCsv = async (file: File) => {
    const parsed = parsePaymentsCsv(await file.text());
    const { payments: incoming, errors } = parsed;
    if (incoming.length) onPayments([...payments.filter((p) => p.amount > 0 || p.date), ...incoming]);
    // A file downloaded from this app also carries the possession dates: fill them in if still empty.
    const datePatch: Partial<Settings> = {};
    if (parsed.plannedPossession && !s.plannedPossession) datePatch.plannedPossession = parsed.plannedPossession;
    if (parsed.actualPossession && !s.actualPossession) datePatch.actualPossession = parsed.actualPossession;
    if (Object.keys(datePatch).length) onSettings(datePatch);
    onMessage(
      `Imported ${incoming.length} payment(s)${Object.keys(datePatch).length ? ' and the possession dates' : ''}.` +
        (errors.length ? ' ' + errors.join(' ') : ''),
    );
  };

  return (
    <section className="card inputs" aria-labelledby="inputs-title">
      <div className="card-head">
        <h2 id="inputs-title">Your details</h2>
        {(payments.length > 0 || s.plannedPossession) && (
          <button type="button" className="link quiet" onClick={onClear}>Clear all</button>
        )}
      </div>

      <fieldset className="group">
        <legend>Possession dates</legend>
        <div className="two">
          <label className="field">
            <span className="label">Possession date in agreement</span>
            <input
              type="date"
              value={s.plannedPossession}
              onChange={(e) => onSettings({ plannedPossession: e.target.value })}
            />
            <span className="help">Interest starts the day after this date.</span>
          </label>
          <label className="field">
            <span className="label">
              Actual possession date <span className="opt">optional</span>
            </span>
            <input
              type="date"
              className={actualBeforePlanned ? 'invalid' : ''}
              value={s.actualPossession}
              onChange={(e) => onSettings({ actualPossession: e.target.value })}
            />
            <span className={`help ${actualBeforePlanned ? 'err' : ''}`}>
              {actualBeforePlanned ? 'This is before the possession date in the agreement, so there is no delay.' : 'Leave blank if you have not got possession yet.'}
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>
          Payments you made
          {payments.length > 0 && (
            <span className="legend-meta">
              {payments.length} · {formatINRWhole(total)}
            </span>
          )}
        </legend>
        <p className="help block">
          Only payments towards the price of the flat. Leave out stamp duty, registration and GST.
        </p>

        {payments.length > 0 && (
          <div className="pay-list" ref={listRef}>
            <div className="pay-head" aria-hidden="true">
              <span className="sr">Sr.</span>
              <span>Date</span>
              <span>Amount</span>
              <span>Status</span>
              <span>Note <span className="opt">(optional)</span></span>
              <span />
            </div>
            {payments.map((p, i) => {
              const future = isProjected(p, today);
              return (
                <div className="pay-row" key={p.id}>
                  <span className="sr" aria-label={`Payment ${i + 1}`}>{i + 1}</span>
                  <input
                    type="date"
                    aria-label={`Payment ${i + 1} date`}
                    value={p.date}
                    onChange={(e) => update(p.id, { date: e.target.value })}
                  />
                  <AmountInput value={p.amount} ariaLabel={`Payment ${i + 1} amount`} onChange={(amount) => update(p.id, { amount })} />
                  <span className="status-cell">
                    {future ? (
                      <span className="tag tag-future" title="Dated after today: counted as a planned (projected) payment">Future</span>
                    ) : (
                      <span className="tag tag-paid" title="Dated today or earlier: already paid">Paid</span>
                    )}
                  </span>
                  <span className="note-cell">
                    <input
                      aria-label={`Payment ${i + 1} note`}
                      placeholder="Optional, e.g. Slab 5"
                      value={p.description}
                      onChange={(e) => update(p.id, { description: e.target.value })}
                    />
                  </span>
                  <button type="button" className="icon-btn" onClick={() => remove(p.id)} aria-label={`Remove payment ${i + 1}`} title="Remove">
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="pay-actions">
          <button type="button" className="btn primary" onClick={add}>+ Add payment</button>
          {!sortedByDate && (
            <button type="button" className="link" onClick={sortByDate} title="Renumber payments in date order">
              Sort by date
            </button>
          )}
          <button type="button" className="link" onClick={() => fileRef.current?.click()}>or import a CSV file</button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importCsv(f);
              e.target.value = '';
            }}
          />
        </div>
        <p className="help block">
          Payments dated after today count as <b>future</b> (planned) payments. A CSV file needs date and amount columns; a description column is optional.
        </p>
      </fieldset>
    </section>
  );
}
