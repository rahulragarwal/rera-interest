import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { monthLabel, useI18n } from '../i18n';
import type { MonthPoint } from '../lib/calc';
import { minISO, monthEnd } from '../lib/dates';
import { formatINR, formatINRShort } from '../lib/format';
import type { ChartView } from '../lib/types';

// Categorical slots 1 and 2 of the validated reference palette, with their dark-surface steps.
const COLORS = {
  light: { paid: '#257de0', projected: '#f47230', grid: '#e7e7e7', axis: '#c2c2c2', ink: '#191919', ink2: '#666666', surface: '#ffffff', gap: '#ffffff', ring: 'rgba(11,11,11,0.10)' },
  dark: { paid: '#338ced', projected: '#e76624', grid: '#303030', axis: '#474747', ink: '#efefef', ink2: '#9c9c9c', surface: '#191919', gap: '#181d1c', ring: 'rgba(255,255,255,0.10)' },
};

const VIEWS: [ChartView, string][] = [
  ['monthly', 'Each month'],
  ['cumulative', 'Running total'],
  ['both', 'Both'],
];

interface Props {
  data: MonthPoint[];
  view: ChartView;
  onViewChange: (v: ChartView) => void;
  /** First day of delay (day after the possession date in the agreement). */
  startDate: string;
  /** Last day that earns interest (the day before possession, or today). */
  endDate: string;
  /** Today, when the chart runs on past it to a future possession date. */
  today?: string;
  /** Interest owed up to and including today. */
  todayInterest?: number;
  dark?: boolean;
}

type Point = MonthPoint & { from: string; to: string; isToday?: boolean };

