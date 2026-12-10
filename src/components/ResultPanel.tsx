import type { BothResults } from '../lib/calc';
import { addDays, formatDMY, isValidISO } from '../lib/dates';
import { formatINRWhole, formatNumber, formatPct } from '../lib/format';
import type { Payment, Settings } from '../lib/types';

interface Props {
  both: BothResults;
  settings: Settings;
  payments: Payment[];
  today: string;
  onSettings: (patch: Partial<Settings>) => void;
  onShowRate: () => void;
  onExport: () => void;
  onPrint: () => void;
  onSample: () => void;
}

export function ResultPanel({ both, settings: s, payments, today, onSettings, onShowRate, onExport, onPrint, onSample }: Props) {
  const { today: now, possession: pos } = both;
  const hasDate = isValidISO(s.plannedPossession);
  const hasPayment = payments.some((p) => isValidISO(p.date) && p.amount > 0);
  const ready = hasDate && hasPayment;
  const errors = now.errors.filter((e) => !e.startsWith('Enter the possession date in the agreement'));
  const ok = ready && now.errors.length === 0 && now.rate && now.end;
  // Possession already given: interest has stopped, one final figure.
  const possessionGiven = isValidISO(s.actualPossession) && s.actualPossession <= today;
  const rate = now.rate;
  const delayStart = isValidISO(s.plannedPossession) ? addDays(s.plannedPossession, 1) : '';
  const soFarR = Math.round(now.totals.interest);
  const futureR = pos ? Math.round(pos.totals.interestProjected) : 0;
  const totalR = pos ? Math.round(pos.totals.interest) : 0;
  const morePaidR = totalR - soFarR - futureR;
  const moreDays = pos ? pos.totals.delayDays - now.totals.delayDays : 0;

  return (
    <section className="card result" aria-live="polite" aria-labelledby="result-title">
      {!ready ? (
        <div className="result-empty">
          <h2 id="result-title">Your interest will appear here</h2>
          <ol>
            <li className={hasDate ? 'done' : ''}>Enter the possession date in your agreement</li>
            <li className={hasPayment ? 'done' : ''}>Add the payments you made</li>
          </ol>
          <p className="muted">
            The builder owes simple interest at SBI's MCLR + 2% a year on what you paid, for every day possession is late.
          </p>
          <button type="button" className="btn" onClick={onSample}>See an example</button>
        </div>
      ) : errors.length > 0 || !ok ? (
        <div className="result-empty">
          <h2 id="result-title">Check your details</h2>
          <ul className="callout err">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          {/* The rate, once, for both figures */}
          <p className="rate-line">
            Rate <b>{formatPct(rate!.ratePct)} a year</b>{' '}
            <span className="muted">(SBI MCLR {formatPct(rate!.mclrPct)} + {formatPct(rate!.marginPct)})</span>{' '}
            <button type="button" className="link small" onClick={onShowRate}>change</button>
          </p>

          {pos && pos.end ? (
            <>
              {/* Possession still to come: the headline is the total by possession */}
              <div className="answer">
                <div className="answer-label" id="result-title">
                  Total interest by possession on {formatDMY(pos.end.endDate)}
                  <span className="badge-estimate">Estimate</span>
                </div>
                <div className="answer-value">{formatINRWhole(totalR)}</div>
                <p className="answer-explain">
                  For <b>{formatNumber(pos.totals.delayDays)} days</b> of delay, {formatDMY(delayStart)} to {formatDMY(pos.end.endDate)}, on the{' '}
                  <b>{formatINRWhole(pos.totals.principalEarning)}</b> {pos.totals.interestProjected > 0 ? 'paid and to be paid' : 'you paid'}. Interest is
                  growing by about <b>{formatINRWhole(now.totals.dailyAccrual)}</b> a day.
                </p>
              </div>

              <div className="answer-block-2">
                <div className="answer-label">How it adds up</div>
                <table className="sum-table">
                  <tbody>
                    <tr>
                      <td className="op" />
                      <td>
                        Interest so far
                        <span className="sub">{formatNumber(now.totals.delayDays)} days, to today ({formatDMY(now.end!.endDate)})</span>
                      </td>
                      <td className="num">{formatINRWhole(soFarR)}</td>
                    </tr>
                    <tr>
                      <td className="op">+</td>
                      <td>
                        More interest on what you paid
                        <span className="sub">
                          {formatNumber(moreDays)} more days on {formatINRWhole(now.totals.principalEarning)}
                        </span>
                      </td>
                      <td className="num">{formatINRWhole(morePaidR)}</td>
                    </tr>
                    {pos.totals.projected > 0 && (
                      <tr className={s.includeProjected ? '' : 'off'}>
                        <td className="op">+</td>
                        <td>
                          Interest on future payments
                          <span className="sub">{formatINRWhole(pos.totals.projected)} still to pay</span>
                          <label className="check inline">
                            <input type="checkbox" checked={s.includeProjected} onChange={(e) => onSettings({ includeProjected: e.target.checked })} />
                            <span>Count in this estimate</span>
                          </label>
                        </td>
                        <td className="num">{s.includeProjected ? formatINRWhole(futureR) : 'not counted'}</td>
                      </tr>
                    )}
                    <tr className="total">
                      <td className="op">=</td>
                      <td>
                        Total by possession
                        <span className="sub">{formatNumber(pos.totals.delayDays)} days of delay</span>
                      </td>
                      <td className="num">{formatINRWhole(totalR)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* Possession given, or no actual date yet: the headline is interest to date */
            <div className="answer">
              <div className="answer-label" id="result-title">
                {possessionGiven ? 'Interest the builder owes you' : 'Interest owed to you so far'}
              </div>
              <div className="answer-value">{formatINRWhole(now.totals.interest)}</div>
              <p className="answer-explain">
                For <b>{formatNumber(now.totals.delayDays)} days</b> of delay, {formatDMY(delayStart)} to{' '}
                {possessionGiven ? `possession on ${formatDMY(now.end!.endDate)}` : `today (${formatDMY(now.end!.endDate)})`}, on the{' '}
                <b>{formatINRWhole(now.totals.principalEarning)}</b> you paid.
                {!possessionGiven && (
                  <>
                    {' '}It goes up by about <b>{formatINRWhole(now.totals.dailyAccrual)}</b> every day.
                  </>
                )}
              </p>
            </div>
          )}

          {!possessionGiven && !pos && (
            <p className="hint-line">Add your actual possession date to also see the total by possession.</p>
          )}
          <div className="result-actions no-print">
            <button type="button" className="btn primary" onClick={onExport}>Download (Excel CSV)</button>
            <button type="button" className="btn" onClick={onPrint}>Print / PDF</button>
          </div>
        </>
      )}
    </section>
  );
}
