import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  LogarithmicScale,
  CategoryScale,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';
import { ArrowUpDown, Clock, Lock, Plus, TrendingUp } from 'lucide-react';
import type { BourseThemeSpec, ColorMode } from './themes';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  LogarithmicScale,
  CategoryScale,
  Tooltip,
  Filler,
  Legend
);

interface BoursePreviewProps {
  theme: BourseThemeSpec;
  mode: ColorMode;
}

interface WatchRow {
  ticker: string;
  company: string;
  price: number;
  ps: number;
  ttmGrowth: number;
  garpQ: number;
  tier: 1 | 2 | 3 | 4;
  tierName: string;
  sigma: number;
  cagr: number;
}

const DX_SAMPLE: WatchRow[] = [
  {
    ticker: 'KRKNF',
    company: 'Kraken Robotics Inc.',
    price: 2.34,
    ps: 6.98,
    ttmGrowth: 76.2,
    garpQ: 0.092,
    tier: 4,
    tierName: 'Tier 4 · Extremely promising',
    sigma: +0.62,
    cagr: 48.5,
  },
  {
    ticker: 'OUST',
    company: 'Ouster, Inc.',
    price: 27.56,
    ps: 8.95,
    ttmGrowth: 52.5,
    garpQ: 0.171,
    tier: 4,
    tierName: 'Tier 4 · Extremely promising',
    sigma: +1.18,
    cagr: 34.2,
  },
  {
    ticker: 'AEVA',
    company: 'Aeva Technologies, Inc.',
    price: 9.32,
    ps: 26.39,
    ttmGrowth: 99.4,
    garpQ: 0.265,
    tier: 4,
    tierName: 'Tier 4 · Extremely promising',
    sigma: -0.35,
    cagr: 29.0,
  },
  {
    ticker: 'AIP',
    company: 'Arteris, Inc.',
    price: 18.1,
    ps: 9.8,
    ttmGrowth: 22.3,
    garpQ: 0.44,
    tier: 3,
    tierName: 'Tier 3 · Great',
    sigma: +0.14,
    cagr: 21.4,
  },
  {
    ticker: 'NTSK',
    company: 'Netskope, Inc.',
    price: 44.88,
    ps: 23.29,
    ttmGrowth: 31.7,
    garpQ: 0.734,
    tier: 2,
    tierName: 'Tier 2 · Good',
    sigma: -0.84,
    cagr: 26.8,
  },
  {
    ticker: 'ONTO',
    company: 'Onto Innovation Inc.',
    price: 168.72,
    ps: 6.31,
    ttmGrowth: 1.8,
    garpQ: 3.474,
    tier: 1,
    tierName: 'Tier 1 · Caution',
    sigma: -1.42,
    cagr: 18.6,
  },
];

function buildChannelSeries(seedPrice: number, cagrPct: number, points: number) {
  const labels: string[] = [];
  const price: number[] = [];
  const trend: number[] = [];
  const plus1: number[] = [];
  const minus1: number[] = [];
  const plus2: number[] = [];
  const minus2: number[] = [];
  const ma200: number[] = [];

  const annualRate = Math.log(1 + cagrPct / 100);
  const sigma = 0.24;
  const startLog = Math.log(seedPrice) - (annualRate * (points / 52));

  for (let i = 0; i < points; i++) {
    const year = 2022 + Math.floor((i * 4.5) / points);
    const q = (Math.floor((i * 18) / points) % 4) + 1;
    labels.push(i % 12 === 0 ? `${year} Q${q}` : '');

    const tLog = startLog + (annualRate * i) / 52;
    const wave =
      Math.sin(i * 0.24) * 0.19 +
      Math.cos(i * 0.09) * 0.14 +
      Math.sin(i * 0.55) * 0.06;
    const p = Math.exp(tLog + wave);

    price.push(Number(p.toFixed(2)));
    trend.push(Number(Math.exp(tLog).toFixed(2)));
    plus1.push(Number(Math.exp(tLog + sigma).toFixed(2)));
    minus1.push(Number(Math.exp(tLog - sigma).toFixed(2)));
    plus2.push(Number(Math.exp(tLog + 2 * sigma).toFixed(2)));
    minus2.push(Number(Math.exp(tLog - 2 * sigma).toFixed(2)));
    ma200.push(Number(Math.exp(tLog + wave * 0.45).toFixed(2)));
  }

  return { labels, price, trend, plus1, minus1, plus2, minus2, ma200 };
}

