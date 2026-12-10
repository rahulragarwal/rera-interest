import { useRef } from 'react';
import { useI18n } from '../i18n';
import { isProjected } from '../lib/calc';
import { newId, parsePaymentsCsv } from '../lib/csv';
import { isValidISO } from '../lib/dates';
import { formatINRWhole } from '../lib/format';
import type { Payment, Settings } from '../lib/types';
import { AmountInput } from './AmountInput';
import { DateInput } from './DateInput';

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
  const { t, tx } = useI18n();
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
      const inputs = listRef.current?.querySelectorAll<HTMLInputElement>('input.date-text');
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
    const head = Object.keys(datePatch).length
      ? t('Imported {n} payment(s) and the possession dates.', { n: incoming.length })
      : t('Imported {n} payment(s).', { n: incoming.length });
    onMessage(head + (errors.length ? ' ' + errors.join(' ') : ''));
  };

  return (
    <section className="card inputs" aria-labelledby="inputs-title">
      <div className="card-head">
        <h2 id="inputs-title">{t('Your details')}</h2>
        {(payments.length > 0 || s.plannedPossession) && (
          <button type="button" className="link quiet" onClick={onClear}>
            {t('Clear all')}
          </button>
        )}
      </div>

      <fieldset className="group">
        <legend>{t('Possession dates')}</legend>
        <div className="two">
          <label className="field">
            <span className="label">{t('Possession date in agreement')}</span>
            <DateInput value={s.plannedPossession} ariaLabel={t('Possession date in agreement')} onChange={(v) => onSettings({ plannedPossession: v })} />
            <span className="help">{t('Interest starts the day after this date.')}</span>
          </label>
          <label className="field">
            <span className="label">
              {t('Actual possession date')} <span className="opt">{t('optional')}</span>
            </span>
            <DateInput
              value={s.actualPossession}
              invalid={actualBeforePlanned}
              ariaLabel={t('Actual possession date')}
              onChange={(v) => onSettings({ actualPossession: v })}
            />
            <span className={`help ${actualBeforePlanned ? 'err' : ''}`}>
              {actualBeforePlanned
                ? t('This is before the possession date in the agreement, so there is no delay.')
                : t('Leave blank if you have not got possession yet.')}
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>
          {t('Payments you made')}
          {payments.length > 0 && (
            <span className="legend-meta">
              {payments.length} · {formatINRWhole(total)}
            </span>
          )}
        </legend>
        <p className="help block">{t('Only payments towards the price of the flat. Leave out stamp duty, registration and GST.')}</p>

        {payments.length > 0 && (
          <div className="pay-list" ref={listRef}>
            <div className="pay-head" aria-hidden="true">
              <span className="sr">{t('Sr.')}</span>
              <span>{t('Date')}</span>
              <span>{t('Amount')}</span>
              <span>{t('Status')}</span>
              <span>
                {t('Note')} <span className="opt">{t('(optional)')}</span>
              </span>
              <span />
            </div>
            {payments.map((p, i) => {
              const future = isProjected(p, today);
              const n = i + 1;
              return (
                <div className="pay-row" key={p.id}>
                  <span className="sr" aria-label={t('Payment {n}', { n })}>
                    {n}
                  </span>
                  <DateInput value={p.date} ariaLabel={t('Payment {n} date', { n })} onChange={(v) => update(p.id, { date: v })} />
                  <AmountInput value={p.amount} ariaLabel={t('Payment {n} amount', { n })} onChange={(amount) => update(p.id, { amount })} />
                  <span className="status-cell">
                    {future ? (
                      <span className="tag tag-future" title={t('Dated after today: counted as a planned (projected) payment')}>
                        {t('Future')}
                      </span>
                    ) : (
                      <span className="tag tag-paid" title={t('Dated today or earlier: already paid')}>
                        {t('Paid')}
                      </span>
                    )}
                  </span>
                  <span className="note-cell">
                    <input
                      aria-label={t('Payment {n} note', { n })}
                      placeholder={t('Optional, e.g. Slab 5')}
                      value={p.description}
                      onChange={(e) => update(p.id, { description: e.target.value })}
                    />
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => remove(p.id)}
                    aria-label={t('Remove payment {n}', { n })}
                    title={t('Remove')}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="pay-actions">
          <button type="button" className="btn primary" onClick={add}>
            {t('+ Add payment')}
          </button>
          {!sortedByDate && (
            <button type="button" className="link" onClick={sortByDate} title={t('Renumber payments in date order')}>
              {t('Sort by date')}
            </button>
          )}
          <button type="button" className="link" onClick={() => fileRef.current?.click()}>
            {t('or import a CSV file')}
          </button>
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
          {tx(
            'Payments dated after today count as {future} (planned) payments. A CSV file needs date and amount columns; a description column is optional.',
            { future: <b>{t('future')}</b> },
          )}
        </p>
      </fieldset>
    </section>
  );
}
