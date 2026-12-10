import type { RateInfo } from '../lib/calc';
import { formatDMY } from '../lib/dates';
import { formatPct } from '../lib/format';
import { DEFAULT_MARGIN } from '../lib/storage';
import type { MclrSync } from '../lib/mclrSync';
import type { MclrRow, Settings } from '../lib/types';
import { MclrPanel } from './MclrPanel';

interface Props {
  settings: Settings;
  rate?: RateInfo;
  today: string;
  mclr: MclrRow[];
  onChange: (patch: Partial<Settings>) => void;
  onMclrChange: (rows: MclrRow[]) => void;
  onMessage: (msg: string) => void;
  mclrSync: MclrSync;
}

export function RateSettings({ settings: s, rate, today, mclr, onChange, onMclrChange, onMessage, mclrSync }: Props) {
  const futureRateDate = !!s.rateDate && s.rateDate > today;
  const marginChanged = s.marginPct !== DEFAULT_MARGIN;
  return (
    <div className="rate-settings">
      <p className="help block">
        Under RERA (Section 18), most state rules, such as MahaRERA Rule 18, set the rate at SBI's highest MCLR (the 3-year rate) plus 2%, as simple interest on actual days
        / 365. The defaults below follow that rule. Change them only if your order says otherwise.
      </p>

      <div className="rate-eq">
        <div className="rate-part main">
          <span className="v">{rate ? formatPct(rate.ratePct) : '–'}</span>
          <span className="k">rate a year</span>
        </div>
        <span className="op">=</span>
        <div className={`rate-part ${s.mclrOverridePct != null ? 'changed' : ''}`}>
          <span className="v">{rate ? formatPct(rate.mclrPct) : '–'}</span>
          <span className="k">
            SBI 3Y MCLR{rate && (rate.source === 'table' ? `, from ${formatDMY(rate.effectiveDate!)}` : ', entered by you')}
          </span>
        </div>
        <span className="op">+</span>
        <div className={`rate-part ${marginChanged ? 'changed' : ''}`}>
          <span className="v">{Number.isFinite(s.marginPct) ? formatPct(s.marginPct) : '–'}</span>
          <span className="k">margin</span>
        </div>
      </div>

      <div className="fields three">
        <label className={`field ${s.rateDate ? 'changed' : ''}`}>
          <span className="label">Use MCLR as on</span>
          <span className="with-action">
            <input
              type="date"
              className={futureRateDate ? 'invalid' : ''}
              value={s.rateDate}
              max={today}
              onChange={(e) => onChange({ rateDate: e.target.value })}
            />
            {s.rateDate && (
              <button type="button" className="link" onClick={() => onChange({ rateDate: '' })}>Today</button>
            )}
          </span>
          <span className={`help ${futureRateDate ? 'err' : ''}`}>
            {futureRateDate ? 'Future MCLR is not known. Pick today or a past date.' : 'Blank means today. You can pick a past date, such as the date of an order.'}
          </span>
        </label>
        <label className={`field ${marginChanged ? 'changed' : ''}`}>
          <span className="label">Margin (%)</span>
          <span className="with-action">
            <input
              type="number"
              step="0.01"
              value={Number.isFinite(s.marginPct) ? s.marginPct : ''}
              onChange={(e) => onChange({ marginPct: e.target.value === '' ? NaN : Number(e.target.value) })}
            />
            {marginChanged && (
              <button type="button" className="link" onClick={() => onChange({ marginPct: DEFAULT_MARGIN })}>Reset</button>
            )}
          </span>
          <span className="help">Rule 18: {DEFAULT_MARGIN}%.</span>
        </label>
        <label className={`field ${s.mclrOverridePct != null ? 'changed' : ''}`}>
          <span className="label">Enter MCLR yourself (%)</span>
          <span className="with-action">
            <input
              type="number"
              step="0.01"
              placeholder="From SBI history"
              value={s.mclrOverridePct ?? ''}
              onChange={(e) => onChange({ mclrOverridePct: e.target.value === '' ? null : Number(e.target.value) })}
            />
            {s.mclrOverridePct != null && (
              <button type="button" className="link" onClick={() => onChange({ mclrOverridePct: null })}>Clear</button>
            )}
          </span>
          <span className="help">Leave blank to use SBI's published rate.</span>
        </label>
        <label className="field span-3">
          <span className="label">Name on printout and download <span className="opt">optional</span></span>
          <input value={s.flatName} placeholder="e.g. Flat A-1203, Project name" onChange={(e) => onChange({ flatName: e.target.value })} />
        </label>
      </div>

      <MclrPanel
        rows={mclr}
        usedDate={rate?.source === 'table' ? rate.effectiveDate : undefined}
        onChange={onMclrChange}
        onMessage={onMessage}
        sync={mclrSync}
      />
    </div>
  );
}
