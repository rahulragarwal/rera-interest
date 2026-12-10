import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { BothResults } from '../lib/calc';
import { formatINR, formatNumber } from '../lib/format';

/** Read-only: interest for each payment, so far and (if possession is in the future) by possession. */
export function BreakdownTable({ both }: { both: BothResults }) {
  const { t, tx, date } = useI18n();
  const { today: now, possession: pos } = both;
  const posById = new Map((pos?.rows ?? []).map((r) => [r.payment.id, r]));
  const tot = now.totals;
  const pt = pos?.totals;
  const hasFuture = tot.projected > 0;
  const nowEnd = now.end ? date(now.end.endDate) : '';
  const posEnd = pos?.end ? date(pos.end.endDate) : '';
  // Cards (phones): whole rupees without '.00'; the label keeps its date on one line.
  const money = (x: number) => formatINR(x).replace(/\.00$/, '');
  const nowLabel = now.end ? tx('So far (to {date})', { date: <span className="nw">{nowEnd}</span> }) : null;
  const posLabel = pos?.end ? tx('By possession (to {date})', { date: <span className="nw">{posEnd}</span> }) : null;
  const fig = (label: ReactNode, days: number | null, value: ReactNode) => (
    <div>
      <dt>
        {label}
        {days !== null && <span className="pc-days">{t('{n} days', { n: formatNumber(days) })}</span>}
      </dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <div className="breakdown">
      <div className="table-wrap breakdown-wrap">
      <table className="grid">
        <thead>
          {pos && (
            <tr className="group-head">
              <th colSpan={5} />
              <th colSpan={2} className="num">
                {t('So far (to {date})', { date: nowEnd })}
              </th>
              <th colSpan={2} className="num col-pos">
                {t('By possession (to {date})', { date: posEnd })}
              </th>
            </tr>
          )}
          <tr>
            <th>{t('Sr. No.')}</th>
            <th>{t('Paid on')}</th>
            <th>{t('Note')}</th>
            <th className="num">{t('Amount')}</th>
            <th>{t('Interest from')}</th>
            <th className="num">{t('Days')}</th>
            <th className="num">{t('Interest')}</th>
            {pos && <th className="num col-pos">{t('Days')}</th>}
            {pos && <th className="num col-pos">{t('Interest')}</th>}
          </tr>
        </thead>
        <tbody>
          {now.rows.map((r, i) => {
            const b = posById.get(r.payment.id);
            const from = b?.from ?? r.from;
            return (
              <tr key={r.payment.id} className={r.projected ? 'future' : ''}>
                <td className="idx">{i + 1}</td>
                <td className="period">
                  {date(r.payment.date) || '–'}
                  {r.projected && <span className="tag tag-future">{t('Future')}</span>}
                </td>
                <td className="muted">{r.payment.description}</td>
                <td className="num">{formatINR(r.payment.amount || 0)}</td>
                <td className="period">{from ? date(from) : <span className="muted">–</span>}</td>
                <td className="num">{formatNumber(r.days)}</td>
                <td className="num strong">
                  {r.days > 0 ? formatINR(r.interest) : <span className="muted small-note">{r.reason ? t(r.reason) : '–'}</span>}
                </td>
                {pos && <td className="num col-pos">{formatNumber(b?.days ?? 0)}</td>}
                {pos && (
                  <td className="num strong col-pos">
                    {b && b.days > 0 ? formatINR(b.interest) : <span className="muted small-note">{b?.reason ? t(b.reason) : '–'}</span>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          {hasFuture && (
            <>
              <tr className="sub-total">
                <td colSpan={3}>{t('Paid so far')}</td>
                <td className="num">{formatINR(tot.paid)}</td>
                <td colSpan={2} />
                <td className="num">{formatINR(tot.interestPaid)}</td>
                {pos && <td className="col-pos" />}
                {pos && <td className="num col-pos">{formatINR(pt!.interestPaid)}</td>}
              </tr>
              <tr className="sub-total">
                <td colSpan={3}>{t('Future payments')}</td>
                <td className="num">{formatINR(tot.projected)}</td>
                <td colSpan={2} />
                <td className="num">{formatINR(tot.interestProjected)}</td>
                {pos && <td className="col-pos" />}
                {pos && <td className="num col-pos">{formatINR(pt!.interestProjected)}</td>}
              </tr>
            </>
          )}
          <tr>
            <td colSpan={3}>{t('Total')}</td>
            <td className="num">{formatINR(tot.paid + tot.projected)}</td>
            <td colSpan={2} />
            <td className="num">{formatINR(tot.interest)}</td>
            {pos && <td className="col-pos" />}
            {pos && <td className="num col-pos">{formatINR(pt!.interest)}</td>}
          </tr>
        </tfoot>
      </table>
      </div>

      {/* Phones: the same figures as one card per payment, shown instead of the wide table. */}
      <ol className="pay-cards">
        {now.rows.map((r, i) => {
          const b = posById.get(r.payment.id);
          const from = b?.from ?? r.from;
          return (
            <li key={r.payment.id} className={`pay-card ${r.projected ? 'future' : ''}`}>
              <div className="pc-head">
                <span className="pc-sr">{i + 1}</span>
                <span className="pc-date nw">{date(r.payment.date) || '–'}</span>
                {r.projected && <span className="tag tag-future">{t('Future')}</span>}
                <span className="pc-amount">{money(r.payment.amount || 0)}</span>
              </div>
              {r.payment.description && <div className="pc-note">{r.payment.description}</div>}
              <div className="pc-from">
                {t('Interest from')}: <span className="nw">{from ? date(from) : '–'}</span>
              </div>
              <dl className="pc-figs">
                {fig(nowLabel, r.days > 0 ? r.days : null, r.days > 0 ? <b>{money(r.interest)}</b> : <span className="muted">{r.reason ? t(r.reason) : '–'}</span>)}
                {pos &&
                  fig(
                    posLabel,
                    b && b.days > 0 ? b.days : null,
                    b && b.days > 0 ? <b>{money(b.interest)}</b> : <span className="muted">{b?.reason ? t(b.reason) : '–'}</span>,
                  )}
              </dl>
            </li>
          );
        })}
        {[
          ...(hasFuture
            ? [
                { key: 'paid', label: t('Paid so far'), amount: tot.paid, now: tot.interestPaid, pos: pt?.interestPaid },
                { key: 'future', label: t('Future payments'), amount: tot.projected, now: tot.interestProjected, pos: pt?.interestProjected },
              ]
            : []),
          { key: 'total', label: t('Total'), amount: tot.paid + tot.projected, now: tot.interest, pos: pt?.interest },
        ].map((row) => (
          <li key={row.key} className={`pay-card pc-total ${row.key === 'total' ? 'grand' : ''}`}>
            <div className="pc-head">
              <span className="pc-label">{row.label}</span>
              <span className="pc-amount">{money(row.amount)}</span>
            </div>
            <dl className="pc-figs">
              {fig(nowLabel, null, <b>{money(row.now)}</b>)}
              {pos && fig(posLabel, null, <b>{money(row.pos ?? 0)}</b>)}
            </dl>
          </li>
        ))}
      </ol>

      <p className="help block">
        {t(
          'Interest starts the day after the possession date in the agreement, or the day after a payment if it was made later. It runs up to today for the interest so far, and up to the day before possession for the total: the day possession is given is not counted.',
        )}
      </p>
    </div>
  );
}
