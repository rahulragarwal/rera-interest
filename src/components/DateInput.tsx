import { useRef, useState } from 'react';
import { parseDate, useI18n } from '../i18n';

interface Props {
  /** ISO date YYYY-MM-DD, or '' */
  value: string;
  onChange: (iso: string) => void;
  ariaLabel?: string;
  max?: string;
  invalid?: boolean;
}

/**
 * Date field shown as DD-MMM-YYYY (a native date input always uses the browser's own format).
 * Type a date (15-10-2026, 15-Oct-2026, 2026-10-15) or pick one from the calendar button.
 */
export function DateInput({ value, onChange, ariaLabel, max, invalid }: Props) {
  const { t, lang, date } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const pickerRef = useRef<HTMLInputElement>(null);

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

  const openPicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <span className={`date-input ${invalid || bad ? 'invalid' : ''}`}>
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
      <button type="button" className="date-btn" onClick={openPicker} aria-label={t('Pick a date')} title={t('Pick a date')} tabIndex={-1}>
        <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M1.5 6h13M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      </button>
      <input
        ref={pickerRef}
        className="date-native"
        type="date"
        tabIndex={-1}
        aria-label={t('Pick a date')}
        value={value}
        max={max}
        onChange={(e) => {
          setText(null);
          setBad(false);
          onChange(e.target.value);
        }}
      />
    </span>
  );
}