export default function BoursePreview({ theme, mode }: BoursePreviewProps) {
  const [sortBy, setSortBy] = useState<'garpQ' | 'ttmGrowth' | 'ps'>('garpQ');
  const [selectedTicker, setSelectedTicker] = useState<string>('KRKNF');
  const [period, setPeriod] = useState<'3Y' | '5Y' | '10Y'>('5Y');
  const [includeDiv, setIncludeDiv] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const c = theme[mode];
  const isLightHeader = theme.id === 'nordic-ledger' && mode === 'light';

  const sortedRows = useMemo(() => {
    const copy = [...DX_SAMPLE];
    copy.sort((a, b) => {
      if (sortBy === 'garpQ') return a.garpQ - b.garpQ;
      if (sortBy === 'ttmGrowth') return b.ttmGrowth - a.ttmGrowth;
      return a.ps - b.ps;
    });
    return copy;
  }, [sortBy]);

  const activeStock = useMemo(
    () => DX_SAMPLE.find((r) => r.ticker === selectedTicker) ?? DX_SAMPLE[0],
    [selectedTicker]
  );

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const pts = period === '3Y' ? 60 : period === '5Y' ? 90 : 120;
    const rate = activeStock.cagr + (includeDiv ? 1.8 : 0);
    const data = buildChannelSeries(activeStock.price, rate, pts);

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels: data.labels,
        datasets: [
          {
            label: '+2σ',
            data: data.plus2,
            borderColor: c.chartBand2,
            borderDash: [4, 4],
            borderWidth: 1.2,
            pointRadius: 0,
            fill: false,
          },
          {
            label: '+1σ',
            data: data.plus1,
            borderColor: c.chartBand1,
            borderDash: [6, 3],
            borderWidth: 1.3,
            pointRadius: 0,
            fill: false,
          },
          {
            label: 'Trend',
            data: data.trend,
            borderColor: c.chartTrend,
            borderWidth: 2,
            pointRadius: 0,
            fill: false,
          },
          {
            label: '-1σ',
            data: data.minus1,
            borderColor: c.chartBand1,
            borderDash: [6, 3],
            borderWidth: 1.3,
            pointRadius: 0,
            fill: false,
          },
          {
            label: '-2σ',
            data: data.minus2,
            borderColor: c.chartBand2,
            borderDash: [4, 4],
            borderWidth: 1.2,
            pointRadius: 0,
            fill: false,
          },
          {
            label: '200-DMA',
            data: data.ma200,
            borderColor: c.chartMa,
            borderWidth: 1.5,
            pointRadius: 0,
            fill: false,
          },
          {
            label: activeStock.ticker,
            data: data.price,
            borderColor: c.chartPrice,
            borderWidth: 2.2,
            pointRadius: 0,
            tension: 0.15,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: {
              color: c.muted,
              boxWidth: 12,
              font: { family: theme.fontMono, size: 10 },
            },
          },
          tooltip: {
            backgroundColor: mode === 'dark' ? '#0f172a' : '#1e293b',
            titleFont: { family: theme.fontMono },
            bodyFont: { family: theme.fontMono },
          },
        },
        scales: {
          x: {
            grid: { color: c.chartGrid },
            ticks: { color: c.muted, maxTicksLimit: 6, font: { family: theme.fontMono, size: 10 } },
          },
          y: {
            type: 'logarithmic',
            grid: { color: c.chartGrid },
            ticks: {
              color: c.muted,
              font: { family: theme.fontMono, size: 10 },
              callback: (v) => `$${v}`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
    };
  }, [activeStock, period, includeDiv, c, theme.fontMono, mode]);

  const tierStyle = (tier: 1 | 2 | 3 | 4) => {
    if (tier === 4) return { background: c.tier4Bg, color: c.tier4Text };
    if (tier === 3) return { background: c.tier3Bg, color: c.tier3Text };
    if (tier === 2) return { background: c.tier2Bg, color: c.tier2Text };
    return { background: c.tier1Bg, color: c.tier1Text };
  };

  return (
    <div
      style={{
        background: c.bg,
        color: c.text,
        fontFamily: theme.fontBody,
        borderColor: c.border,
      }}
      className="rounded-2xl border shadow-xl overflow-hidden transition-colors duration-300"
    >
      {/* Top Financial Header */}
      <header
        style={{
          background: c.headerBg,
          color: isLightHeader ? c.text : '#F8FAFC',
          borderColor: c.border,
        }}
        className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 flex-wrap">
          <img
            src="./assets/bourse/home.png"
            alt="Bourse"
            className="w-9 h-9 rounded-lg object-cover border border-white/15"
          />
          <div>
            <div
              style={{ fontFamily: theme.fontDisplay }}
              className="font-bold text-base leading-tight"
            >
              DX Watchlist · GARP Quotient
            </div>
            <nav className="flex items-center gap-1.5 mt-1 text-xs">
              {['Portfolios', 'Gave metrics', 'Régime Gave', 'MTT metrics'].map((tab, i) => (
                <span
                  key={tab}
                  className="px-2.5 py-0.5 rounded-md font-medium cursor-pointer transition-colors"
                  style={
                    i === 0
                      ? {
                          background: isLightHeader ? c.accent : 'rgba(255,255,255,0.16)',
                          color: isLightHeader ? '#FFFFFF' : '#FFFFFF',
                        }
                      : {
                          color: isLightHeader ? c.muted : 'rgba(255,255,255,0.68)',
                        }
                  }
                >
                  {tab}
                </span>
              ))}
            </nav>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div
            style={{ fontFamily: theme.fontMono }}
            className="hidden sm:flex items-center gap-2 opacity-80"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>NY 09:42 · PAR 15:42</span>
          </div>
          <span
            className="px-3 py-1.5 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              background: isLightHeader ? c.accentSoft : 'rgba(255,255,255,0.12)',
              color: isLightHeader ? c.accent : '#FFFFFF',
              borderRadius: theme.radius,
            }}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Regression channel
          </span>
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center opacity-80 border"
            style={{ borderColor: isLightHeader ? c.border : 'rgba(255,255,255,0.2)' }}
            title="Lock dashboard"
          >
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>
      </header>

      <div className="p-5 sm:p-6 space-y-5">
        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Tier 4 Candidates (< 0.30)', value: '3 / 6', sub: 'KRKNF · OUST · AEVA' },
            { label: 'Median GARP Q', value: '0.353', sub: 'Tier 3 · Green light' },
            { label: 'Avg TTM Rev Growth', value: '+47.3%', sub: 'SEC EDGAR + Yahoo' },
            { label: 'Last Data Refresh', value: '31 Dec', sub: '02:55 UTC · Automated' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              style={{
                background: c.surface,
                borderColor: c.border,
                borderRadius: theme.radius,
              }}
              className="p-3.5 border shadow-xs"
            >
              <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: c.muted }}>
                {kpi.label}
              </div>
              <div
                style={{ fontFamily: theme.fontMono }}
                className="text-xl font-bold mt-1 tabular-nums"
              >
                {kpi.value}
              </div>
              <div className="text-xs mt-0.5" style={{ color: c.muted }}>
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>

        {/* Main Split: Watchlist Table + Live Regression Channel */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Watchlist Table */}
          <div
            style={{
              background: c.surface,
              borderColor: c.border,
              borderRadius: theme.radius,
            }}
            className="xl:col-span-7 border overflow-hidden shadow-xs flex flex-col"
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap"
              style={{ background: c.surfaceAlt, borderColor: c.border }}
            >
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: c.muted }}>
                DX Watchlist (Click any row to inspect channel)
              </div>
              <button
                type="button"
                style={{
                  background: c.accent,
                  color: mode === 'dark' && theme.id !== 'nordic-ledger' ? '#090C10' : '#FFFFFF',
                  borderRadius: '8px',
                }}
                className="px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add stock
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{ borderColor: c.border, color: c.muted }}
                  >
                    <th className="py-2.5 px-4 font-semibold">Ticker</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Price</th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => setSortBy('ps')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                      >
                        P/S <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => setSortBy('ttmGrowth')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                      >
                        TTM Gr. <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">
                      <button
                        type="button"
                        onClick={() => setSortBy('garpQ')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                      >
                        GARP Q <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4 font-semibold">Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: c.border }}>
                  {sortedRows.map((row) => {
                    const isSelected = row.ticker === activeStock.ticker;
                    return (
                      <tr
                        key={row.ticker}
                        onClick={() => setSelectedTicker(row.ticker)}
                        className="cursor-pointer transition-colors"
                        style={{
                          background: isSelected ? c.accentSoft : 'transparent',
                          borderColor: c.border,
                        }}
                      >
                        <td className="py-2.5 px-4">
                          <div style={{ fontFamily: theme.fontMono }} className="font-bold text-sm">
                            {row.ticker}
                          </div>
                          <div className="text-xs truncate max-w-[140px]" style={{ color: c.muted }}>
                            {row.company}
                          </div>
                        </td>
                        <td
                          style={{ fontFamily: theme.fontMono }}
                          className="py-2.5 px-3 text-right tabular-nums text-xs"
                        >
                          ${row.price.toFixed(2)}
                        </td>
                        <td
                          style={{ fontFamily: theme.fontMono }}
                          className="py-2.5 px-3 text-right tabular-nums text-xs"
                        >
                          {row.ps.toFixed(1)}×
                        </td>
                        <td
                          style={{ fontFamily: theme.fontMono }}
                          className="py-2.5 px-3 text-right tabular-nums text-xs font-semibold"
                        >
                          +{row.ttmGrowth.toFixed(1)}%
                        </td>
                        <td
                          style={{ fontFamily: theme.fontMono }}
                          className="py-2.5 px-3 text-right tabular-nums font-bold text-sm"
                        >
                          {row.garpQ.toFixed(3)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
                            style={tierStyle(row.tier)}
                          >
                            T{row.tier}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Chart.js Regression Channel Preview */}
          <div
            style={{
              background: c.surface,
              borderColor: c.border,
              borderRadius: theme.radius,
            }}
            className="xl:col-span-5 border p-4 shadow-xs flex flex-col justify-between gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span style={{ fontFamily: theme.fontMono }} className="font-bold text-base">
                    {activeStock.ticker}
                  </span>
                  <span className="text-xs" style={{ color: c.muted }}>
                    Regression Channel (Log)
                  </span>
                </div>
                <div className="text-xs" style={{ color: c.muted }}>
                  {activeStock.company}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {(['3Y', '5Y', '10Y'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    style={{
                      fontFamily: theme.fontMono,
                      background: period === p ? c.accent : c.surfaceAlt,
                      color:
                        period === p
                          ? mode === 'dark' && theme.id !== 'nordic-ledger'
                            ? '#090C10'
                            : '#FFFFFF'
                          : c.muted,
                    }}
                    className="px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-52 w-full relative">
              <canvas ref={canvasRef} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: c.border }}>
              <div style={{ fontFamily: theme.fontMono }} className="flex flex-wrap gap-3 tabular-nums">
                <span>
                  Trend: <strong>+{activeStock.cagr.toFixed(1)}%/yr</strong>
                </span>
                <span>
                  1σ: <strong>±24%</strong>
                </span>
                <span>
                  Now:{' '}
                  <strong style={{ color: activeStock.sigma > 0 ? c.tier2Text : c.tier4Text }}>
                    {activeStock.sigma > 0 ? `+${activeStock.sigma.toFixed(2)}σ` : `${activeStock.sigma.toFixed(2)}σ`}
                  </strong>
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none" style={{ color: c.muted }}>
                <input
                  type="checkbox"
                  checked={includeDiv}
                  onChange={(e) => setIncludeDiv(e.target.checked)}
                  className="accent-current"
                />
                <span>Include dividends</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
