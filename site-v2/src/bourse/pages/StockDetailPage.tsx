import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  TrendingUp,
} from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import {
  AboutCompanyCard,
  FundamentalsPanelView,
  RegressionChannelChart,
  TIER_NAMES,
  formatMoney,
  fx,
  isNum,
  pct,
  spct,
} from '../components/RegressionChannelChart';
import type { AnnualRevenueRow, PortfolioData, QuarterlyRevenueRow, YoyEntry } from '../lib/types';

function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

function fyLabel(a: { fy?: string; end: string }): string {
  return a.fy || `FY${String(a.end).slice(0, 4)}`;
}

function tierBadgeClass(tier: number | null | undefined): string {
  if (tier === 4) return 'b-tier-4';
  if (tier === 3) return 'b-tier-3';
  if (tier === 2) return 'b-tier-2';
  if (tier === 1) return 'b-tier-1';
  return '';
}

// ---------- Compact SVG Revenue Bar Chart ----------

function RevenueBarChart({
  series,
  currency,
  labelFn,
  isDark,
}: {
  series: (AnnualRevenueRow | QuarterlyRevenueRow)[];
  currency?: string | null;
  labelFn: (item: AnnualRevenueRow | QuarterlyRevenueRow) => string;
  isDark: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!series.length) {
    return (
      <p className="text-xs py-6 text-center" style={{ color: 'var(--b-muted)' }}>
        No revenue history available.
      </p>
    );
  }

  const W = 520;
  const H = 205;
  const vMax = niceMax(Math.max(...series.map((s) => s.revenue)) * 1.08);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * vMax);
  const maxLabelLen = Math.max(...ticks.map((v) => formatMoney(v, currency).length));
  const m = { l: Math.max(64, Math.ceil(maxLabelLen * 6.8) + 14), r: 8, t: 22, b: 28 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const slot = iw / series.length;
  const bw = Math.min(40, Math.max(8, slot - 4));
  const Y = (v: number) => m.t + ih - (v / vMax) * ih;

  const gridColor = isDark ? 'rgba(243,244,246,0.08)' : 'rgba(17,24,39,0.07)';
  const axisColor = isDark ? 'rgba(243,244,246,0.22)' : 'rgba(17,24,39,0.22)';
  const textColor = isDark ? '#9CA3AF' : '#64748B';
  const barColor = isDark ? '#60A5FA' : '#2563EB';

  const hovered = hoverIdx != null ? series[hoverIdx] : null;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Revenue history">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={m.l + iw} y1={Y(v)} y2={Y(v)} stroke={gridColor} strokeWidth={1} />
            <text
              x={m.l - 6}
              y={Y(v) + 4}
              textAnchor="end"
              fill={textColor}
              fontSize={10}
              fontFamily="'JetBrains Mono', monospace"
            >
              {formatMoney(v, currency)}
            </text>
          </g>
        ))}

        {series.map((s, k) => {
          const x = m.l + k * slot + (slot - bw) / 2;
          const yTop = Y(s.revenue);
          const h = Math.max(1, m.t + ih - yTop);
          return (
            <g
              key={`${s.end}-${k}`}
              onMouseEnter={() => setHoverIdx(k)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={yTop}
                width={bw}
                height={h}
                rx={3}
                fill={barColor}
                opacity={hoverIdx === null || hoverIdx === k ? 1 : 0.55}
              />
              <text
                x={x + bw / 2}
                y={m.t + ih + 15}
                textAnchor="middle"
                fill={textColor}
                fontSize={10}
                fontFamily="'JetBrains Mono', monospace"
              >
                {labelFn(s)}
              </text>
              {isNum(s.yoy) && series.length <= 10 && (
                <text
                  x={x + bw / 2}
                  y={yTop - 5}
                  textAnchor="middle"
                  fill={s.yoy < 0 ? (isDark ? '#FCA5A5' : '#DC2626') : textColor}
                  fontSize={9.5}
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {spct(s.yoy, 0)}
                </text>
              )}
              <rect x={m.l + k * slot} y={m.t} width={slot} height={ih} fill="transparent" />
            </g>
          );
        })}

        <line x1={m.l} x2={m.l + iw} y1={m.t + ih} y2={m.t + ih} stroke={axisColor} strokeWidth={1} />
      </svg>
      {hovered && (
        <div className="mt-1 text-[11px] font-mono-num text-right" style={{ color: 'var(--b-muted)' }}>
          Ended {hovered.end}: <strong style={{ color: 'var(--b-text)' }}>{formatMoney(hovered.revenue, currency)}</strong>
          {isNum(hovered.yoy) ? ` (${spct(hovered.yoy, 1)} YoY)` : ''}
        </div>
      )}
    </div>
  );
}

