import { useState } from 'react';
import { useI18n } from '../i18n';
import { SBI_MCLR_URL, SEED_FETCHED_ON, mergeMclr, parsePastedMclr, seedMclr, sortDesc } from '../lib/mclr';
import type { MclrSync } from '../lib/mclrSync';
import type { MclrRow } from '../lib/types';
import { DateInput } from './DateInput';

interface Props {
  rows: MclrRow[];
  usedDate?: string;
  onChange: (rows: MclrRow[]) => void;
  onMessage: (msg: string) => void;
  sync: MclrSync;
}

export function MclrPanel({ rows, usedDate, onChange, onMessage, sync }: Props) {
  const { t, tx, date } = useI18n();
  const [paste, setPaste] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newRate, setNewRate] = useState('');
  const latest = sortDesc(rows)[0];
  const syncDate = sync.fetchedAt ? date(sync.fetchedAt.slice(0, 10)) : '';

  const importPaste = () => {
    const { rows: incoming, skipped } = parsePastedMclr(paste);
    if (incoming.length) onChange(mergeMclr(rows, incoming.map((r) => ({ ...r, manual: true }))));
    onMessage(
      skipped
        ? t('MCLR: added/updated {n} row(s), skipped {m} line(s).', { n: incoming.length, m: skipped })
        : t('MCLR: added/updated {n} row(s).', { n: incoming.length }),
    );
    if (incoming.length) setPaste('');
  };

  const addRow = () => {
    const y3 = Number(newRate);
    if (!newDate || newRate === '' || !Number.isFinite(y3)) return onMessage(t('Enter an effective date and a 3Y rate.'));
    onChange(mergeMclr(rows, [{ effectiveDate: newDate, y3, manual: true }]));
    setNewDate('');
    setNewRate('');
  };

  // A rate changed by hand is kept: SBI updates no longer overwrite it.
  const editRate = (d: string, y3: number) => onChange(rows.map((r) => (r.effectiveDate === d ? { ...r, y3, manual: true } : r)));
  const changedCount = sync.changed?.length ?? 0;

  return (
    <details className="sub-panel no-print">
      <summary>
        {t('SBI 3Y MCLR history: {n} rates', { n: rows.length })}
        {latest && (
          <span className="muted">
            {' · '}
            {t('latest {rate}% from {date}', { rate: latest.y3.toFixed(2), date: date(latest.effectiveDate) })}
          </span>
        )}
        <span className={`sync-badge ${sync.state}`}>
          {sync.state === 'checking'
            ? t('checking SBI…')
            : sync.state === 'failed'
              ? t('SBI not reachable')
              : sync.source === 'build'
                ? t('SBI rates as of {date}', { date: syncDate })
                : t('up to date with SBI')}
        </span>
      </summary>
      <p className={`sync-status ${sync.state}`}>
        {sync.state === 'checking' && t('Checking SBI for new rates…')}
        {sync.state === 'ok' &&
          sync.source === 'build' &&
          t('Rates read from SBI on {date}; this site re-reads SBI every day.', { date: syncDate }) +
            (changedCount ? ' ' + t('Added or updated {n} rate(s) in your table.', { n: changedCount }) : '')}
        {sync.state === 'ok' &&
          sync.source !== 'build' &&
          t('Checked SBI at {time}:', {
            time: new Date(sync.fetchedAt!).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          }) +
            ' ' +
            (changedCount ? t('added or updated {n} rate(s).', { n: changedCount }) : t('no new rates.'))}
        {sync.state === 'failed' && t('Could not reach SBI ({error}). Using the saved rates.', { error: sync.error ?? '' })}
      </p>
      <p className="muted">
        {tx(
          'Rates come from {link}. Run on your computer, the app checks SBI every time it opens; the hosted site re-reads SBI daily. The built-in copy is from {date}. You can also add or edit a rate by hand below. The highlighted row is the one in use.',
          {
            link: (
              <a href={SBI_MCLR_URL} target="_blank" rel="noreferrer">
                {t("SBI's MCLR historical data")}
              </a>
            ),
            date: date(SEED_FETCHED_ON),
          },
        )}
      </p>
      <div className="mclr-layout">
        <div className="table-wrap mclr-table">
          <table className="grid compact">
            <thead>
              <tr>
                <th>{t('Effective from')}</th>
                <th className="num">{t('3Y MCLR %')}</th>
                <th aria-label={t('Delete')} />
              </tr>
            </thead>
            <tbody>
              {sortDesc(rows).map((r) => (
                <tr key={r.effectiveDate} className={r.effectiveDate === usedDate ? 'used' : ''}>
                  <td>
                    {date(r.effectiveDate)}
                    {r.effectiveDate === usedDate && <span className="tag-inuse">{t('in use')}</span>}
                    {r.manual && (
                      <span className="tag-edited" title={t('Changed by you: SBI updates leave this rate alone. Use Reset to SBI data to undo.')}>
                        {t('edited')}
                      </span>
                    )}
                  </td>
                  <td className="num">
                    <input
                      type="number"
                      step="0.01"
                      className="rate"
                      aria-label={t('3Y MCLR from {date}', { date: date(r.effectiveDate) })}
                      value={r.y3}
                      onChange={(e) => editRate(r.effectiveDate, Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('Delete rate')}
                      onClick={() => onChange(rows.filter((x) => x.effectiveDate !== r.effectiveDate))}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mclr-side">
          <div className="mini-form">
            <div className="label">{t('Add a rate')}</div>
            <div className="row">
              <DateInput value={newDate} ariaLabel={t('Effective date')} onChange={setNewDate} />
              <input
                type="number"
                step="0.01"
                placeholder={t('3Y %')}
                aria-label={t('3Y MCLR %')}
                className="rate"
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
              />
              <button type="button" className="btn" onClick={addRow}>
                {t('Add')}
              </button>
            </div>
          </div>
          <div className="mini-form">
            <div className="label">{t('Paste rows from the SBI page')}</div>
            <textarea
              rows={4}
              placeholder={'15.11.2026  7.85 7.85 8.40 8.75 8.85 8.90 8.95\n' + t('(last number on each line = 3Y)')}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <div className="actions">
              <button type="button" className="btn" onClick={importPaste} disabled={!paste.trim()}>
                {t('Import pasted rows')}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  if (confirm(t('Replace the MCLR table with the original SBI data? Your edits to it will be lost.'))) onChange(seedMclr());
                }}
              >
                {t('Reset to SBI data')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
