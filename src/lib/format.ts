const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const num = new Intl.NumberFormat('en-IN');

/** ₹12,34,567.89 */
export function formatINR(n: number): string {
  return inr.format(n);
}

/** ₹12,34,568 */
export function formatINRWhole(n: number): string {
  return inrWhole.format(n);
}

/** 12,34,567 */
export function formatNumber(n: number): string {
  return num.format(n);
}

/** Short axis labels: ₹1.25 Cr, ₹3.4 L, ₹12.5 K */
export function formatINRShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (a >= 1e5) return `₹${trim(n / 1e5)} L`;
  if (a >= 1e3) return `₹${trim(n / 1e3)} K`;
  return `₹${trim(n)}`;
}

function trim(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function formatPct(n: number): string {
  return `${n.toFixed(2)}%`;
}
