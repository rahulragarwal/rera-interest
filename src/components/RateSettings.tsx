import { useI18n } from '../i18n';
import type { RateInfo } from '../lib/calc';
import { formatPct } from '../lib/format';
import type { MclrSync } from '../lib/mclrSync';
import { DEFAULT_MARGIN } from '../lib/storage';
import type { MclrRow, Settings } from '../lib/types';
import { DateInput } from './DateInput';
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
  const { t, date } = useI18n();
  const futureRateDate = !!s.rateDate && s.rateDate > today;
  const marginChanged = s.marginPct !== DEFAULT_MARGIN;
  return (
    <div className="rate-settings">
      <p className="help block">
        {t(
          "Under RERA (Section 18), most state rules, such as MahaRERA Rule 18, set the rate at SBI's highest MCLR (the 3-year rate) plus 2%, as simple interest on actual days / 365. The defaults below follow that rule. Change them only if your order says otherwise.",
        )}
      </p>

      {/* MCLR + margin = rate */}
      <div className="rate-eq">
        <div className={`rate-part ${s.mclrOverridePct != null ? 'changed' : ''}`}>
          <span className="v">{rate ? formatPct(rate.mclrPct) : '–'}</span>
          <span className="k">
            {!rate
              ? t('SBI 3Y MCLR')
              : rate.source === 'table'
                ? t('SBI 3Y MCLR, from {date}', { date: date(rate.effectiveDate!) })
                : t('SBI 3Y MCLR, entered by you')}
          </span>
        </div>
        <span className="op">+</span>
        <div className={`rate-part ${marginChanged ? 'changed' : ''}`}>
          <span className="v">{Number.isFinite(s.marginPct) ? formatPct(s.marginPct) : '–'}</span>
          <span className="k">{t('margin')}</span>
        </div>
        <span className="op">=</span>
        <div className="rate-part main">
          <span className="v">{rate ? formatPct(rate.ratePct) : '–'}</span>
          <span className="k">{t('rate a year')}</span>
        </div>
      </div>

      <div className="fields three">
        <div className={`field ${s.rateDate ? 'changed' : ''}`}>
          <span className="label">{t('Use MCLR as on')}</span>
          <span className="with-action">
            <DateInput
              value={s.rateDate}
              max={today}
              invalid={futureRateDate}
              ariaLabel={t('Use MCLR as on')}
              onChange={(v) => onChange({ rateDate: v })}
            />
            {s.rateDate && (
              <button type="button" className="link" onClick={() => onChange({ rateDate: '' })}>
                {t('Today')}
              </button>
            )}
          </span>
          <span className={`help ${futureRateDate ? 'err' : ''}`}>
            {futureRateDate
              ? t('Future MCLR is not known. Pick today or a past date.')
              : t('Blank means today. You can pick a past date, such as the date of an order.')}
          </span>
        </div>
        <label className={`field ${marginChanged ? 'changed' : ''}`}>
          <span className="label">{t('Margin (%)')}</span>
          <span className="with-action">
            <input
              type="number"
              step="0.01"
              value={Number.isFinite(s.marginPct) ? s.marginPct : ''}
              onChange={(e) => onChange({ marginPct: e.target.value === '' ? NaN : Number(e.target.value) })}
            />
            {marginChanged && (
              <button type="button" className="link" onClick={() => onChange({ marginPct: DEFAULT_MARGIN })}>
                {t('Reset')}
              </button>
            )}
          </span>
          <span className="help">{t('Rule 18: {n}%.', { n: DEFAULT_MARGIN })}</span>
        </label>
        <label className={`field ${s.mclrOverridePct != null ? 'changed' : ''}`}>
          <span className="label">{t('Enter MCLR yourself (%)')}</span>
          <span className="with-action">
            <input
              type="number"
              step="0.01"
              placeholder={t('From SBI history')}
              value={s.mclrOverridePct ?? ''}
              onChange={(e) => onChange({ mclrOverridePct: e.target.value === '' ? null : Number(e.target.value) })}
            />
            {s.mclrOverridePct != null && (
              <button type="button" className="link" onClick={() => onChange({ mclrOverridePct: null })}>
                {t('Clear')}
              </button>
            )}
          </span>
          <span className="help">{t("Leave blank to use SBI's published rate.")}</span>
        </label>
        <label className="field span-3">
          <span className="label">
            {t('Name on printout and download')} <span className="opt">{t('optional')}</span>
          </span>
          <input value={s.flatName} placeholder={t('e.g. Flat A-1203, Project name')} onChange={(e) => onChange({ flatName: e.target.value })} />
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