// ---------- YoY Growth Bar Chart (FY + TTM) ----------

function YoyGrowthChart({
  yoy5y,
  ttmGrowth,
  isDark,
}: {
  yoy5y: YoyEntry[];
  ttmGrowth?: number | null;
  isDark: boolean;
}) {
  const items = useMemo(() => {
    const arr: { label: string; v: number; ttm?: boolean }[] = yoy5y.map((y) => ({
      label: y.fy.replace('FY20', 'FY'),
      v: y.yoy,
    }));
    if (isNum(ttmGrowth)) {
      arr.push({ label: 'TTM', v: ttmGrowth, ttm: true });
    }
    return arr;
  }, [yoy5y, ttmGrowth]);

  if (!items.length) {
    return (
      <p className="text-xs py-6 text-center" style={{ color: 'var(--b-muted)' }}>
        Not enough annual history for YoY growth chart.
      </p>
    );
  }

  const W = 520;
  const H = 205;
  const m = { l: 46, r: 8, t: 22, b: 28 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;

  const sortedAbs = items.map((d) => Math.abs(d.v)).sort((a, b) => a - b);
  const cap = Math.max(
    0.2,
    sortedAbs.length > 2 ? sortedAbs[sortedAbs.length - 2] * 1.6 : sortedAbs[sortedAbs.length - 1]
  );
  const maxV = Math.min(cap, Math.max(0.05, ...items.map((d) => d.v))) * 1.15;
  const minV = Math.max(-cap, Math.min(0, ...items.map((d) => d.v))) * 1.15;
  const step = niceMax((maxV - minV) / 4);
  const hi = Math.ceil(maxV / step) * step;
  const lo = Math.floor(minV / step) * step;
  const Y = (v: number) => m.t + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo || 1)) * ih;

  const yTicks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) yTicks.push(v);

  const slot = iw / items.length;
  const bw = Math.min(44, Math.max(12, slot - 10));

  const gridColor = isDark ? 'rgba(243,244,246,0.08)' : 'rgba(17,24,39,0.07)';
  const axisColor = isDark ? 'rgba(243,244,246,0.22)' : 'rgba(17,24,39,0.22)';
  const textColor = isDark ? '#9CA3AF' : '#64748B';
  const posColor = isDark ? '#60A5FA' : '#2563EB';
  const negColor = isDark ? '#F87171' : '#DC2626';
  const ttmColor = isDark ? '#10B981' : '#059669';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="Year-over-year revenue growth">
      {yTicks.map((v, idx) => (
        <g key={idx}>
          <line x1={m.l} x2={m.l + iw} y1={Y(v)} y2={Y(v)} stroke={gridColor} strokeWidth={1} />
          <text
            x={m.l - 6}
            y={Y(v) + 4}
            textAnchor="end"
            fill={textColor}
            fontSize={10}
            fontFamily="'JetBrains Mono', monospace"
          >
            {(v * 100).toFixed(0)}%
          </text>
        </g>
      ))}

      {items.map((d, k) => {
        const x = m.l + k * slot + (slot - bw) / 2;
        const y0 = Y(0);
        const y1 = Y(d.v);
        const clipped = d.v > hi || d.v < lo;
        const fill = d.ttm ? ttmColor : d.v < 0 ? negColor : posColor;
        const barY = d.v >= 0 ? y1 : y0;
        const barH = Math.max(2, Math.abs(y1 - y0));
        return (
          <g key={`${d.label}-${k}`}>
            <rect x={x} y={barY} width={bw} height={barH} rx={3} fill={fill} />
            <text
              x={x + bw / 2}
              y={d.v >= 0 ? y1 - 5 : y1 + 13}
              textAnchor="middle"
              fill={d.v < 0 ? negColor : textColor}
              fontSize={10}
              fontWeight={d.ttm ? 700 : 500}
              fontFamily="'JetBrains Mono', monospace"
            >
              {spct(d.v, 0)}
              {clipped ? (d.v > 0 ? ' ↑' : ' ↓') : ''}
            </text>
            <text
              x={x + bw / 2}
              y={m.t + ih + 15}
              textAnchor="middle"
              fill={d.ttm ? (isDark ? '#F3F4F6' : '#111827') : textColor}
              fontSize={10}
              fontWeight={d.ttm ? 700 : 400}
              fontFamily="'JetBrains Mono', monospace"
            >
              {d.label}
            </text>
          </g>
        );
      })}

      <line x1={m.l} x2={m.l + iw} y1={Y(0)} y2={Y(0)} stroke={axisColor} strokeWidth={1.2} />
    </svg>
  );
}

