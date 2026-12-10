import { useEffect, useMemo, useRef, useState } from 'react';
import { BreakdownTable } from './components/BreakdownTable';
import { InputsPanel } from './components/InputsPanel';
import { MonthlyChart } from './components/MonthlyChart';
import { RateSettings } from './components/RateSettings';
import { ResultPanel } from './components/ResultPanel';
import { calculateBoth } from './lib/calc';
import { formatDMY, formatMonth, isValidISO, todayISO } from './lib/dates';
import { exportResultCsv } from './lib/export';
import { mergeMclr } from './lib/mclr';
import { diffMclr, fetchLatestMclr, type MclrSync } from './lib/mclrSync';
import { samplePayments, sampleSettings } from './lib/sample';
import { defaultState, loadState, saveState } from './lib/storage';
import type { AppState, Settings } from './lib/types';

type Tab = 'payments' | 'months' | 'rate';
const TABS: [Tab, string][] = [
  ['payments', 'Interest per payment'],
  ['months', 'Month by month'],
  ['rate', 'Interest rate'],
];

export default function App() {
  const today = todayISO();
  const [state, setState] = useState<AppState>(() => {
    const loaded = loadState();
    // Opening the page with #sample and no saved payments shows the sample data.
    if (window.location.hash === '#sample' && loaded.payments.length === 0) {
      return { ...loaded, settings: sampleSettings(loaded.settings), payments: samplePayments() };
    }
    return loaded;
  });
  const [tab, setTab] = useState<Tab>('payments');
  const [message, setMessage] = useState('');
  const detailsRef = useRef<HTMLElement>(null);

  const [mclrSync, setMclrSync] = useState<MclrSync>({ state: 'checking' });
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => saveState(state), [state]);

  // On every page load, pull SBI's latest MCLR table and merge in new or changed rates.
  useEffect(() => {
    let cancelled = false;
    fetchLatestMclr()
      .then(({ rows, fetchedAt, source }) => {
        if (cancelled) return;
        const changed = diffMclr(stateRef.current.mclr, rows);
        setMclrSync({ state: 'ok', fetchedAt, changed, source });
        if (changed.length > 0) {
          setState((s) => ({ ...s, mclr: mergeMclr(s.mclr, rows) }));
          const newest = [...changed].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
          setMessage(`SBI MCLR updated: ${newest.y3.toFixed(2)}% from ${formatDMY(newest.effectiveDate)}.`);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setMclrSync({ state: 'failed', error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(t);
  }, [message]);

  const both = useMemo(() => calculateBoth(state.payments, state.settings, state.mclr, today), [state, today]);
  const result = both.full;
  const ready =
    isValidISO(state.settings.plannedPossession) && state.payments.some((p) => isValidISO(p.date) && p.amount > 0);

  const setSettings = (patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const loadSample = () => {
    if (state.payments.length && !confirm('Replace your payments and dates with an example?')) return;
    setState((s) => ({ ...s, settings: sampleSettings(s.settings), payments: samplePayments() }));
  };

  const clearAll = () => {
    if (!confirm('Clear your dates and payments? Rate settings go back to the defaults too.')) return;
    setState(defaultState());
  };

  const showRate = () => {
    setTab('rate');
    requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div>
            <h1>RERA delay interest calculator</h1>
            <p>Find out how much interest the builder owes you for late possession of your flat.</p>
          </div>
        </div>
      </header>

      <main className="workspace">
        <InputsPanel
          settings={state.settings}
          payments={state.payments}
          today={today}
          onSettings={setSettings}
          onPayments={(payments) => setState((s) => ({ ...s, payments }))}
          onMessage={setMessage}
          onClear={clearAll}
        />
        <ResultPanel
          both={both}
          settings={state.settings}
          payments={state.payments}
          today={today}
          onSettings={setSettings}
          onShowRate={showRate}
          onExport={() => exportResultCsv(state.payments, both, state.settings, today)}
          onPrint={() => window.print()}
          onSample={loadSample}
        />
      </main>

      {ready && (
        <section className="details card" ref={detailsRef} aria-label="Details">
          <div className="tabs no-print" role="tablist">
            {TABS.map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? 'on' : ''}
                onClick={() => setTab(t)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="tab-body" role="tabpanel">
            {tab === 'payments' && <BreakdownTable both={both} />}
            {tab === 'months' && (
              <MonthlyChart
                data={result.monthly}
                todayLabel={both.possession ? formatMonth(today.slice(0, 7)) : undefined}
                view={state.settings.chartView}
                onViewChange={(chartView) => setSettings({ chartView })}
              />
            )}
            {tab === 'rate' && (
              <RateSettings
                settings={state.settings}
                rate={both.today.rate}
                today={today}
                mclr={state.mclr}
                onChange={setSettings}
                onMclrChange={(mclr) => setState((s) => ({ ...s, mclr }))}
                mclrSync={mclrSync}
                onMessage={setMessage}
              />
            )}
          </div>
          {/* Printouts always include the per-payment table. */}
          {tab !== 'payments' && (
            <div className="print-only-block">
              <BreakdownTable both={both} />
            </div>
          )}
        </section>
      )}

      <footer className="footer">
        This is a calculation aid, not legal advice. State RERA rules and orders can differ on the rate, the MCLR date, what counts as
        consideration, and grace periods. Your data stays in this browser.
      </footer>

      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  );
}
