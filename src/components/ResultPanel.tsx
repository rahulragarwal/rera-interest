import { useI18n } from '../i18n';
import type { BothResults } from '../lib/calc';
import { addDays, isValidISO } from '../lib/dates';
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

export const MISSING_POSSESSION_DATE = 'Enter the possession date in the agreement.';

export function ResultPanel({ both, settings: s, payments, today, onSettings, onShowRate, onExport, onPrint, onSample }: Props) {
  const { t, tx, date } = useI18n();
  const { today: now, possession: pos } = both;
  const hasDate = isValidISO(s.plannedPossession);
  const hasPayment = payments.some((p) => isValidISO(p.date) && p.amount > 0);
  const ready = hasDate && hasPayment;
  const errors = now.errors.filter((e) => e !== MISSING_POSSESSION_DATE);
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
  const b = (text: string) => <b>{text}</b>;
  const days = (n: number) => b(t('{n} days', { n: formatNumber(n) }));
  // A date kept on one line (on phones it would otherwise break at a hyphen).
  const d = (iso: string) => <span className="nw">{date(iso)}</span>;

  return (
    <section className="card result" aria-live="polite" aria-labelledby="result-title">
      {!ready ? (
        <div className="result-empty">
          <h2 id="result-title">{t('Your interest will appear here')}</h2>
          <ol>
            <li className={hasDate ? 'done' : ''}>{t('Enter the possession date in your agreement')}</li>
            <li className={hasPayment ? 'done' : ''}>{t('Add the payments you made')}</li>
          </ol>
          <p className="muted">
            {t("The builder owes simple interest at SBI's MCLR + 2% a year on what you paid, for every day possession is late.")}
          </p>
          <button type="button" className="btn" onClick={onSample}>
            {t('See an example')}
          </button>
        </div>
      ) : errors.length > 0 || !ok ? (
        <div className="result-empty">
          <h2 id="result-title">{t('Check your details')}</h2>
          <ul className="callout err">
            {errors.map((e) => (
              <li key={e}>{t(e)}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          {/* The rate, once, for both figures, with the date of the MCLR used */}
          <p className="rate-line">
            {tx('Rate {rate}', { rate: b(t('{pct} a year', { pct: formatPct(rate!.ratePct) })) })}{' '}
            <span className="muted">
              {rate!.source === 'table'
                ? tx('(SBI MCLR {mclr} from {date} + {margin})', {
                    mclr: formatPct(rate!.mclrPct),
                    date: d(rate!.effectiveDate!),
                    margin: formatPct(rate!.marginPct),
                  })
                : t('(MCLR {mclr} entered by you + {margin})', { mclr: formatPct(rate!.mclrPct), margin: formatPct(rate!.marginPct) })}
            </span>{' '}
            <button type="button" className="link small" onClick={onShowRate}>
              {t('change')}
            </button>
          </p>

          {pos && pos.end ? (
            <>
              {/* Possession still to come: the headline is the total by possession */}
              <div className="answer">
                <div className="answer-label" id="result-title">
                  <span>{tx('Total interest by possession on {date}', { date: d(pos.end.endDate) })}</span>
                  <span className="badge-estimate">{t('Estimate')}</span>
                </div>
                <div className="answer-value">{formatINRWhole(totalR)}</div>
                <p className="answer-explain">
                  {tx(
                    pos.totals.interestProjected > 0
                      ? 'For {days} of delay, {from} to {to}, on the {amount} paid and to be paid. Interest is growing by about {daily} a day.'
                      : 'For {days} of delay, {from} to {to}, on the {amount} you paid. Interest is growing by about {daily} a day.',
                    {
                      days: days(pos.totals.delayDays),
                      from: d(delayStart),
                      to: d(pos.end.lastDay),
                      amount: b(formatINRWhole(pos.totals.principalEarning)),
                      daily: b(formatINRWhole(now.totals.dailyAccrual)),
                    },
                  )}
                </p>
              </div>

              <div className="answer-block-2">
                <div className="answer-label">{t('How it adds up')}</div>
                <table className="sum-table">
                  <tbody>
                    <tr>
                      <td className="op" />
                      <td>
                        {t('Interest so far')}
                        <span className="sub">
                          {tx('{n} days, to today ({date})', { n: formatNumber(now.totals.delayDays), date: d(now.end!.endDate) })}
                        </span>
                      </td>
                      <td className="num">{formatINRWhole(soFarR)}</td>
                    </tr>
                    <tr>
                      <td className="op">+</td>
                      <td>
                        {t('More interest on what you paid')}
                        <span className="sub">
                          {t('{n} more days on {amount}', { n: formatNumber(moreDays), amount: formatINRWhole(now.totals.principalEarning) })}
                        </span>
                      </td>
                      <td className="num">{formatINRWhole(morePaidR)}</td>
                    </tr>
                    {pos.totals.projected > 0 && (
                      <tr className={s.includeProjected ? '' : 'off'}>
                        <td className="op">+</td>
                        <td>
                          {t('Interest on future payments')}
                          <span className="sub">{t('{amount} still to pay', { amount: formatINRWhole(pos.totals.projected) })}</span>
                          <label className="check inline">
                            <input
                              type="checkbox"
                              checked={s.includeProjected}
                              onChange={(e) => onSettings({ includeProjected: e.target.checked })}
                            />
                            <span>{t('Count in this estimate')}</span>
                          </label>
                        </td>
                        <td className="num">{s.includeProjected ? formatINRWhole(futureR) : t('not counted')}</td>
                      </tr>
                    )}
                    <tr className="total">
                      <td className="op">=</td>
                      <td>
                        {t('Total by possession')}
                        <span className="sub">{t('{n} days of delay', { n: formatNumber(pos.totals.delayDays) })}</span>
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
                {possessionGiven ? t('Interest the builder owes you') : t('Interest owed to you so far')}
              </div>
              <div className="answer-value">{formatINRWhole(now.totals.interest)}</div>
              <p className="answer-explain">
                {possessionGiven
                  ? tx('For {days} of delay, {from} to {to}, the day before possession, on the {amount} you paid.', {
                      days: days(now.totals.delayDays),
                      from: d(delayStart),
                      to: d(now.end!.lastDay),
                      amount: b(formatINRWhole(now.totals.principalEarning)),
                    })
                  : tx('For {days} of delay, {from} to today ({to}), on the {amount} you paid. It goes up by about {daily} every day.', {
                      days: days(now.totals.delayDays),
                      from: d(delayStart),
                      to: d(now.end!.endDate),
                      amount: b(formatINRWhole(now.totals.principalEarning)),
                      daily: b(formatINRWhole(now.totals.dailyAccrual)),
                    })}
              </p>
            </div>
          )}

          {!possessionGiven && !pos && <p className="hint-line">{t('Add your actual possession date to also see the total by possession.')}</p>}
          <label className="field print-name no-print">
            <span className="label">
              {t('Name on printout and download')} <span className="opt">{t('optional')}</span>
            </span>
            <input value={s.flatName} placeholder={t('e.g. Flat A-1203, Project name')} onChange={(e) => onSettings({ flatName: e.target.value })} />
          </label>
          <div className="result-actions no-print">
            <button type="button" className="btn primary" onClick={onExport}>
              {t('Download (Excel CSV)')}
            </button>
            <button type="button" className="btn" onClick={onPrint}>
              {t('Print / PDF')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
