// Fetches SBI's MCLR history page and reads the 3-year MCLR column.
//
// Used two ways:
//   1. By the app's local server (see vite.config.ts): the page calls /api/sbi-mclr on every load.
//      A browser cannot read SBI's site directly (SBI does not allow cross-site requests), so the
//      local server fetches it on the page's behalf.
//   2. From the command line, to refresh the copy built into the app:
//        node scripts/sbi-mclr.mjs            print the latest rows
//        node scripts/sbi-mclr.mjs --write    also update src/data/sbi-mclr.json

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SBI_MCLR_URL = 'https://sbi.bank.in/web/interest-rates/interest-rates/mclr-historical-data';

// SBI's server refuses requests that do not look like a browser.
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml',
  'Accept-Language': 'en-IN,en;q=0.9',
};

/** Download the SBI page and return [{ effectiveDate: 'YYYY-MM-DD', y3: number }], newest first. */
export async function fetchSbiMclr({ timeoutMs = 20000 } = {}) {
  const res = await fetch(SBI_MCLR_URL, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`SBI page returned HTTP ${res.status}`);
  return parseSbiMclrHtml(await res.text());
}

/**
 * Read the MCLR history table. Columns on SBI's page:
 * Effective date (DD.MM.YYYY), ON, 1M, 3M, 6M, 1Y, 2Y, 3Y. Only the 3Y column is used.
 */
export function parseSbiMclrHtml(html) {
  const rows = [];
  for (const tr of html.matchAll(/<tr[\s\S]*?<\/tr>/gi)) {
    const cells = [...tr[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(),
    );
    if (cells.length < 8) continue;
    const d = /^(\d{2})[.\-/](\d{2})[.\-/](\d{4})$/.exec(cells[0]);
    const y3 = Number(cells[7]);
    if (!d || !Number.isFinite(y3)) continue;
    rows.push({ effectiveDate: `${d[3]}-${d[2]}-${d[1]}`, y3 });
  }
  if (rows.length === 0) throw new Error('No MCLR rows found on the SBI page; its layout may have changed.');
  rows.sort((a, b) => (a.effectiveDate < b.effectiveDate ? 1 : a.effectiveDate > b.effectiveDate ? -1 : 0));
  return rows;
}

// ---------- Command line ----------
const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  try {
    const rows = await fetchSbiMclr();
    console.log(`Fetched ${rows.length} rows from SBI. Latest 3Y MCLR: ${rows[0].y3}% from ${rows[0].effectiveDate}.`);
    if (process.argv.includes('--write')) {
      const file = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/sbi-mclr.json');
      const old = JSON.parse(readFileSync(file, 'utf8'));
      const today = new Date().toISOString().slice(0, 10);
      const data = { source: SBI_MCLR_URL, fetchedOn: today, fetchedAt: new Date().toISOString(), tenor: '3Y', rows };
      writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
      console.log(`Updated ${file} (${old.rows?.length ?? 0} -> ${rows.length} rows).`);
    }
  } catch (e) {
    console.error(`Could not update MCLR: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
