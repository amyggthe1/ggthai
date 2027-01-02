import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { useBourse } from '../context/BourseContext';

interface ClockDef {
  city: string;
  tz: string;
  exch: string;
  open: number;
  close: number;
}

const CLOCKS: ClockDef[] = [
  { city: 'New York', tz: 'America/New_York', exch: 'NYSE', open: 9 * 60 + 30, close: 16 * 60 },
  { city: 'Paris', tz: 'Europe/Paris', exch: 'Euronext Paris', open: 9 * 60, close: 17 * 60 + 30 },
];

interface ClockReading {
  city: string;
  exch: string;
  time: string;
  weekday: string;
  open: boolean;
}

function readClocks(now: Date): ClockReading[] {
  return CLOCKS.map((c) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: c.tz,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value])
    );
    const mins = Number(parts.hour) * 60 + Number(parts.minute);
    const isWeekend = parts.weekday === 'Sat' || parts.weekday === 'Sun';
    const open = !isWeekend && mins >= c.open && mins < c.close;
    return {
      city: c.city,
      exch: c.exch,
      time: `${parts.hour}:${parts.minute}`,
      weekday: parts.weekday,
      open,
    };
  });
}

const NAV_TABS = [
  { label: 'Portfolios', to: '/' },
  { label: 'Gave metrics', to: '/gave-metrics' },
  { label: 'Régime Gave', to: '/gave-regime' },
  { label: 'MTT metrics', to: '/mtt' },
];

function headingForPath(pathname: string): string {
  if (pathname.startsWith('/gave-metrics')) return 'Gave metrics';
  if (pathname.startsWith('/gave-regime')) return 'Régime Gave';
  if (pathname.startsWith('/mtt')) return 'MTT metrics';
  if (pathname.startsWith('/channel')) return 'Regression channel';
  return 'Portfolios';
}

function isTabActive(pathname: string, to: string): boolean {
  if (to === '/') {
    return (
      pathname === '/' ||
      pathname.startsWith('/portfolio/') ||
      pathname.startsWith('/stock/')
    );
  }
  return pathname === to || pathname.startsWith(to + '/');
}

export default function BourseShell({ children }: { children: ReactNode }) {
  const { colorMode, toggleColorMode, lock, setPageTitle } = useBourse();
  const location = useLocation();
  const [clocks, setClocks] = useState<ClockReading[]>(() => readClocks(new Date()));

  useEffect(() => {
    const update = () => setClocks(readClocks(new Date()));
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, []);

  const sectionHeading = headingForPath(location.pathname);

  useEffect(() => {
    setPageTitle(sectionHeading);
  }, [sectionHeading, setPageTitle]);

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{ background: 'var(--b-bg)', color: 'var(--b-text)' }}
    >
      {/* Sticky B3 Nordic Ledger Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          background: 'var(--b-header-bg)',
          borderColor: 'var(--b-border)',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Nav Tabs */}
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              to="/"
              title="Home"
              aria-label="Portfolios Home"
              className="shrink-0 block rounded-xl overflow-hidden border transition-opacity hover:opacity-90"
              style={{ borderColor: 'var(--b-border)' }}
            >
              <img
                src="./bourse-data/img/home.png"
                alt=""
                width={42}
                height={42}
                className="w-[42px] h-[42px] object-cover block"
              />
            </Link>

            <div className="min-w-0">
              <div className="font-bold text-base leading-tight tracking-tight truncate">
                {sectionHeading}
              </div>
              <nav
                aria-label="Sections"
                className="flex items-center gap-1 mt-1 flex-wrap"
              >
                {NAV_TABS.map((tab) => {
                  const active = isTabActive(location.pathname, tab.to);
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
                      style={
                        active
                          ? {
                              background: 'var(--b-accent)',
                              color: '#FFFFFF',
                            }
                          : {
                              color: 'var(--b-muted)',
                            }
                      }
                    >
                      {tab.label}
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Right controls: Clocks, Regression Channel button, Theme toggle, Lock */}
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            {/* Live NY & Paris Clocks */}
            <div
              id="clocks"
              aria-label="Time in New York and Paris"
              className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-xl border text-xs font-mono-num"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
              }}
            >
              {clocks.map((c) => (
                <span
                  key={c.city}
                  title={`${c.exch}: ${c.open ? 'open' : 'closed'} (regular session; holidays not checked)`}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{
                      background: c.open ? '#10B981' : 'var(--b-muted)',
                      opacity: c.open ? 1 : 0.45,
                    }}
                  />
                  <span style={{ color: 'var(--b-muted)' }}>{c.city}</span>
                  <strong className="font-semibold">{c.time}</strong>
                  <span className="text-[11px]" style={{ color: 'var(--b-muted)' }}>
                    {c.weekday}
                  </span>
                </span>
              ))}
            </div>

            {/* Regression Channel Button */}
            <Link
              to="/channel"
              title="Regression channel graph for any ticker"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap"
              style={
                location.pathname.startsWith('/channel')
                  ? {
                      background: 'var(--b-accent)',
                      borderColor: 'var(--b-accent)',
                      color: '#FFFFFF',
                    }
                  : {
                      background: 'var(--b-accent-soft)',
                      borderColor: 'transparent',
                      color: 'var(--b-accent)',
                    }
              }
            >
              <span aria-hidden="true">📈</span>
              <span>Regression channel</span>
            </Link>

            {/* Light / Dark Toggle */}
            <button
              id="theme"
              type="button"
              onClick={toggleColorMode}
              aria-label={colorMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={colorMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-8 h-8 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer hover:opacity-85"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
                color: 'var(--b-text)',
              }}
            >
              {colorMode === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Lock Button */}
            <button
              id="lock"
              type="button"
              onClick={lock}
              aria-label="Lock dashboard"
              title="Lock: forget the password on this device"
              className="w-8 h-8 rounded-xl border inline-flex items-center justify-center text-sm transition-colors cursor-pointer hover:opacity-85"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
              }}
            >
              🔒
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>

      {/* Subtle Footer */}
      <footer
        className="border-t py-5 px-4 sm:px-6 text-xs"
        style={{
          background: 'var(--b-surface)',
          borderColor: 'var(--b-border)',
          color: 'var(--b-muted)',
        }}
      >
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-center sm:text-left">
            Data: Yahoo Finance and SEC EDGAR via{' '}
            <code className="font-mono-num text-[11px]">scripts/update_data.py</code>. Data may be
            delayed or wrong; cross-check before acting. Not financial advice.
          </p>
          <a
            href="./index.html"
            className="inline-flex items-center gap-1.5 font-semibold shrink-0 transition-opacity hover:opacity-80"
            style={{ color: 'var(--b-accent)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Thai Language</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
