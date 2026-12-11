import { useEffect, useMemo, useRef, useState } from 'react';
import { BreakdownTable } from './components/BreakdownTable';
import { InputsPanel } from './components/InputsPanel';
import { MonthlyChart } from './components/MonthlyChart';
import { RateSettings } from './components/RateSettings';
import { ResultPanel } from './components/ResultPanel';
import { I18nProvider, LANGS, formatDate, isLang, translate } from './i18n';
import { calculateBoth } from './lib/calc';
import { addDays, isValidISO, todayISO } from './lib/dates';
import { exportResultCsv } from './lib/export';
import { formatINRWhole } from './lib/format';
import { mergeMclr } from './lib/mclr';
import { diffMclr, fetchLatestMclr, type MclrSync } from './lib/mclrSync';
import { loadPrefs, savePrefs, systemPrefersDark, type Prefs } from './lib/prefs';
import { samplePayments, sampleSettings } from './lib/sample';
import { defaultState, loadState, saveState } from './lib/storage';
import type { AppState, Settings } from './lib/types';

const PAGE_TITLE = document.title;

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
  const [tab, setTab] = useState<Tab>(() => {
    const q = new URLSearchParams(window.location.search).get('tab');
    return q === 'months' || q === 'rate' ? q : 'payments';
  });
  const [message, setMessage] = useState('');
  const detailsRef = useRef<HTMLElement>(null);
  // The questions and answers are plain HTML in index.html (readable without JavaScript); move them in here.
  const faqRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const faq = document.getElementById('faq');
    if (faq && faqRef.current && faq.parentElement !== faqRef.current) faqRef.current.appendChild(faq);
  }, []);

  // Language and theme (display preferences, stored apart from the data).
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const dark = prefs.theme ? prefs.theme === 'dark' : systemDark;
  const lang = prefs.lang;
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const langRef = useRef(lang);
  langRef.current = lang;

  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => {
    document.documentElement.lang = lang;
    // English keeps the fuller title from index.html (what search engines show).
    document.title = lang === 'en' ? PAGE_TITLE : translate(lang, 'RERA delay interest calculator');
  }, [lang]);
  // Follow the device's light/dark setting until a theme is picked here.
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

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
          // Only new or changed SBI rates go in; rates edited by hand are kept as they are.
          setState((s) => ({ ...s, mclr: mergeMclr(s.mclr, diffMclr(s.mclr, rows)) }));
          const newest = [...changed].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
          setMessage(
            translate(langRef.current, 'SBI MCLR updated: {rate}% from {date}.', {
              rate: newest.y3.toFixed(2),
              date: formatDate(langRef.current, newest.effectiveDate),
            }),
          );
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
    const timer = setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const both = useMemo(() => calculateBoth(state.payments, state.settings, state.mclr, today), [state, today]);
  const result = both.full;
  const ready =
    isValidISO(state.settings.plannedPossession) && state.payments.some((p) => isValidISO(p.date) && p.amount > 0);

  // Phones: a slim bar pinned to the bottom with the headline figure, hidden while the
  // result card is on screen or while a field is being typed in.
  const nowR = both.today;
  const posR = both.possession;
  const resultOk = ready && nowR.errors.length === 0 && !!nowR.rate && !!nowR.end;
  const barLabel =
    posR && posR.end
      ? t('Total by possession')
      : isValidISO(state.settings.actualPossession) && state.settings.actualPossession <= today
        ? t('Interest the builder owes you')
        : t('Interest owed to you so far');
  const barValue = posR && posR.end ? Math.round(posR.totals.interest) : nowR.totals.interest;
  const [resultInView, setResultInView] = useState(true);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const el = document.querySelector('.result');
    if (!el || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(([e]) => setResultInView(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [resultOk]);
  useEffect(() => {
    const isField = (n: EventTarget | null) =>
      n instanceof HTMLElement &&
      (n.tagName === 'TEXTAREA' ||
        !!n.closest('.date-input') || // a date field or its calendar
        (n.tagName === 'INPUT' && !['checkbox', 'radio', 'file'].includes((n as HTMLInputElement).type)));
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = () => setTyping(false);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
    };
  }, []);
  const showBar = resultOk && !resultInView && !typing;

  const setSettings = (patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const loadSample = () => {
    if (state.payments.length && !confirm(t('Replace your payments and dates with an example?'))) return;
    setState((s) => ({ ...s, settings: sampleSettings(s.settings), payments: samplePayments() }));
  };

  const clearAll = () => {
    if (!confirm(t('Clear your dates and payments? Rate settings go back to the defaults too.'))) return;
    setState(defaultState());
  };

  const showRate = () => {
    setTab('rate');
    requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <I18nProvider lang={lang}>
      <div className="app">
        <header className="topbar">
          <div className="topbar-inner">
            <div>
              <h1>{t('RERA delay interest calculator')}</h1>
              <p>{t('Find out how much interest the builder owes you for late possession of your flat.')}</p>
            </div>
            <div className="prefs no-print">
              <select
                aria-label={t('Language')}
                value={lang}
                onChange={(e) => {
                  const v = e.target.value;
                  if (isLang(v)) setPrefs((p) => ({ ...p, lang: v }));
                }}
              >
                {LANGS.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn theme-btn"
                aria-pressed={dark}
                onClick={() => setPrefs((p) => ({ ...p, theme: dark ? 'light' : 'dark' }))}
              >
                <span aria-hidden="true">{dark ? '☀' : '☾'}</span> {dark ? t('Light mode') : t('Dark mode')}
              </button>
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
          <section className="details card" ref={detailsRef} aria-label={t('Details')}>
            <div className="tabs no-print" role="tablist">
              {TABS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={tab === key ? 'on' : ''}
                  onClick={() => setTab(key)}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <div className="tab-body" role="tabpanel">
              {tab === 'payments' && <BreakdownTable both={both} />}
              {tab === 'months' && (
                <MonthlyChart
                  data={result.monthly}
                  startDate={addDays(state.settings.plannedPossession, 1)}
                  endDate={result.end?.lastDay ?? today}
                  today={both.possession ? today : undefined}
                  todayInterest={both.today.totals.interest}
                  dark={dark}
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

        <div ref={faqRef} />

        <footer className="footer">
          {t(
            'This is a calculation aid, not legal advice. State RERA rules and orders can differ on the rate, the MCLR date, what counts as consideration, and grace periods. Your data stays in this browser.',
          )}
        </footer>

        {showBar && (
          <button
            type="button"
            className="mobile-total no-print"
            onClick={() => document.querySelector('.result')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <span className="mt-label">{barLabel}</span>
            <span className="mt-value">{formatINRWhole(barValue)}</span>
          </button>
        )}

        {message && (
          <div className="toast" role="status">
            {message}
          </div>
        )}
      </div>
    </I18nProvider>
  );
}
