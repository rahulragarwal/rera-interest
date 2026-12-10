import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthPoint } from '../lib/calc';
import { formatINR, formatINRShort } from '../lib/format';
import type { ChartView } from '../lib/types';

// Categorical slots 1 and 2 of the validated reference palette (adjacent pair passes CVD checks).
const PAID = '#257de0';
const PROJECTED = '#f47230';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';
const TICK = { fontSize: 12, fill: '#666666' };

const VIEWS: [ChartView, string][] = [
  ['monthly', 'Each month'],
  ['cumulative', 'Running total'],
  ['both', 'Both'],
];

interface Props {
  data: MonthPoint[];
  view: ChartView;
  onViewChange: (v: ChartView) => void;
  /** Month label to mark as today (when the chart runs on to a future possession date). */
  todayLabel?: string;
}

export function MonthlyChart({ data, view, onViewChange, todayLabel }: Props) {
  const hasProjected = data.some((d) => d.projected > 0);
  const tooltip = (
    <Tooltip
      formatter={(v, name) => [formatINR(Number(v)), name]}
      cursor={{ fill: 'rgba(37,125,224,0.08)', stroke: AXIS }}
      contentStyle={{ borderRadius: 8, border: '1px solid rgba(11,11,11,0.10)', fontSize: 13 }}
    />
  );
  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: 8 },
  };
  const xAxis = <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={{ stroke: AXIS }} minTickGap={28} />;
  const yAxis = <YAxis tickFormatter={formatINRShort} tick={TICK} tickLine={false} axisLine={false} width={64} />;
  const grid = <CartesianGrid stroke={GRID} vertical={false} />;
  const todayMark =
    todayLabel && data.some((d) => d.label === todayLabel) ? (
      <ReferenceLine x={todayLabel} stroke="#17201d" strokeDasharray="4 3" label={{ value: 'Today', position: 'insideTopRight', fill: '#46504c', fontSize: 12 }} />
    ) : null;
  // Legend text stays in the text colour; the swatch carries the series colour.
  const legend = hasProjected ? (
    <Legend
      iconType="square"
      wrapperStyle={{ fontSize: 13 }}
      formatter={(value) => <span style={{ color: '#666666' }}>{value}</span>}
    />
  ) : null;

  const monthly = (
    <figure className="chart-fig">
      <figcaption>Interest accrued each month</figcaption>
      <ResponsiveContainer width="100%" height={view === 'both' ? 240 : 320}>
        <BarChart {...common} barCategoryGap="12%">
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          {legend}
          {todayMark}
          <Bar
            isAnimationActive={false}
            dataKey="paid"
            stackId="m"
            name="On paid"
            fill={PAID}
            stroke="#fff"
            strokeWidth={hasProjected ? 1 : 0}
            radius={hasProjected ? 0 : [4, 4, 0, 0]}
          />
          {hasProjected && (
            <Bar isAnimationActive={false} dataKey="projected" stackId="m" name="On future" fill={PROJECTED} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );

  const cumulative = (
    <figure className="chart-fig">
      <figcaption>Cumulative interest</figcaption>
      <ResponsiveContainer width="100%" height={view === 'both' ? 240 : 320}>
        <AreaChart {...common}>
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          {legend}
          {todayMark}
          <Area
            type="monotone"
            isAnimationActive={false}
            dataKey="cumulativePaid"
            stackId="c"
            name="On paid"
            stroke={PAID}
            strokeWidth={2}
            fill={PAID}
            fillOpacity={0.18}
          />
          {hasProjected && (
            <Area
              type="monotone"
              isAnimationActive={false}
              dataKey="cumulativeProjected"
              stackId="c"
              name="On future"
              stroke={PROJECTED}
              strokeWidth={2}
              fill={PROJECTED}
              fillOpacity={0.22}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );

  return (
    <div>
      <div className="tab-toolbar">
        <p className="help">Hover over the chart to see exact figures.</p>
        <div className="seg" role="radiogroup" aria-label="Chart view">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'on' : ''} onClick={() => onViewChange(v)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <div className="empty small">
          <p className="muted">The chart appears once there is a delay period and at least one payment.</p>
        </div>
      ) : (
        <>
          {view !== 'cumulative' && monthly}
          {view !== 'monthly' && cumulative}
          <details className="sub-panel">
            <summary>Show as a table ({data.length} months)</summary>
            <div className="table-wrap month-table">
              <table className="grid compact">
                <thead>
                  <tr>
                    <th>Month</th>
                    {hasProjected && <th className="num">On paid</th>}
                    {hasProjected && <th className="num">On future</th>}
                    <th className="num">Interest in month</th>
                    <th className="num">Cumulative</th>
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
