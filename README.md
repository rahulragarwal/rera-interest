# RERA delay interest calculator

Work out the interest a builder owes you for late possession of your flat under RERA.

**Use it online:** https://rahulragarwal.github.io/rera-interest/

Enter the possession date in your agreement and the payments you made. The app shows:

- the **total interest by possession**, if possession is still to come, broken down into the
  interest so far, more interest on what you have paid, and interest on future payments
- the **interest owed so far**, if you have already got possession or have not entered an
  actual possession date
- the **interest on each payment**, with the days counted for it
- a **month-by-month** chart and table of the interest

Everything you enter stays in your browser (local storage) and is never sent anywhere.
The published site counts visits with [GoatCounter](https://www.goatcounter.com/), which uses no
cookies and receives only the page address, browser and screen size, and referring site.

- **Languages:** English (default), हिन्दी and मराठी, chosen at the top of the page.
  Add `?lang=hi` or `?lang=mr` to a link to open it in that language.
- **Dark mode:** follows your device until you pick light or dark at the top of the page
  (`?theme=dark` in a link).
- **Dates** are shown as DD-MMM-YYYY (15-Oct-2026). Type a date as 15-10-2026 or
  15-Oct-2026, or pick it from the calendar button.

## How the interest is worked out

| | |
|---|---|
| Rate | SBI's 3-year MCLR + 2% a year. Both parts can be changed. |
| MCLR date | Today by default. A past date can be picked, such as the date of an order. Future dates are not allowed. |
| Type | Simple interest, actual days / 365 |
| Earns interest | Consideration (price of the flat) only: no stamp duty, registration or GST |
| Starts | The day after the possession date in the agreement, or the day after the payment if it was made later |
| Ends | The day before the actual possession date: the day possession is given is not counted. For the interest so far, today. |
| Future payments | Payments dated after today. They can be counted or left out of the estimate. |

Interest on one payment = amount × rate × days ÷ 365.

Example: ₹12,00,000 paid before a possession date of 30-04-2025, possession on 31-12-2027, at
10.95% (8.95% MCLR + 2%): 974 days, from 01-05-2025 to 30-12-2027 (the possession day is not
counted), giving ₹3,50,640.

> This is a calculator, not legal advice. Check the rate and method your state's RERA rules,
> your agreement or the order in your case lay down.

## SBI MCLR rates

The rates come from [SBI's MCLR historical data](https://sbi.bank.in/web/interest-rates/interest-rates/mclr-historical-data).

- **Online (GitHub Pages):** a browser is not allowed to read SBI's site directly, so the site
  is rebuilt every day at 08:00 IST with the latest rates read from SBI
  (see [.github/workflows/pages.yml](.github/workflows/pages.yml)).
- **On your computer:** the local server reads SBI's page every time the app opens
  (the `/api/sbi-mclr` route in [vite.config.ts](vite.config.ts)).
- A copy is kept in [src/data/sbi-mclr.json](src/data/sbi-mclr.json). Rates can also be added
  or edited by hand in the app, under **Interest rate**.

## CSV import and export

- **Import:** a CSV with `date` and `amount` columns; a `description` (or `note`) column is
  optional. Dates as DD-MM-YYYY or YYYY-MM-DD; amounts with or without Indian commas.
- **Download:** an Excel-friendly CSV with the result, each payment's interest and the
  month-by-month table. A downloaded file can be imported back.

## Run it on your computer

Needs [Node.js](https://nodejs.org/) 18 or later.

```bash
npm install
npm run dev        # start the app at http://127.0.0.1:5173
npm test           # run the tests
npm run build      # production build into dist/
```

On Windows, [run.ps1](run.ps1) does the same steps:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1                    # install, test, start the app
powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode test         # tests and type check only
powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode dev          # start the app only
powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode build        # production build
powershell -ExecutionPolicy Bypass -File .\run.ps1 -Mode update-mclr  # refresh src/data/sbi-mclr.json from SBI
powershell -ExecutionPolicy Bypass -File .\run.ps1 -InstallNode       # install Node.js with winget if missing
```

Add `#sample` to the address (http://127.0.0.1:5173/#sample) to load example data.

## Deploying

Every push to `main` runs [.github/workflows/pages.yml](.github/workflows/pages.yml). It
refreshes the SBI rates, runs the tests, builds the app and publishes `dist/` to GitHub Pages.
It also runs once a day, and can be run by hand from the **Actions** tab.

## Project layout

```
src/
  App.tsx                 page layout, loading and saving
  components/             inputs, result panel, per-payment table, chart, rate settings
  lib/calc.ts             the interest calculation
  lib/csv.ts, export.ts   CSV import and download
  lib/mclr.ts, mclrSync.ts  MCLR table and SBI updates
  data/sbi-mclr.json      built-in copy of SBI's 3Y MCLR history
scripts/sbi-mclr.mjs      reads SBI's MCLR page (used by the server, the CLI and the workflow)
REQUIREMENTS.md           what the app does and why
```

Built with React, TypeScript, Vite and Recharts.
