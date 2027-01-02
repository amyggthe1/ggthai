import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Layers, RefreshCw, TrendingUp } from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import type { PortfolioSummary } from '../lib/types';

const TIER_LEGEND = [
  { tier: 4, range: '< 0.3', label: 'Extremely promising*', cls: 'b-tier-4', bar: '#059669' },
  { tier: 3, range: '0.3–0.5', label: 'Great', cls: 'b-tier-3', bar: '#2563EB' },
  { tier: 2, range: '0.5–1.0', label: 'Good', cls: 'b-tier-2', bar: '#D97706' },
  { tier: 1, range: '> 1.0', label: 'Caution', cls: 'b-tier-1', bar: '#DC2626' },
] as const;

function PortfolioCard({
  portfolio,
  generatedAt,
}: {
  portfolio: PortfolioSummary;
  generatedAt?: string;
}) {
  const t = portfolio.tiers || {};
  const segments = [
    { key: '4', label: 'T4', count: Number(t['4']) || 0, color: '#059669', cls: 'b-tier-4' },
    { key: '3', label: 'T3', count: Number(t['3']) || 0, color: '#2563EB', cls: 'b-tier-3' },
    { key: '2', label: 'T2', count: Number(t['2']) || 0, color: '#D97706', cls: 'b-tier-2' },
    { key: '1', label: 'T1', count: Number(t['1']) || 0, color: '#DC2626', cls: 'b-tier-1' },
    {
      key: 'ns',
      label: 'Not scorable',
      count: portfolio.not_scorable || 0,
      color: '#94A3B8',
      cls: '',
    },
  ];
  const total = segments.reduce((acc, s) => acc + s.count, 0) || 1;
  const nonZero = segments.filter((s) => s.count > 0);

  return (
    <Link
      to={`/portfolio/${encodeURIComponent(portfolio.id)}`}
      className="group b-card p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="space-y-4">
        {/* Card top row */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase font-mono-num"
                style={{ background: 'var(--b-accent-soft)', color: 'var(--b-accent)' }}
              >
                {portfolio.id}
              </span>
              <span className="text-xs font-mono-num" style={{ color: 'var(--b-muted)' }}>
                {portfolio.count} {portfolio.count === 1 ? 'stock' : 'stocks'}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight group-hover:underline">
              {portfolio.name}
            </h2>
          </div>

          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:translate-x-0.5"
            style={{ background: 'var(--b-surface-alt)', color: 'var(--b-accent)' }}
          >
            <ArrowRight className="w-4 h-4" />
          </span>
        </div>

        {/* Stacked tier breakdown bar */}
        <div className="space-y-2.5">
          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex gap-px"
            style={{ background: 'var(--b-surface-alt)' }}
            role="img"
            aria-label={nonZero.map((s) => `${s.count} ${s.label}`).join(', ')}
          >
            {nonZero.map((seg) => (
              <span
                key={seg.key}
                style={{
                  width: `${(seg.count / total) * 100}%`,
                  background: seg.color,
                }}
                title={`${seg.count} ${seg.label}`}
              />
            ))}
          </div>

          {/* Tier count pills */}
          <div className="flex flex-wrap gap-1.5">
            {nonZero.map((seg) => (
              <span
                key={seg.key}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold font-mono-num ${seg.cls}`}
                style={
                  !seg.cls
                    ? { background: 'var(--b-surface-alt)', color: 'var(--b-muted)' }
                    : undefined
                }
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ background: seg.color }}
                />
                {seg.count} {seg.label}
              </span>
            ))}
          </div>
        </div>

        {/* Top lowest GARP Q preview */}
        {portfolio.top && portfolio.top.length > 0 && (
          <div className="pt-1">
            <div className="text-[11px] uppercase tracking-wider font-semibold mb-1.5" style={{ color: 'var(--b-muted)' }}>
              Lowest GARP Quotient
            </div>
            <div className="flex flex-wrap gap-1.5">
              {portfolio.top.map((tk) => (
                <span
                  key={tk}
                  className="px-2 py-0.5 rounded-md border text-xs font-semibold font-mono-num"
                  style={{
                    background: 'var(--b-surface-alt)',
                    borderColor: 'var(--b-border)',
                    color: 'var(--b-text)',
                  }}
                >
                  {tk}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Card footer */}
      <div
        className="flex items-center justify-between pt-3 border-t text-xs"
        style={{ borderTopColor: 'var(--b-border)', color: 'var(--b-muted)' }}
      >
        <span className="inline-flex items-center gap-1.5 font-mono-num">
          <Clock className="w-3.5 h-3.5" />
          {generatedAt || 'Synced'}
        </span>
        <span className="font-semibold" style={{ color: 'var(--b-accent)' }}>
          Open watchlist
        </span>
      </div>
    </Link>
  );
}

export function PortfoliosHomePage() {
  const { manifest, manifestLoading, manifestError, reloadManifest, setPageTitle } = useBourse();

  useEffect(() => {
    setPageTitle('Portfolios · Bourse');
  }, [setPageTitle]);

  const portfolios = manifest?.portfolios ?? [];

  return (
    <div className="space-y-6">
      {/* Page Header & GARP Method Summary */}
      <section className="b-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--b-accent)' }}>
              <Layers className="w-3.5 h-3.5" />
              GARP Quotient Watchlists
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Portfolios</h1>
            <p className="text-sm max-w-2xl" style={{ color: 'var(--b-muted)' }}>
              <span className="font-mono-num font-semibold" style={{ color: 'var(--b-text)' }}>
                GARP Q = (P/S) ÷ TTM Revenue Growth
              </span>{' '}
              (growth as a whole number: 20% → 20). Lower scores indicate cheaper valuations per
              unit of trailing revenue growth.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {manifest?.generated_at && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono-num"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-muted)',
                }}
              >
                <Clock className="w-3.5 h-3.5" />
                Updated {manifest.generated_at}
              </span>
            )}
            <Link
              to="/channel"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: 'var(--b-accent)' }}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Any-ticker channel
            </Link>
          </div>
        </div>

        {/* Tier legend strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {TIER_LEGEND.map((item) => (
            <span
              key={item.tier}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${item.cls}`}
            >
              <span className="font-mono-num">T{item.tier}</span>
              <span className="opacity-75 font-mono-num">{item.range}</span>
              <span>· {item.label}</span>
            </span>
          ))}
          <span className="text-xs ml-1" style={{ color: 'var(--b-muted)' }}>
            *conditional on sustainable growth
          </span>
        </div>
      </section>

      {/* Error State */}
      {manifestError && (
        <div
          className="b-card p-5 flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--b-tier1-bg)', color: 'var(--b-tier1-text)' }}
        >
          <span className="text-sm font-medium">{manifestError}</span>
          <button
            type="button"
            onClick={() => reloadManifest()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{ borderColor: 'currentColor' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {manifestLoading && !portfolios.length && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1].map((i) => (
            <div key={i} className="b-card p-6 h-56 animate-pulse space-y-4">
              <div className="h-5 w-32 rounded" style={{ background: 'var(--b-surface-alt)' }} />
              <div className="h-3 w-full rounded" style={{ background: 'var(--b-surface-alt)' }} />
              <div className="h-8 w-3/4 rounded" style={{ background: 'var(--b-surface-alt)' }} />
            </div>
          ))}
        </div>
      )}

      {/* Portfolios Grid */}
      {!manifestLoading && portfolios.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {portfolios.map((pf) => (
            <PortfolioCard
              key={pf.id}
              portfolio={pf}
              generatedAt={manifest?.generated_at}
            />
          ))}
        </div>
      )}

      {!manifestLoading && !manifestError && portfolios.length === 0 && (
        <div className="b-card p-8 text-center">
          <p className="text-sm" style={{ color: 'var(--b-muted)' }}>
            No portfolios found in <code>portfolios.json</code>.
          </p>
        </div>
      )}
    </div>
  );
}

export default PortfoliosHomePage;