export function MonthlyChart({ data: raw, view, onViewChange, startDate, endDate, today, todayInterest, dark }: Props) {
  const { t, lang, date } = useI18n();
  const c = dark ? COLORS.dark : COLORS.light;
  // Each point covers part of a month: from its first day (or the first day of delay) to its last (or the end date).
  const data: Point[] = raw.map((d) => {
    const first = `${d.month}-01`;
    return {
      ...d,
      label: monthLabel(lang, d.month),
      from: first < startDate ? startDate : first,
      to: minISO(monthEnd(first), endDate),
    };
  });
  // The running total gets an extra point for today, so the "Today" line reads the interest owed so far,
  // not the total at the end of this month.
  const todayMonth = today?.slice(0, 7);
  const todayIdx = todayMonth ? data.findIndex((d) => d.month === todayMonth) : -1;
  const todayPoint: Point | undefined =
    today && todayIdx >= 0 && data[todayIdx].to > today
      ? {
          ...data[todayIdx],
          label: date(today),
          to: today,
          isToday: true,
          cumulativePaid: todayInterest ?? 0,
          cumulativeProjected: 0,
          cumulative: todayInterest ?? 0,
        }
      : undefined;
  const cumulativeData = todayPoint ? [...data.slice(0, todayIdx), todayPoint, ...data.slice(todayIdx)] : data;
  const onPaid = t('On paid');
  const onFuture = t('On future');
  const hasProjected = data.some((d) => d.projected > 0);
  const tick = { fontSize: 12, fill: c.ink2 };
  const tooltipFor = (kind: 'monthly' | 'cumulative') => (
    <Tooltip
      labelFormatter={(label, payload) => {
        const p = payload?.[0]?.payload as Point | undefined;
        if (!p) return label;
        if (p.isToday) return t('Today ({date}): interest so far', { date: date(p.to) });
        return kind === 'monthly'
          ? t('{month}: interest from {from} to {to}', { month: String(label), from: date(p.from), to: date(p.to) })
          : t('{month}: total up to {to}', { month: String(label), to: date(p.to) });
      }}
      formatter={(v, name) => [formatINR(Number(v)), name]}
      cursor={{ fill: dark ? 'rgba(51,140,237,0.12)' : 'rgba(37,125,224,0.08)', stroke: c.axis }}
      contentStyle={{ borderRadius: 8, border: `1px solid ${c.ring}`, fontSize: 13, background: c.surface, color: c.ink }}
      labelStyle={{ color: c.ink }}
      itemStyle={{ color: c.ink }}
    />
  );
  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: 8 },
  };
  const xAxis = <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: c.axis }} minTickGap={28} />;
  const yAxis = <YAxis tickFormatter={formatINRShort} tick={tick} tickLine={false} axisLine={false} width={64} />;
  const grid = <CartesianGrid stroke={c.grid} vertical={false} />;
  const todayMark = (x: string | undefined) =>
    x ? (
      <ReferenceLine
        x={x}
        stroke={c.ink}
        strokeDasharray="4 3"
        label={{ value: t('Today'), position: 'insideTopRight', fill: c.ink2, fontSize: 12 }}
      />
    ) : null;
  // Legend text stays in the text colour; the swatch carries the series colour.
  const legend = hasProjected ? (
    <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} formatter={(value) => <span style={{ color: c.ink2 }}>{value}</span>} />
  ) : null;

  const monthly = (
    <figure className="chart-fig">
      <figcaption>{t('Interest accrued each month')}</figcaption>
      <ResponsiveContainer width="100%" height={view === 'both' ? 240 : 320}>
        <BarChart {...common} barCategoryGap="12%">
          {grid}
          {xAxis}
          {yAxis}
          {tooltipFor('monthly')}
          {legend}
          {todayMark(todayMonth && todayIdx >= 0 ? data[todayIdx].label : undefined)}
          <Bar
            isAnimationActive={false}
            dataKey="paid"
            stackId="m"
            name={onPaid}
            fill={c.paid}
            stroke={c.gap}
            strokeWidth={hasProjected ? 1 : 0}
            radius={hasProjected ? 0 : [4, 4, 0, 0]}
          />
          {hasProjected && (
            <Bar
              isAnimationActive={false}
              dataKey="projected"
              stackId="m"
              name={onFuture}
              fill={c.projected}
              stroke={c.gap}
              strokeWidth={1}
              radius={[4, 4, 0, 0]}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );

  const cumulative = (
    <figure className="chart-fig">
      <figcaption>{t('Cumulative interest')}</figcaption>
      <ResponsiveContainer width="100%" height={view === 'both' ? 240 : 320}>
        <AreaChart {...common} data={cumulativeData}>
          {grid}
          {xAxis}
          {yAxis}
          {tooltipFor('cumulative')}
          {legend}
          {todayMark(todayPoint?.label)}
          <Area
            type="monotone"
            isAnimationActive={false}
            dataKey="cumulativePaid"
            stackId="c"
            name={onPaid}
            stroke={c.paid}
            strokeWidth={2}
            fill={c.paid}
            fillOpacity={dark ? 0.25 : 0.18}
          />
          {hasProjected && (
            <Area
              type="monotone"
              isAnimationActive={false}
              dataKey="cumulativeProjected"
              stackId="c"
              name={onFuture}
              stroke={c.projected}
              strokeWidth={2}
              fill={c.projected}
              fillOpacity={dark ? 0.28 : 0.22}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );

  return (
    <div>
      <div className="tab-toolbar">
        <p className="help">
          <span className="not-phone">{t('Hover over the chart to see exact figures.')}</span>
          <span className="phone-only">{t('Tap the chart to see exact figures.')}</span>
        </p>
        <div className="seg" role="radiogroup" aria-label={t('Chart view')}>
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => onViewChange(v)}>
              {t(label)}
            </button>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <div className="empty small">
          <p className="muted">{t('The chart appears once there is a delay period and at least one payment.')}</p>
        </div>
      ) : (
        <>
          {view !== 'cumulative' && monthly}
          {view !== 'monthly' && cumulative}
          <details className="sub-panel">
            <summary>{t('Show as a table ({n} months)', { n: data.length })}</summary>
            <div className="table-wrap month-table">
              <table className="grid compact">
                <thead>
                  <tr>
                    <th>{t('Month')}</th>
                    {hasProjected && <th className="num">{onPaid}</th>}
                    {hasProjected && <th className="num">{onFuture}</th>}
                    <th className="num">{t('Interest in month')}</th>
                    <th className="num">{t('Cumulative')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((m) => (
                    <tr key={m.month}>
                      <td>{m.label}</td>
                      {hasProjected && <td className="num">{formatINR(m.paid)}</td>}
                      {hasProjected && <td className="num">{formatINR(m.projected)}</td>}
                      <td className="num">{formatINR(m.interest)}</td>
                      <td className="num">{formatINR(m.cumulative)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
