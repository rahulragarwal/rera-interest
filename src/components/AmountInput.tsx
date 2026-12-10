import { useState } from 'react';
import { formatNumber } from '../lib/format';

interface Props {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  ariaLabel?: string;
}

/** Rupee amount input: shows Indian grouping (12,34,567) when not being edited. */
export function AmountInput({ value, onChange, className, ariaLabel }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const shown = editing ?? (Number.isFinite(value) && value !== 0 ? formatNumber(value) : '');
  return (
    <span className={`amount-input ${className ?? ''}`}>
      <span className="rupee">₹</span>
      <input
        inputMode="decimal"
        aria-label={ariaLabel}
        placeholder="0"
        value={shown}
        onFocus={() => setEditing(Number.isFinite(value) && value !== 0 ? String(value) : '')}
        onBlur={() => setEditing(null)}
        onChange={(e) => {
          const raw = e.target.value;
          setEditing(raw);
          const cleaned = raw.replace(/[₹,\s]/g, '');
          onChange(cleaned === '' ? 0 : Number(cleaned));
        }}
      />
    </span>
  );
}