// ---------- Main StockDetailPage ----------

export function StockDetailPage() {
  const { portfolioId: rawPid, ticker: rawTicker } = useParams<{
    portfolioId: string;
    ticker: string;
  }>();
  const { getPortfolio, colorMode, setPageTitle } = useBourse();

  const portfolioId = (rawPid || 'dx').toLowerCase();
  const ticker = decodeURIComponent(rawTicker || '').toUpperCase();

  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getPortfolio(portfolioId)
      .then((data) => {
        if (active) setPortfolio(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Failed to load stock data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [portfolioId, getPortfolio]);

  const stock = useMemo(() => {
    return (portfolio?.tickers || []).find((x) => x.ticker.toUpperCase() === ticker) || null;
  }, [portfolio, ticker]);

  // Previous / Next stock ordered by GARP Q ascending (unscorable after)
  const { prevStock, nextStock } = useMemo(() => {
    const ordered = (portfolio?.tickers || [])
      .filter((x) => x.status !== 'removed')
      .slice()
      .sort(
        (a, b) =>
          (isNum(a.garp_q) ? a.garp_q : Infinity) - (isNum(b.garp_q) ? b.garp_q : Infinity)
      );
    const idx = ordered.findIndex((x) => x.ticker.toUpperCase() === ticker);
    return {
      prevStock: idx > 0 ? ordered[idx - 1] : null,
      nextStock: idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null,
    };
  }, [portfolio, ticker]);

  useEffect(() => {
    const pfName = portfolio?.name || portfolioId.toUpperCase();
    if (stock) {
      setPageTitle(`${stock.ticker} · ${pfName}`);
    } else {
      setPageTitle(`${ticker || 'Stock'} · ${pfName}`);
    }
  }, [stock, ticker, portfolio?.name, portfolioId, setPageTitle]);

  if (loading && !portfolio) {
    return (
      <div className="space-y-4">
        <div className="b-card p-6 h-32 animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="b-card p-6 h-96 xl:col-span-7 animate-pulse" />
          <div className="b-card p-6 h-96 xl:col-span-5 animate-pulse" />
        </div>
      </div>
    );
  }

  const pfName = portfolio?.name || portfolioId.toUpperCase();

  if (error || !stock) {
    return (
      <div className="b-card p-6 space-y-3">
        <h2 className="text-lg font-bold">
          {error ? 'Error loading stock' : `${ticker || 'Ticker'} not found in ${pfName}`}
        </h2>
        <p className="text-sm" style={{ color: 'var(--b-muted)' }}>
          {error || `This ticker is not currently listed in ${pfName}.`}
        </p>
        <Link
          to={`/portfolio/${encodeURIComponent(portfolioId)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
          style={{ color: 'var(--b-accent)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to {pfName}
        </Link>
      </div>
    );
  }

  const finCcy = stock.financial_currency || stock.currency || 'USD';
  const yoy5y = stock.yoy_5y || [];
  const annual = stock.annual || [];
  const quarterly = stock.quarterly || [];
  const sens = stock.sensitivity || {};
  const flags = stock.flags || [];
  const esefObj =
    stock.esef && typeof stock.esef === 'object'
      ? (stock.esef as { url?: string; reports?: number })
      : null;
  const exchLabel =
    stock.exchange && typeof stock.exchange === 'object'
      ? stock.exchange.name || stock.exchange.code
      : typeof stock.exchange === 'string'
        ? stock.exchange
        : null;

  // Source badges
  const sourceBadges: string[] = [];
  const addSrc = (s?: string | null) => {
    if (!s) return;
    if (/SEC/i.test(s) && !sourceBadges.includes('SEC EDGAR')) sourceBadges.push('SEC EDGAR');
    if (/Yahoo/i.test(s) && !sourceBadges.includes('Yahoo Finance')) sourceBadges.push('Yahoo Finance');
    if (/ESEF/i.test(s) && !sourceBadges.includes('ESEF')) sourceBadges.push('ESEF');
    if (/FinMind|TWSE|monthly/i.test(s) && !sourceBadges.includes('FinMind / TWSE')) {
      sourceBadges.push('FinMind / TWSE');
    }
    if (/Manual|Researched/i.test(s) && !sourceBadges.includes('Researched filings')) {
      sourceBadges.push('Researched filings');
    }
  };
  addSrc(stock.revenue_source);
  addSrc(stock.annual_source);
  addSrc(stock.growth_source);
  if (esefObj?.url && !sourceBadges.includes('ESEF')) sourceBadges.push('ESEF');
  if (stock.monthly_revenue?.length && !sourceBadges.includes('FinMind / TWSE')) {
    sourceBadges.push('FinMind / TWSE');
  }

  // Sensitivity step moves
  const downMove =
    stock.tier === 4
      ? { to: 'T3', thresh: sens.tier3_below }
      : stock.tier === 3
        ? { to: 'T2', thresh: sens.tier2_below }
        : stock.tier === 2
          ? { to: 'T1', thresh: sens.tier1_below }
          : null;
  const upMove =
    stock.tier === 3
      ? { to: 'T4', thresh: sens.tier3_below }
      : stock.tier === 2
        ? { to: 'T3', thresh: sens.tier2_below }
        : stock.tier === 1
          ? { to: 'T2', thresh: sens.tier1_below }
          : null;

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb + Pager */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link
            to={`/portfolio/${encodeURIComponent(portfolioId)}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors hover:opacity-85"
            style={{
              background: 'var(--b-surface)',
              borderColor: 'var(--b-border)',
              color: 'var(--b-text)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {pfName}
          </Link>

          <div className="inline-flex items-center gap-1">
            {prevStock && (
              <Link
                to={`/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(prevStock.ticker)}`}
                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border text-xs font-mono-num font-semibold"
                style={{
                  background: 'var(--b-surface)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-muted)',
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {prevStock.ticker}
              </Link>
            )}
            {nextStock && (
              <Link
                to={`/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(nextStock.ticker)}`}
                className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl border text-xs font-mono-num font-semibold"
                style={{
                  background: 'var(--b-surface)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-muted)',
                }}
              >
                {nextStock.ticker}
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        <Link
          to={`/channel/${encodeURIComponent(stock.ticker)}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold"
          style={{
            background: 'var(--b-surface)',
            borderColor: 'var(--b-border)',
            color: 'var(--b-accent)',
          }}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Open in Channel Tool
        </Link>
      </div>

      {/* Hero Stock Header */}
      <section className="b-card p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-bold font-mono-num tracking-tight">
                {stock.ticker}
              </h1>
              <span className="text-lg sm:text-xl font-semibold" style={{ color: 'var(--b-muted)' }}>
                {stock.company}
              </span>
              {stock.stale && (
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-semibold"
                  style={{ background: 'var(--b-tier1-bg)', color: 'var(--b-tier1-text)' }}
                >
                  Stale data
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--b-muted)' }}>
              {[stock.sector, stock.industry, exchLabel].filter(Boolean).length > 0 && (
                <span>{[stock.sector, stock.industry, exchLabel].filter(Boolean).join(' · ')}</span>
              )}
              <span className="font-mono-num">
                Price:{' '}
                <strong style={{ color: 'var(--b-text)' }}>
                  {fx(stock.price)} {stock.currency || ''}
                </strong>{' '}
                (as of {stock.price_date || stock.as_of || 'n/a'})
              </span>
              <span className="font-mono-num">
                Market Cap:{' '}
                <strong style={{ color: 'var(--b-text)' }}>
                  {formatMoney(stock.market_cap, stock.currency)}
                </strong>
              </span>
            </div>
          </div>

          {/* GARP Quotient Hero Badge */}
          <div
            className="flex items-center gap-4 px-4 py-3 rounded-2xl border shrink-0"
            style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
          >
            <div>
              <div className="text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: 'var(--b-muted)' }}>
                GARP Quotient
              </div>
              <div className="text-2xl font-bold font-mono-num">
                {isNum(stock.garp_q) ? fx(stock.garp_q, 3) : 'n/a'}
              </div>
            </div>
            <div className="space-y-1 text-right">
              {stock.tier ? (
                <span
                  className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${tierBadgeClass(stock.tier)}`}
                >
                  T{stock.tier} · {stock.tier_name || TIER_NAMES[stock.tier]}
                </span>
              ) : (
                <span
                  className="inline-block px-3 py-1 rounded-full text-xs font-semibold"
                  style={{ background: 'var(--b-border)', color: 'var(--b-muted)' }}
                >
                  Not scorable
                </span>
              )}
              <div className="text-[11px] max-w-[220px]" style={{ color: 'var(--b-muted)' }}>
                {stock.tier_verdict || stock.unscorable_reason || ''}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Main Workspace: Left = Regression Channel Chart, Right = 10-Year + TTM Financials */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 min-w-0">
          <RegressionChannelChart
            priceTrend={stock.price_trend}
            ticker={stock.ticker}
            currency={stock.currency}
            exchange={stock.exchange}
            compact
            note={
              stock.price_trend?.symbol && stock.price_trend.symbol !== stock.ticker
                ? `Charted using home listing ${stock.price_trend.symbol}.`
                : undefined
            }
          />
        </div>
        <div className="xl:col-span-5 min-w-0">
          <FundamentalsPanelView
            fundamentals={stock.fundamentals}
            priceTrend={stock.price_trend}
            quoteCurrency={stock.currency}
          />
        </div>
      </div>

      {/* Valuation & GARP Quotient Block + Sensitivity & Sustainability */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Valuation & Growth Metrics */}
        <div className="b-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight">Valuation &amp; GARP Breakdown</h2>
            {stock.growth_label && (
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                style={{ background: 'var(--b-accent-soft)', color: 'var(--b-accent)' }}
              >
                {stock.growth_label} growth
              </span>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div className="p-3 rounded-xl" style={{ background: 'var(--b-surface-alt)' }}>
              <dt style={{ color: 'var(--b-muted)' }}>P/E (Trailing / Forward)</dt>
              <dd className="text-sm font-bold font-mono-num mt-0.5">
                {fx(stock.pe_trailing, 1)} / {fx(stock.pe_forward, 1)}
              </dd>
              {stock.pe_note && (
                <div className="text-[11px] mt-1" style={{ color: 'var(--b-tier2-text)' }}>
                  {stock.pe_note}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl" style={{ background: 'var(--b-surface-alt)' }}>
              <dt style={{ color: 'var(--b-muted)' }}>P/S (Computed / Yahoo / Fwd)</dt>
              <dd className="text-sm font-bold font-mono-num mt-0.5">
                {fx(stock.ps)} / {fx(stock.ps_yahoo)} / {fx(stock.ps_forward)}
              </dd>
            </div>

            <div className="p-3 rounded-xl" style={{ background: 'var(--b-surface-alt)' }}>
              <dt style={{ color: 'var(--b-muted)' }}>
                TTM Revenue {stock.ttm_end ? `(to ${stock.ttm_end})` : ''}
              </dt>
              <dd className="text-sm font-bold font-mono-num mt-0.5">
                {formatMoney(stock.ttm_revenue, finCcy)}
              </dd>
              <div className="text-[11px] mt-0.5 font-mono-num" style={{ color: 'var(--b-muted)' }}>
                Prior TTM: {formatMoney(stock.ttm_revenue_prior, finCcy)}
              </div>
            </div>

            <div className="p-3 rounded-xl" style={{ background: 'var(--b-surface-alt)' }}>
              <dt style={{ color: 'var(--b-muted)' }}>TTM Growth &amp; CAGR (3Y / 5Y)</dt>
              <dd className="text-sm font-bold font-mono-num mt-0.5">
                {pct(stock.ttm_growth)} · {pct(stock.cagr3)} / {pct(stock.cagr5)}
              </dd>
              <div className="text-[11px] mt-0.5 font-mono-num" style={{ color: 'var(--b-muted)' }}>
                Est CY / NY: {pct(stock.est_growth_cy)} / {pct(stock.est_growth_ny)}
              </div>
            </div>

            <div className="p-3 rounded-xl col-span-2" style={{ background: 'var(--b-surface-alt)' }}>
              <dt style={{ color: 'var(--b-muted)' }}>TTM Operating Income / Net Income</dt>
              <dd className="text-sm font-bold font-mono-num mt-0.5">
                {formatMoney(stock.operating_income_ttm, finCcy)} /{' '}
                {formatMoney(stock.net_income_ttm, finCcy)}
              </dd>
            </div>
          </dl>

          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--b-muted)' }}>
            Growth source: {stock.growth_source || 'n/a'}. Quarterly revenue:{' '}
            {stock.revenue_source || 'n/a'}
            {stock.revenue_concept ? ` (${stock.revenue_concept})` : ''}. Annual revenue:{' '}
            {stock.annual_source || stock.revenue_source || 'n/a'}.
          </p>
        </div>

        {/* Sensitivity Table & Sustainability Test */}
        <div className="b-card p-5 space-y-4">
          <div className="space-y-2.5">
            <h2 className="text-base font-bold tracking-tight">Tier Sensitivity (at today&apos;s P/S)</h2>
            {isNum(stock.ttm_growth) && stock.tier ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr
                        className="border-b"
                        style={{ borderBottomColor: 'var(--b-border)', color: 'var(--b-muted)' }}
                      >
                        <th className="py-1.5 text-left font-semibold">Tier</th>
                        <th className="py-1.5 text-left font-semibold">GARP Q Range</th>
                        <th className="py-1.5 text-right font-semibold">Required TTM Growth</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          t: 4,
                          q: '< 0.30',
                          req: isNum(sens.tier3_below) ? `> ${fx(sens.tier3_below, 1)}%` : 'n/a',
                        },
                        {
                          t: 3,
                          q: '0.30 – 0.50',
                          req:
                            isNum(sens.tier2_below) && isNum(sens.tier3_below)
                              ? `${fx(sens.tier2_below, 1)}% – ${fx(sens.tier3_below, 1)}%`
                              : 'n/a',
                        },
                        {
                          t: 2,
                          q: '0.50 – 1.00',
                          req:
                            isNum(sens.tier1_below) && isNum(sens.tier2_below)
                              ? `${fx(sens.tier1_below, 1)}% – ${fx(sens.tier2_below, 1)}%`
                              : 'n/a',
                        },
                        {
                          t: 1,
                          q: '> 1.00',
                          req: isNum(sens.tier1_below) ? `< ${fx(sens.tier1_below, 1)}%` : 'n/a',
                        },
                      ].map((row) => {
                        const isCur = stock.tier === row.t;
                        return (
                          <tr
                            key={row.t}
                            className="border-b last:border-b-0"
                            style={{
                              borderBottomColor: 'var(--b-border)',
                              background: isCur ? 'var(--b-surface-alt)' : 'transparent',
                            }}
                          >
                            <td className="py-2">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${tierBadgeClass(row.t)}`}
                              >
                                T{row.t} {TIER_NAMES[row.t]}
                              </span>
                            </td>
                            <td className="py-2 font-mono-num">{row.q}</td>
                            <td className="py-2 text-right font-mono-num font-semibold">
                              {row.req}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-1 text-xs" style={{ color: 'var(--b-muted)' }}>
                  {downMove && isNum(downMove.thresh) && (
                    <p>
                      • Falls to <strong>{downMove.to}</strong> if growth drops below{' '}
                      <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                        {fx(downMove.thresh, 1)}%
                      </strong>
                      .
                    </p>
                  )}
                  {upMove && isNum(upMove.thresh) && (
                    <p>
                      • Moves up to <strong>{upMove.to}</strong> if growth rises above{' '}
                      <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                        {fx(upMove.thresh, 1)}%
                      </strong>
                      .
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
                Not applicable for non-scorable entries.
              </p>
            )}
          </div>

          {/* Sustainability Flags & Notes */}
          <div className="space-y-2 pt-3 border-t" style={{ borderTopColor: 'var(--b-border)' }}>
            <h3 className="text-sm font-bold">Sustainability test &amp; notes</h3>
            {flags.length > 0 ? (
              <ul className="space-y-1.5">
                {flags.map((f, idx) => {
                  const isWarn = f.level === 'warn';
                  return (
                    <li
                      key={idx}
                      className="flex items-start gap-2 px-3 py-2 rounded-xl text-xs leading-relaxed"
                      style={{
                        background: isWarn ? 'var(--b-tier2-bg)' : 'var(--b-accent-soft)',
                        color: isWarn ? 'var(--b-tier2-text)' : 'var(--b-text)',
                      }}
                    >
                      {isWarn ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      )}
                      <span>{f.text}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div
                className="flex items-start gap-2 px-3 py-2 rounded-xl text-xs"
                style={{ background: 'var(--b-tier4-bg)', color: 'var(--b-tier4-text)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  No automatic red flags. Still check filings for acquisitions and pulled-forward
                  revenue.
                </span>
              </div>
            )}

            {stock.notes && (
              <div
                className="p-3 rounded-xl border text-xs leading-relaxed"
                style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
              >
                <div className="font-semibold mb-0.5">Your sustainability notes</div>
                <p style={{ color: 'var(--b-muted)' }}>{stock.notes}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Annual Revenue History & YoY Growth Section */}
      <section className="b-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Revenue History &amp; YoY Growth
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
              Last {annual.length || 0} fiscal years ({finCcy}) and recent quarters
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {sourceBadges.map((src) => (
              <span
                key={src}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-muted)',
                }}
              >
                {src}
              </span>
            ))}
          </div>
        </div>

        {/* YoY Growth Chart + 5Y Table */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--b-muted)' }}>
              YoY Revenue Growth (FY + TTM)
            </h3>
            <YoyGrowthChart
              yoy5y={yoy5y}
              ttmGrowth={stock.ttm_growth}
              isDark={colorMode === 'dark'}
            />
          </div>

          <div className="overflow-x-auto">
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--b-muted)' }}>
              Annual Revenue Table
            </h3>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr
                  className="border-b"
                  style={{ borderBottomColor: 'var(--b-border)', color: 'var(--b-muted)' }}
                >
                  <th className="py-1.5 text-left font-semibold">Fiscal Year</th>
                  <th className="py-1.5 text-left font-semibold">Ended</th>
                  <th className="py-1.5 text-right font-semibold">Revenue ({finCcy})</th>
                  <th className="py-1.5 text-right font-semibold">YoY</th>
                </tr>
              </thead>
              <tbody>
                {annual
                  .slice()
                  .reverse()
                  .map((row) => (
                    <tr
                      key={row.end}
                      className="border-b last:border-b-0"
                      style={{ borderBottomColor: 'var(--b-border)' }}
                    >
                      <td className="py-1.5 font-mono-num font-semibold">{fyLabel(row)}</td>
                      <td className="py-1.5 font-mono-num" style={{ color: 'var(--b-muted)' }}>
                        {row.end}
                      </td>
                      <td className="py-1.5 text-right font-mono-num">
                        {formatMoney(row.revenue, finCcy)}
                      </td>
                      <td
                        className="py-1.5 text-right font-mono-num font-semibold"
                        style={
                          isNum(row.yoy) && row.yoy < 0
                            ? { color: 'var(--b-tier1-text)' }
                            : undefined
                        }
                      >
                        {spct(row.yoy, 1)}
                      </td>
                    </tr>
                  ))}
                {(isNum(stock.cagr5) || isNum(stock.cagr3)) && (
                  <tr
                    className="border-t font-semibold"
                    style={{
                      borderTopColor: 'var(--b-border)',
                      background: 'var(--b-surface-alt)',
                    }}
                  >
                    <td colSpan={3} className="py-1.5 px-1">
                      {isNum(stock.cagr5) ? '5-year CAGR' : '3-year CAGR'}
                    </td>
                    <td className="py-1.5 text-right font-mono-num">
                      {spct(isNum(stock.cagr5) ? stock.cagr5 : stock.cagr3, 1)}
                    </td>
                  </tr>
                )}
                {isNum(stock.ttm_growth) && (
                  <tr
                    className="border-t font-semibold"
                    style={{
                      borderTopColor: 'var(--b-border)',
                      background: 'var(--b-surface-alt)',
                    }}
                  >
                    <td colSpan={3} className="py-1.5 px-1">
                      TTM (used in Quotient)
                    </td>
                    <td className="py-1.5 text-right font-mono-num">
                      {spct(stock.ttm_growth, 1)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Annual & Quarterly Revenue Bar Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t" style={{ borderTopColor: 'var(--b-border)' }}>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--b-muted)' }}>
              Revenue by Fiscal Year
            </h3>
            <RevenueBarChart
              series={annual}
              currency={finCcy}
              labelFn={(a) => fyLabel(a as AnnualRevenueRow).replace('FY20', 'FY')}
              isDark={colorMode === 'dark'}
            />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--b-muted)' }}>
              Revenue by Quarter (last 8)
            </h3>
            <RevenueBarChart
              series={quarterly.slice(-8)}
              currency={finCcy}
              labelFn={(q) => String(q.end).slice(2, 7)}
              isDark={colorMode === 'dark'}
            />
          </div>
        </div>

        {/* External Research Links */}
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t text-xs"
          style={{ borderTopColor: 'var(--b-border)' }}
        >
          <a
            href={`https://finance.yahoo.com/quote/${encodeURIComponent(stock.ticker)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium hover:underline"
            style={{ color: 'var(--b-accent)' }}
          >
            Yahoo Finance <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(stock.ticker)}&type=10-&dateb=&owner=include&count=40`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium hover:underline"
            style={{ color: 'var(--b-accent)' }}
          >
            SEC filings <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href={`https://stockanalysis.com/stocks/${encodeURIComponent(stock.ticker.toLowerCase())}/revenue/`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium hover:underline"
            style={{ color: 'var(--b-accent)' }}
          >
            StockAnalysis revenue <ExternalLink className="w-3 h-3" />
          </a>
          {esefObj?.url && (
            <a
              href={esefObj.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: 'var(--b-accent)' }}
            >
              ESEF annual reports ({esefObj.reports ?? 'filings'}){' '}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {stock.monthly_revenue && stock.monthly_revenue.length > 0 && (
            <a
              href="https://mopsov.twse.com.tw/mops/web/t05st10_ifrs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: 'var(--b-accent)' }}
            >
              TWSE monthly revenue (MOPS) <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </section>

      {/* Collapsible About the Company */}
      {stock.kind !== 'option' && (
        <AboutCompanyCard business={stock.business} companyName={stock.company} />
      )}
    </div>
  );
}

export default StockDetailPage;
