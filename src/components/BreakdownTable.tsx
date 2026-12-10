import { useI18n } from '../i18n';
import type { BothResults } from '../lib/calc';
import { formatINR, formatNumber } from '../lib/format';

/** Read-only: interest for each payment, so far and (if possession is in the future) by possession. */
export function BreakdownTable({ both }: { both: BothResults }) {
  const { t, date } = useI18n();
  const { today: now, possession: pos } = both;
  const posById = new Map((pos?.rows ?? []).map((r) => [r.payment.id, r]));
  const tot = now.totals;
  const pt = pos?.totals;
  const hasFuture = tot.projected > 0;
  const nowEnd = now.end ? date(now.end.endDate) : '';
  const posEnd = pos?.end ? date(pos.end.endDate) : '';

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
      <p className="help block">
        {t(
          'Interest starts the day after the possession date in the agreement, or the day after a payment if it was made later. It runs up to today for the interest so far, and up to the day before possession for the total: the day possession is given is not counted.',
        )}
      </p>
    </div>
  );
}
