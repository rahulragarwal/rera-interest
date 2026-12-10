import { describe, expect, it } from 'vitest';
import { parseSbiMclrHtml } from '../../scripts/sbi-mclr.mjs';
import { diffMclr } from './mclrSync';

describe('SBI MCLR auto-update', () => {
  it('reads the 3Y column from SBI page HTML, newest first', () => {
    const html = `<table>
      <tr><th>Effective Date</th><th colspan="7">Interest Rate (%)</th></tr>
      <tr><td>ON</td><td>1M</td><td>3M</td><td>6M</td><td>1Y</td><td>2Y</td><td>3Y</td></tr>
      <tr><td>15.09.2026</td><td>7.85</td><td>7.85</td><td>8.25</td><td>8.60</td><td>8.70</td><td>8.75</td><td>8.80</td></tr>
      <tr><td><p>15.10.2026</p></td><td>7.85</td><td>7.85</td><td>8.40</td><td>8.75</td><td>8.85</td><td>8.90</td><td>8.95</td></tr>
    </table>`;
    expect(parseSbiMclrHtml(html)).toEqual([
      { effectiveDate: '2026-10-15', y3: 8.95 },
      { effectiveDate: '2026-09-15', y3: 8.8 },
    ]);
  });
  it('fails clearly if the page has no MCLR table', () => {
    expect(() => parseSbiMclrHtml('<html>Access denied</html>')).toThrow(/No MCLR rows/);
  });
  it('finds new and changed rates', () => {
    const saved = [
      { effectiveDate: '2026-10-15', y3: 8.95 },
      { effectiveDate: '2026-09-15', y3: 8.8 },
    ];
    const fromSbi = [
      { effectiveDate: '2026-11-15', y3: 9.0 },
      { effectiveDate: '2026-10-15', y3: 8.95 },
      { effectiveDate: '2026-09-15', y3: 8.85 },
    ];
    expect(diffMclr(saved, fromSbi)).toEqual([
      { effectiveDate: '2026-11-15', y3: 9.0 },
      { effectiveDate: '2026-09-15', y3: 8.85 },
    ]);
  });
  it('never overwrites a rate changed by hand', () => {
    const saved = [{ effectiveDate: '2026-10-15', y3: 8.8, manual: true }];
    const fromSbi = [
      { effectiveDate: '2026-11-15', y3: 9.0 },
      { effectiveDate: '2026-10-15', y3: 8.95 },
    ];
    expect(diffMclr(saved, fromSbi)).toEqual([{ effectiveDate: '2026-11-15', y3: 9.0 }]);
  });
});
