# RERA delay interest calculator: requirements

## Purpose
Calculate the interest a promoter owes an allottee for delayed possession under RERA (Section 18), for one flat.
Most state RERA rules set the rate at SBI's highest MCLR + 2% (for example, Maharashtra RERA Rules 2017, Rule 18).
The margin and the MCLR can be changed for states or orders that differ.
The page is built for first-time users: inputs on the left, the answer on the right, and the details in tabs below.

## Page layout
1. **Your details (inputs):** possession date in agreement, actual possession date (optional), and the payments list
   (date, amount, optional note). Payments can be added one by one or imported from CSV.
2. **Result:** no switch. Both figures are shown together:
   - **Interest owed so far** (up to today) as the large figure, with a one-line explanation;
   - **By possession** (an estimate), shown when the actual possession date is in the future.
   Once possession has been given, there is a single final figure. Also shows rate, delay and per-day growth,
   with Download (CSV) and Print.
   Before any data is entered, it shows a 2-step guide and a "See an example" button.
3. **Details (tabs, shown once there is a result):**
   - *Interest per payment*: a read-only table showing each payment's interest period, days and interest, with totals.
   - *Month by month*: charts (Each month / Running total / Both) and an optional table.
   - *Interest rate*: the rate as a sum (rate = 3Y MCLR + margin), the overrides, an optional name for
     printouts, and the SBI MCLR history (editable, with paste-to-import).

## Rate
- Rate = SBI **3Y MCLR** (the highest tenor) + **margin** (default 2%, editable).
- MCLR comes from a table of SBI history, copied from
  https://sbi.bank.in/web/interest-rates/interest-rates/mclr-historical-data on 10-12-2026.
  Rows can be added or edited by hand, or pasted from the SBI page.
- **Rate date:** defaults to today and can be set to a past date. Future dates are rejected, because future MCLR
  is not known. The table row used is the latest one on or before the rate date.
- The 3Y MCLR can be overridden with a manual %.
- One flat rate is applied to the whole period. Interest is simple, on actual days / 365 (fixed).

## Dates and end date
- **Possession date in agreement** (required): interest starts the **day after** this date.
- **Actual possession date** (optional while possession is pending).
- **So far:** interest runs up to and including today, or the actual possession date if that has passed.
- **By possession:** interest runs up to and including a future actual possession date (an estimate).

## Payments
- **Consideration payments only** (no stamp duty, registration or GST).
- A payment dated after today is a **future (projected)** payment. This is decided by the date alone; there is no
  separate status to set. Future payments are highlighted and totalled separately.
  They earn nothing so far; in the by-possession estimate a checkbox, on by default, controls whether they count.
- No COVID moratorium and no grace period.

## Per-payment calculation
- From = the day after the later of the payment date and the possession date in the agreement.
- To = the end date (included). Days = max(0, To − From + 1).
- Interest = amount × rate% × days / 365.

## Import and export
- **Import** accepts:
  - a simple CSV with `date,amount[,description]` columns (any order; dates as DD-MM-YYYY or YYYY-MM-DD);
  - any file downloaded from this app, including the first version. The importer finds the payments table,
    skips total rows, the month-by-month section and non-consideration rows, and fills in the possession dates
    from the file if they are still empty.
- **Download** (CSV, opens in Excel): case details, per-payment interest, totals and month-by-month figures.
- **Print / PDF:** the inputs, the result and the per-payment table.

## Other
- One flat. Data is saved in the browser (localStorage). Indian number format (₹12,34,567) and DD-MM-YYYY dates.
- Font: Inter (bundled, works offline).

## Tech
- Vite + React 18 + TypeScript + Recharts. Vitest unit tests. `run.ps1` installs, tests and runs the app.
