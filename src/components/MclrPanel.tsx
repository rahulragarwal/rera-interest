import { useState } from 'react';
import { formatDMY } from '../lib/dates';
import { SBI_MCLR_URL, SEED_FETCHED_ON, mergeMclr, parsePastedMclr, seedMclr, sortDesc } from '../lib/mclr';
import type { MclrSync } from '../lib/mclrSync';
import type { MclrRow } from '../lib/types';

interface Props {
  rows: MclrRow[];
  usedDate?: string;
  onChange: (rows: MclrRow[]) => void;
  onMessage: (msg: string) => void;
  sync: MclrSync;
}

export function MclrPanel({ rows, usedDate, onChange, onMessage, sync }: Props) {
  const [paste, setPaste] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newRate, setNewRate] = useState('');
  const latest = sortDesc(rows)[0];

  const importPaste = () => {
    const { rows: incoming, skipped } = parsePastedMclr(paste);
    if (incoming.length) onChange(mergeMclr(rows, incoming));
    onMessage(`MCLR: added/updated ${incoming.length} row(s)${skipped ? `, skipped ${skipped} line(s)` : ''}.`);
    if (incoming.length) setPaste('');
  };

  const addRow = () => {
    const y3 = Number(newRate);
    if (!newDate || newRate === '' || !Number.isFinite(y3)) return onMessage('Enter an effective date and a 3Y rate.');
    onChange(mergeMclr(rows, [{ effectiveDate: newDate, y3 }]));
    setNewDate('');
    setNewRate('');
  };

  const editRate = (date: string, y3: number) =>
    onChange(rows.map((r) => (r.effectiveDate === date ? { ...r, y3 } : r)));

  return (
    <details className="sub-panel no-print">
      <summary>
        SBI 3Y MCLR history: {rows.length} rates
        {latest && <span className="muted"> · latest {latest.y3.toFixed(2)}% from {formatDMY(latest.effectiveDate)}</span>}
        <span className={`sync-badge ${sync.state}`}>
          {sync.state === 'checking'
            ? 'checking SBI…'
            : sync.state === 'failed'
              ? 'SBI not reachable'
              : sync.source === 'build'
                ? `SBI rates as of ${formatDMY(sync.fetchedAt!.slice(0, 10))}`
                : 'up to date with SBI'}
        </span>
      </summary>
      <p className={`sync-status ${sync.state}`}>
        {sync.state === 'checking' && 'Checking SBI for new rates…'}
        {sync.state === 'ok' &&
          sync.source === 'build' &&
          `Rates read from SBI on ${formatDMY(sync.fetchedAt!.slice(0, 10))}; this site re-reads SBI every day. ` +
            (sync.changed?.length ? `Added or updated ${sync.changed.length} rate(s) in your table.` : '')}
        {sync.state === 'ok' &&
          sync.source !== 'build' &&
          `Checked SBI at ${new Date(sync.fetchedAt!).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}: ` +
            (sync.changed?.length ? `added or updated ${sync.changed.length} rate(s).` : 'no new rates.')}
        {sync.state === 'failed' && `Could not reach SBI (${sync.error}). Using the saved rates.`}
      </p>
      <p className="muted">
        Rates come from <a href={SBI_MCLR_URL} target="_blank" rel="noreferrer">SBI's MCLR historical data</a>. Run on your
        computer, the app checks SBI every time it opens; the hosted site re-reads SBI daily. The built-in copy is from {formatDMY(SEED_FETCHED_ON)}. You can also add or edit a
        rate by hand below. The highlighted row is the one in use.
      </p>
      <div className="mclr-layout">
        <div className="table-wrap mclr-table">
          <table className="grid compact">
            <thead>
              <tr>
                <th>Effective from</th>
                <th className="num">3Y MCLR %</th>
                <th aria-label="Delete" />
              </tr>
            </thead>
            <tbody>
              {sortDesc(rows).map((r) => (
                <tr key={r.effectiveDate} className={r.effectiveDate === usedDate ? 'used' : ''}>
                  <td>
                    {formatDMY(r.effectiveDate)}
                    {r.effectiveDate === usedDate && <span className="tag-inuse">in use</span>}
                  </td>
                  <td className="num">
                    <input
                      type="number"
                      step="0.01"
                      className="rate"
                      aria-label={`3Y MCLR from ${formatDMY(r.effectiveDate)}`}
                      value={r.y3}
                      onChange={(e) => editRate(r.effectiveDate, Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Delete rate"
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
            <div className="label">Add a rate</div>
            <div className="row">
              <input type="date" aria-label="Effective date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
              <input
                type="number"
                step="0.01"
                placeholder="3Y %"
                aria-label="3Y MCLR %"
                className="rate"
                value={newRate}
                onChange={(e) => setNewRate(e.target.value)}
              />
              <button type="button" className="btn" onClick={addRow}>Add</button>
            </div>
          </div>
          <div className="mini-form">
            <div className="label">Paste rows from the SBI page</div>
            <textarea
              rows={4}
              placeholder={'15.11.2026  7.85 7.85 8.40 8.75 8.85 8.90 8.95\n(last number on each line = 3Y)'}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <div className="actions">
              <button type="button" className="btn" onClick={importPaste} disabled={!paste.trim()}>Import pasted rows</button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  if (confirm('Replace the MCLR table with the original SBI data? Your edits to it will be lost.')) onChange(seedMclr());
                }}
              >
                Reset to SBI data
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
