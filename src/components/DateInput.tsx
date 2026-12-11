import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseDate, useI18n, type Lang } from '../i18n';
import { isValidISO, todayISO } from '../lib/dates';

interface Props {
  /** ISO date YYYY-MM-DD, or '' */
  value: string;
  onChange: (iso: string) => void;
  ariaLabel?: string;
  max?: string;
  invalid?: boolean;
}

/**
 * Date field shown as DD-MMM-YYYY. Type a date (15-10-2026, 15-Oct-2026, 2026-10-15) or pick one
 * from the calendar button. The calendar is the app's own (with month and year lists), so it works
 * the same everywhere: the phone's built-in pickers cannot jump between years on every device.
 */
export function DateInput({ value, onChange, ariaLabel, max, invalid }: Props) {
  const { t, lang, date } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const commit = () => {
    if (text === null) return;
    const typed = text.trim();
    if (typed === '') {
      onChange('');
    } else {
      const iso = parseDate(lang, typed);
      if (!iso) return setBad(true); // keep what was typed, marked as invalid
      onChange(iso);
    }
    setText(null);
    setBad(false);
  };

  // Close the calendar on a tap or click anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };

  return (
    <span ref={rootRef} className={`date-input ${invalid || bad ? 'invalid' : ''}`}>
      <input
        className="date-text"
        type="text"
        autoComplete="off"
        placeholder={t('dd-mmm-yyyy')}
        aria-label={ariaLabel}
        aria-invalid={invalid || bad || undefined}
        title={bad ? t('Type a date such as 15-10-2026 or 15-Oct-2026') : undefined}
        value={text ?? date(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setText(null);
            setBad(false);
          }
        }}
      />
      <button
        ref={btnRef}
        type="button"
        className="date-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label={t('Pick a date')}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={t('Pick a date')}
      >
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M1.5 6h13M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      {open && (
        <Calendar
          value={value}
          max={max}
          lang={lang}
          onPick={(iso) => {
            setText(null);
            setBad(false);
            onChange(iso);
            close(true);
          }}
          onClose={() => close(true)}
        />
      )}
    </span>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const toISO = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

function Calendar({
  value,
  max,
  lang,
  onPick,
  onClose,
}: {
  value: string;
  max?: string;
  lang: Lang;
  onPick: (iso: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const today = todayISO();
  const start = isValidISO(value) ? value : today;
  const [y, setY] = useState(+start.slice(0, 4));
  const [m, setM] = useState(+start.slice(5, 7) - 1); // 0-11
  const boxRef = useRef<HTMLDivElement>(null);

  const locale = `${lang}-IN-u-nu-latn`;
  const monthNames = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, i, 1))),
  );
  // Sunday first, as on Indian calendars
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + i))),
  );
  const fullDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  const thisYear = +today.slice(0, 4);
  const lo = Math.min(1990, y);
  const hi = Math.max(thisYear + 15, y);
  const years = Array.from({ length: hi - lo + 1 }, (_, i) => hi - i); // newest first

  const firstDow = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const daysIn = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(firstDow).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];

  const step = (delta: number) => {
    const n = y * 12 + m + delta;
    setY(Math.floor(n / 12));
    setM(((n % 12) + 12) % 12);
  };

  // Open with the chosen day (or today) focused, and keep the calendar on screen.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // Shift left if it would run past the right edge of the screen (narrow phones).
    const over = box.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (over > 0) box.style.left = `${-over}px`;
    box.scrollIntoView({ block: 'nearest' });
    (box.querySelector<HTMLButtonElement>('.cal-day.sel') ?? box.querySelector<HTMLButtonElement>('.cal-day.today'))?.focus({
      preventScroll: true,
    });
  }, []);

  return (
    <div
      ref={boxRef}
      className="cal"
      role="dialog"
      aria-label={t('Pick a date')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="cal-head">
        <button type="button" className="cal-nav" onClick={() => step(-1)} aria-label={t('Previous month')} title={t('Previous month')}>
          ‹
        </button>
        <select aria-label={t('Month')} value={m} onChange={(e) => setM(+e.target.value)}>
          {monthNames.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
        <select aria-label={t('Year')} value={y} onChange={(e) => setY(+e.target.value)}>
          {years.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
        <button type="button" className="cal-nav" onClick={() => step(1)} aria-label={t('Next month')} title={t('Next month')}>
          ›
        </button>
      </div>
      <div className="cal-grid">
        {weekdays.map((w, i) => (
          <span key={i} className="cal-wd" aria-hidden="true">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} />;
          const iso = toISO(y, m, d);
          const disabled = !!max && iso > max;
          return (
            <button
              key={iso}
              type="button"
              className={`cal-day ${iso === value ? 'sel' : ''} ${iso === today ? 'today' : ''}`}
              disabled={disabled}
              aria-pressed={iso === value}
              aria-label={fullDate.format(new Date(Date.UTC(y, m, d)))}
              onClick={() => onPick(iso)}
            >
              {d}
            </button>
          );
        })}
      </div>
      <div className="cal-foot">
        <button type="button" className="link" disabled={!!max && today > max} onClick={() => onPick(today)}>
          {t('Today')}
        </button>
        <button type="button" className="link quiet" onClick={() => onPick('')}>
          {t('Clear')}
        </button>
      </div>
    </div>
  );
}
