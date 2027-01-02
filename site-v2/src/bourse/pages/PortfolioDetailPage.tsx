import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import {
  TIER_NAMES,
  formatMoney,
  fx,
  isNum,
  pct,
  spct,
} from '../components/RegressionChannelChart';
import { ManageStockModal, type ManageModalMode } from '../components/ManageStockModal';
import type { PortfolioData, StockEntry } from '../lib/types';

type SortKey =
  | 'ticker'
  | 'price'
  | 'market_cap'
  | 'ps'
  | 'ttm_growth'
  | 'garp_q'
  | 'tier'
  | 'sigma';

type TierFilter = 'all' | 4 | 3 | 2 | 1;

function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

function axisTicks(max: number, n = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push((max * i) / n);
  return out;
}

function stockSigma(r: StockEntry): number | null {
  const z = r.price_trend?.fits?.max?.z;
  return isNum(z) ? z : null;
}

function tierBadgeClass(tier: number | null | undefined): string {
  if (tier === 4) return 'b-tier-4';
  if (tier === 3) return 'b-tier-3';
  if (tier === 2) return 'b-tier-2';
  if (tier === 1) return 'b-tier-1';
  return '';
}

const TIER_DOT_COLORS: Record<number, string> = {
  4: '#059669',
  3: '#2563EB',
  2: '#D97706',
  1: '#DC2626',
};

// ---------- Interactive Scatter Chart (P/S vs TTM Growth with Tier Bands) ----------

function GarpScatterChart({
  stocks,
  portfolioId,
  isDark,
}: {
  stocks: StockEntry[];
  portfolioId: string;
  isDark: boolean;
}) {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<StockEntry | null>(null);

  if (!stocks.length) {
    return (
      <p className="text-xs py-6 text-center" style={{ color: 'var(--b-muted)' }}>
        No scorable stocks to plot.
      </p>
    );
  }

  const W = 560;
  const H = 330;
  const m = { l: 44, r: 16, t: 14, b: 38 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;

  const gs = stocks.map((r) => (r.ttm_growth || 0) * 100).sort((a, b) => a - b);
  const med = gs[Math.floor(gs.length / 2)] || 20;
  const inRange = gs.filter((g) => g <= Math.max(100, 6 * med));
  const gMax = niceMax(Math.max(...(inRange.length ? inRange : gs)) * 1.1);
  const pMax = niceMax(Math.max(...stocks.map((r) => r.ps || 0)) * 1.15);

  const X = (g: number) => m.l + (g / gMax) * iw;
  const Y = (p: number) => m.t + ih - (p / pMax) * ih;

  const bandColors = isDark
    ? {
        b4: 'rgba(16, 185, 129, 0.12)',
        b3: 'rgba(96, 165, 250, 0.12)',
        b2: 'rgba(251, 191, 36, 0.10)',
        b1: 'rgba(248, 113, 113, 0.08)',
        grid: 'rgba(243, 244, 246, 0.08)',
        axis: 'rgba(243, 244, 246, 0.22)',
        text: '#9CA3AF',
        lbl: '#F3F4F6',
        surface: '#181B22',
      }
    : {
        b4: 'rgba(5, 150, 105, 0.08)',
        b3: 'rgba(37, 99, 235, 0.08)',
        b2: 'rgba(217, 119, 6, 0.09)',
        b1: 'rgba(220, 38, 38, 0.05)',
        grid: 'rgba(17, 24, 39, 0.07)',
        axis: 'rgba(17, 24, 39, 0.22)',
        text: '#64748B',
        lbl: '#111827',
        surface: '#FFFFFF',
      };

  const polyPoints = (q1: number, q2: number) =>
    [
      [0, 0],
      [gMax, q1 * gMax],
      [gMax, q2 * gMax],
    ]
      .map(([g, p]) => `${X(g)},${Y(p)}`)
      .join(' ');

  // Greedy label placement matching Bourse/assets/app.js
  const pts = stocks.map((r) => {
    const g = (r.ttm_growth || 0) * 100;
    const clipped = g > gMax;
    return {
      r,
      cx: X(Math.min(g, gMax)),
      cy: Y(Math.min(r.ps || 0, pMax)),
      label: clipped ? `${r.ticker} ${g.toFixed(0)}% ›` : r.ticker,
      lx: null as number | null,
      ly: null as number | null,
      la: 'start' as 'start' | 'end' | 'middle',
    };
  });

  const placed = pts.map((p) => ({
    x1: p.cx - 7,
    y1: p.cy - 7,
    x2: p.cx + 7,
    y2: p.cy + 7,
  }));
  const hits = (b: { x1: number; y1: number; x2: number; y2: number }) =>
    placed.some((o) => b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1);

  pts
    .slice()
    .sort((a, b) => a.cy - b.cy)
    .forEach((p) => {
      const w = p.label.length * 6.5;
      const h = 12;
      const opts: { x: number; y: number; a: 'start' | 'end' | 'middle' }[] = [
        { x: p.cx + 9, y: p.cy + 4, a: 'start' },
        { x: p.cx - 9, y: p.cy + 4, a: 'end' },
        { x: p.cx, y: p.cy - 10, a: 'middle' },
        { x: p.cx, y: p.cy + 18, a: 'middle' },
        { x: p.cx - 8, y: p.cy - 9, a: 'end' },
        { x: p.cx + 8, y: p.cy - 9, a: 'start' },
      ];
      for (const o of opts) {
        const x1 = o.a === 'start' ? o.x : o.a === 'end' ? o.x - w : o.x - w / 2;
        const box = { x1, y1: o.y - h + 2, x2: x1 + w, y2: o.y + 2 };
        if (box.x1 < m.l || box.x2 > W - 2 || box.y1 < 0 || box.y2 > m.t + ih) continue;
        if (!hits(box)) {
          placed.push(box);
          p.lx = o.x;
          p.ly = o.y;
          p.la = o.a;
          break;
        }
      }
    });

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Scatter of P/S against TTM revenue growth with GARP tier bands"
      >
        <defs>
          <clipPath id={`scatter-clip-${portfolioId}`}>
            <rect x={m.l} y={m.t} width={iw} height={ih} />
          </clipPath>
        </defs>

        <g clipPath={`url(#scatter-clip-${portfolioId})`}>
          <polygon points={polyPoints(0, 0.3)} fill={bandColors.b4} />
          <polygon points={polyPoints(0.3, 0.5)} fill={bandColors.b3} />
          <polygon points={polyPoints(0.5, 1.0)} fill={bandColors.b2} />
          <polygon points={polyPoints(1.0, 1e6)} fill={bandColors.b1} />
        </g>

        {axisTicks(pMax).map((p) => (
          <g key={`y-${p}`}>
            <line x1={m.l} x2={m.l + iw} y1={Y(p)} y2={Y(p)} stroke={bandColors.grid} strokeWidth={1} />
            <text
              x={m.l - 6}
              y={Y(p) + 4}
              textAnchor="end"
              fill={bandColors.text}
              fontSize={10.5}
              fontFamily="'JetBrains Mono', monospace"
            >
              {p.toFixed(p < 10 && pMax <= 10 ? 1 : 0)}
            </text>
          </g>
        ))}

        {axisTicks(gMax).map((g) => (
          <text
            key={`x-${g}`}
            x={X(g)}
            y={m.t + ih + 16}
            textAnchor="middle"
            fill={bandColors.text}
            fontSize={10.5}
            fontFamily="'JetBrains Mono', monospace"
          >
            {g.toFixed(0)}%
          </text>
        ))}

        {[0.3, 0.5, 1.0].map((q) => {
          const g2 = Math.min(gMax, pMax / q);
          return (
            <g key={`q-${q}`}>
              <line
                x1={X(0)}
                y1={Y(0)}
                x2={X(g2)}
                y2={Y(q * g2)}
                stroke={bandColors.text}
                strokeWidth={1}
                strokeDasharray="4 3"
                clipPath={`url(#scatter-clip-${portfolioId})`}
              />
              <text
                x={X(g2) - 4}
                y={Y(q * g2) + (g2 < gMax ? 12 : -4)}
                textAnchor="end"
                fill={bandColors.text}
                fontSize={10}
                fontFamily="'JetBrains Mono', monospace"
              >
                Q {q}
              </text>
            </g>
          );
        })}

        <line x1={m.l} x2={m.l + iw} y1={m.t + ih} y2={m.t + ih} stroke={bandColors.axis} strokeWidth={1} />
        <text x={m.l + iw / 2} y={H - 4} textAnchor="middle" fill={bandColors.text} fontSize={11}>
          TTM revenue growth
        </text>
        <text
          x={12}
          y={m.t + ih / 2}
          transform={`rotate(-90 12 ${m.t + ih / 2})`}
          textAnchor="middle"
          fill={bandColors.text}
          fontSize={11}
        >
          P/S
        </text>

        {pts.map((p) => {
          const color = TIER_DOT_COLORS[p.r.tier || 1] || '#64748B';
          const isHov = hovered?.ticker === p.r.ticker;
          return (
            <g
              key={p.r.ticker}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(p.r)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => navigate(`/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(p.r.ticker)}`)}
            >
              <circle
                cx={p.cx}
                cy={p.cy}
                r={isHov ? 7.5 : 5.8}
                fill={color}
                stroke={bandColors.surface}
                strokeWidth={2}
              />
              {p.lx != null && p.ly != null && (
                <text
                  x={p.lx}
                  y={p.ly}
                  textAnchor={p.la}
                  fill={bandColors.lbl}
                  fontSize={10.5}
                  fontWeight={600}
                  fontFamily="'JetBrains Mono', monospace"
                >
                  {p.label}
                </text>
              )}
              <circle cx={p.cx} cy={p.cy} r={12} fill="transparent" />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="mt-2 px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
        >
          <span>
            <strong className="font-mono-num">{hovered.ticker}</strong> · {hovered.company}
          </span>
          <span className="font-mono-num" style={{ color: 'var(--b-muted)' }}>
            Q <strong style={{ color: 'var(--b-text)' }}>{fx(hovered.garp_q, 3)}</strong> · P/S{' '}
            {fx(hovered.ps)} · Growth {pct(hovered.ttm_growth)}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------- Horizontal GARP Quotient Bar Chart ----------

function GarpBarsChart({
  stocks,
  portfolioId,
  isDark,
}: {
  stocks: StockEntry[];
  portfolioId: string;
  isDark: boolean;
}) {
  const navigate = useNavigate();
  const rows = useMemo(
    () => stocks.slice().sort((a, b) => (a.garp_q ?? Infinity) - (b.garp_q ?? Infinity)),
    [stocks]
  );

  if (!rows.length) {
    return (
      <p className="text-xs py-6 text-center" style={{ color: 'var(--b-muted)' }}>
        No scorable stocks.
      </p>
    );
  }

  const rowH = 24;
  const gap = 3;
  const m = { l: 58, r: 48, t: 8, b: 26 };
  const W = 560;
  const ih = rows.length * (rowH + gap);
  const H = ih + m.t + m.b;
  const iw = W - m.l - m.r;
  const qMax = niceMax(Math.max(1.1, ...rows.map((r) => r.garp_q || 0)) * 1.05);
  const X = (q: number) => m.l + (q / qMax) * iw;

  const gridStroke = isDark ? 'rgba(243, 244, 246, 0.08)' : 'rgba(17, 24, 39, 0.07)';
  const axisStroke = isDark ? 'rgba(243, 244, 246, 0.22)' : 'rgba(17, 24, 39, 0.22)';
  const textFill = isDark ? '#9CA3AF' : '#64748B';
  const lblFill = isDark ? '#F3F4F6' : '#111827';

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto block"
      role="img"
      aria-label="GARP Quotient by ticker"
    >
      {axisTicks(qMax).map((q) => (
        <g key={`bq-${q}`}>
          <line x1={X(q)} x2={X(q)} y1={m.t} y2={m.t + ih} stroke={gridStroke} strokeWidth={1} />
          <text
            x={X(q)}
            y={m.t + ih + 16}
            textAnchor="middle"
            fill={textFill}
            fontSize={10.5}
            fontFamily="'JetBrains Mono', monospace"
          >
            {q.toFixed(qMax <= 2 ? 2 : 1)}
          </text>
        </g>
      ))}

      {rows.map((r, i) => {
        const y = m.t + i * (rowH + gap) + 3;
        const h = rowH - 6;
        const qVal = r.garp_q || 0;
        const w = Math.max(2, X(qVal) - X(0));
        const fill = TIER_DOT_COLORS[r.tier || 1] || '#64748B';
        return (
          <g
            key={r.ticker}
            className="cursor-pointer hover:opacity-85"
            onClick={() => navigate(`/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(r.ticker)}`)}
          >
            <rect x={X(0)} y={y} width={w} height={h} rx={4} fill={fill} />
            <text
              x={m.l - 8}
              y={y + h / 2 + 4}
              textAnchor="end"
              fill={lblFill}
              fontSize={11}
              fontWeight={600}
              fontFamily="'JetBrains Mono', monospace"
            >
              {r.ticker}
            </text>
            <text
              x={X(qVal) + 6}
              y={y + h / 2 + 4}
              fill={textFill}
              fontSize={10.5}
              fontFamily="'JetBrains Mono', monospace"
            >
              {qVal.toFixed(3)}
            </text>
            <rect x={0} y={y - 3} width={W} height={rowH} fill="transparent" />
          </g>
        );
      })}

      {[0.3, 0.5, 1.0].map(
        (q) =>
          q <= qMax && (
            <line
              key={`bound-${q}`}
              x1={X(q)}
              x2={X(q)}
              y1={m.t - 4}
              y2={m.t + ih}
              stroke={textFill}
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          )
      )}
      <line x1={X(0)} x2={X(0)} y1={m.t} y2={m.t + ih} stroke={axisStroke} strokeWidth={1} />
    </svg>
  );
}

// ---------- Main PortfolioDetailPage ----------

export function PortfolioDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { manifest, getPortfolio, colorMode, setPageTitle } = useBourse();

  const portfolioId = (id || manifest?.portfolios?.[0]?.id || 'dx').toLowerCase();

  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('garp_q');
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  // Collapsible sections
  const [showNotScorable, setShowNotScorable] = useState(true);
  const [showRemoved, setShowRemoved] = useState(false);

  // Manage stock modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ManageModalMode>('add');
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);
  const [commitBanner, setCommitBanner] = useState<{ what: string; actionsUrl: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getPortfolio(portfolioId)
      .then((data) => {
        if (!active) return;
        setPortfolio(data);
        setPageTitle(`${data.name || portfolioId.toUpperCase()} · Bourse`);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Failed to load portfolio.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [portfolioId, getPortfolio, setPageTitle]);

  const allTickers = portfolio?.tickers ?? [];

  const { activeScorable, notScorable, removedList } = useMemo(() => {
    const active: StockEntry[] = [];
    const unscorable: StockEntry[] = [];
    const removed: StockEntry[] = [];
    for (const r of allTickers) {
      if (r.status === 'removed') removed.push(r);
      else if (r.scorable && isNum(r.garp_q)) active.push(r);
      else unscorable.push(r);
    }
    return { activeScorable: active, notScorable: unscorable, removedList: removed };
  }, [allTickers]);

  // KPI calculations
  const kpis = useMemo(() => {
    const t4 = activeScorable.filter((r) => r.tier === 4).length;
    const qs = activeScorable
      .map((r) => r.garp_q!)
      .filter(isNum)
      .sort((a, b) => a - b);
    const medianQ = qs.length
      ? qs.length % 2 === 1
        ? qs[Math.floor(qs.length / 2)]
        : (qs[qs.length / 2 - 1] + qs[qs.length / 2]) / 2
      : null;
    const growths = activeScorable.map((r) => r.ttm_growth).filter(isNum);
    const avgGrowth = growths.length
      ? growths.reduce((acc, g) => acc + g, 0) / growths.length
      : null;
    return {
      activeCount: activeScorable.length,
      totalTracked: activeScorable.length + notScorable.length,
      t4Count: t4,
      medianQ,
      avgGrowth,
    };
  }, [activeScorable, notScorable.length]);

  const tierCounts = useMemo(() => {
    const c = { 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of activeScorable) {
      if (r.tier === 4) c[4]++;
      else if (r.tier === 3) c[3]++;
      else if (r.tier === 2) c[2]++;
      else if (r.tier === 1) c[1]++;
    }
    return c;
  }, [activeScorable]);

  // Filtered and sorted table rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeScorable.filter((r) => {
      if (tierFilter !== 'all' && r.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        r.ticker.toLowerCase().includes(q) ||
        (r.company || '').toLowerCase().includes(q) ||
        (r.sector || '').toLowerCase().includes(q) ||
        (r.industry || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    });

    const getVal = (r: StockEntry, k: SortKey): string | number | null => {
      if (k === 'ticker') return r.ticker;
      if (k === 'sigma') return stockSigma(r);
      return r[k] ?? null;
    };

    return list.sort((a, b) => {
      const av = getVal(a, sortKey);
      const bv = getVal(b, sortKey);
      if (typeof av === 'string' || typeof bv === 'string') {
        return sortDir * String(av || '').localeCompare(String(bv || ''));
      }
      const an = isNum(av) ? av : Infinity;
      const bn = isNum(bv) ? bv : Infinity;
      return sortDir * (an - bn);
    });
  }, [activeScorable, searchQuery, tierFilter, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      // Natural default directions: descending for growth/market_cap/tier, ascending for garp_q/ps/ticker
      setSortDir(key === 'ttm_growth' || key === 'market_cap' || key === 'tier' ? -1 : 1);
    }
  };

  const openAddModal = () => {
    setRemoveTarget(null);
    setModalMode('add');
    setModalOpen(true);
  };

  const openSetupModal = () => {
    setRemoveTarget(null);
    setModalMode('setup');
    setModalOpen(true);
  };

  const openRemoveModal = (ticker: string) => {
    setRemoveTarget(ticker);
    setModalMode('remove');
    setModalOpen(true);
  };

  const staleTickers = allTickers.filter((r) => r.stale).map((r) => r.ticker);
  const pfName = portfolio?.name || portfolioId.toUpperCase();

  if (loading && !portfolio) {
    return (
      <div className="space-y-4">
        <div className="b-card p-6 h-28 animate-pulse" />
        <div className="b-card p-6 h-96 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="b-card p-6 space-y-3"
        style={{ background: 'var(--b-tier1-bg)', color: 'var(--b-tier1-text)' }}
      >
        <h2 className="font-bold">Could not load portfolio &ldquo;{portfolioId}&rdquo;</h2>
        <p className="text-sm">{error}</p>
        <Link to="/" className="inline-block text-xs font-semibold underline">
          ← Back to Portfolios
        </Link>
      </div>
    );
  }

  const sortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 1 ? (
      <ArrowUp className="w-3 h-3 inline ml-0.5" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-0.5" />
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Bar: Portfolio Switcher Tabs + Title + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{pfName}</h1>
          {manifest && manifest.portfolios.length > 1 && (
            <nav className="inline-flex items-center gap-1 p-1 rounded-xl border" style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }} aria-label="Switch portfolio">
              {manifest.portfolios.map((p) => {
                const isCurrent = p.id.toLowerCase() === portfolioId;
                return (
                  <Link
                    key={p.id}
                    to={`/portfolio/${encodeURIComponent(p.id)}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    className="px-3 py-1 rounded-lg text-xs font-semibold transition-colors"
                    style={{
                      background: isCurrent ? 'var(--b-accent)' : 'transparent',
                      color: isCurrent ? '#FFFFFF' : 'var(--b-muted)',
                    }}
                  >
                    {p.name}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openSetupModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
            style={{
              background: 'var(--b-surface)',
              borderColor: 'var(--b-border)',
              color: 'var(--b-muted)',
            }}
            title="Configure encrypted GitHub token"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Saving setup</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ background: 'var(--b-accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add stock
          </button>
        </div>
      </div>

      {/* Warning Banners (Stale / SEC fallback / Pending GitHub Commit) */}
      {(staleTickers.length > 0 || portfolio?.sec_used === false) && (
        <div
          className="flex items-start gap-2.5 px-4 py-3 rounded-xl text-xs leading-relaxed"
          style={{ background: 'var(--b-tier2-bg)', color: 'var(--b-tier2-text)' }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {staleTickers.length > 0 && (
              <p>Stale data (last fetch failed): {staleTickers.join(', ')}.</p>
            )}
            {portfolio?.sec_used === false && (
              <p>
                SEC EDGAR was not used in the last run: TTM growth may fall back to the last fiscal
                year for some names instead of a true trailing figure.
              </p>
            )}
          </div>
        </div>
      )}

      {commitBanner && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs"
          style={{
            background: 'var(--b-tier4-bg)',
            borderColor: 'var(--b-border)',
            color: 'var(--b-tier4-text)',
          }}
        >
          <span>
            <strong>{commitBanner.what}</strong> Committed to GitHub. The data refresh workflow
            typically updates the dashboard in 2–4 minutes.
          </span>
          <a
            href={commitBanner.actionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            Follow on GitHub Actions
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {/* Top KPI Summary Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="b-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
            Active Scorable
          </div>
          <div className="text-2xl font-bold font-mono-num mt-1">{kpis.activeCount}</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--b-muted)' }}>
            {kpis.totalTracked} tracked total
          </div>
        </div>

        <div className="b-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
            Tier 4 (&lt; 0.3)
          </div>
          <div
            className="text-2xl font-bold font-mono-num mt-1"
            style={{ color: 'var(--b-tier4-text)' }}
          >
            {kpis.t4Count}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--b-muted)' }}>
            Extremely promising
          </div>
        </div>

        <div className="b-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
            Median GARP Q
          </div>
          <div className="text-2xl font-bold font-mono-num mt-1">{fx(kpis.medianQ, 3)}</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--b-muted)' }}>
            Lower is cheaper
          </div>
        </div>

        <div className="b-card p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
            Avg TTM Growth
          </div>
          <div className="text-2xl font-bold font-mono-num mt-1">{pct(kpis.avgGrowth, 1)}</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--b-muted)' }}>
            Across scorable names
          </div>
        </div>

        <div className="b-card p-4 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
            Last Generated
          </div>
          <div className="text-sm font-bold font-mono-num mt-2">
            {portfolio?.generated_at || 'n/a'}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--b-muted)' }}>
            Yahoo + SEC EDGAR
          </div>
        </div>
      </section>

      {/* Main Watchlist Table Card */}
      <section className="b-card overflow-hidden">
        {/* Search + Tier Filter Toolbar */}
        <div
          className="p-4 flex flex-wrap items-center justify-between gap-3 border-b"
          style={{ borderBottomColor: 'var(--b-border)' }}
        >
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--b-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter ticker, company, sector…"
              aria-label="Filter watchlist"
              className="w-full pl-9 pr-8 py-1.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
                color: 'var(--b-text)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--b-muted)' }}
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tier">
            {(
              [
                { k: 'all', label: `All (${activeScorable.length})`, cls: '' },
                { k: 4, label: `T4 (${tierCounts[4]})`, cls: 'b-tier-4' },
                { k: 3, label: `T3 (${tierCounts[3]})`, cls: 'b-tier-3' },
                { k: 2, label: `T2 (${tierCounts[2]})`, cls: 'b-tier-2' },
                { k: 1, label: `T1 (${tierCounts[1]})`, cls: 'b-tier-1' },
              ] as const
            ).map((pill) => {
              const active = tierFilter === pill.k;
              return (
                <button
                  key={String(pill.k)}
                  type="button"
                  onClick={() => setTierFilter(pill.k)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold font-mono-num transition-all cursor-pointer border ${
                    active && pill.cls ? pill.cls : ''
                  }`}
                  style={{
                    background: active
                      ? pill.cls
                        ? undefined
                        : 'var(--b-accent)'
                      : 'var(--b-surface-alt)',
                    color: active
                      ? pill.cls
                        ? undefined
                        : '#FFFFFF'
                      : 'var(--b-muted)',
                    borderColor: active ? 'transparent' : 'var(--b-border)',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Watchlist Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-[13px] border-collapse">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderBottomColor: 'var(--b-border)',
                  color: 'var(--b-muted)',
                }}
              >
                <th
                  className="py-3 px-4 text-left font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('ticker')}
                >
                  Ticker {sortIcon('ticker')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('price')}
                >
                  Price {sortIcon('price')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('market_cap')}
                >
                  Mkt Cap {sortIcon('market_cap')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('ps')}
                >
                  P/S {sortIcon('ps')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('ttm_growth')}
                >
                  TTM Growth {sortIcon('ttm_growth')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('garp_q')}
                >
                  GARP Q {sortIcon('garp_q')}
                </th>
                <th
                  className="py-3 px-3 text-left font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('tier')}
                >
                  Tier {sortIcon('tier')}
                </th>
                <th
                  className="py-3 px-3 text-right font-semibold cursor-pointer select-none whitespace-nowrap"
                  onClick={() => handleSort('sigma')}
                  title="Current distance from long-term log-regression trend line in standard deviations"
                >
                  σ Dist {sortIcon('sigma')}
                </th>
                <th className="py-3 px-3 text-left font-semibold min-w-[180px]">Notes</th>
                <th className="py-3 px-2 w-9" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-10 text-center text-sm"
                    style={{ color: 'var(--b-muted)' }}
                  >
                    No matching scorable stocks.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const z = stockSigma(r);
                  const warnFlags = (r.flags || []).filter((f) => f.level === 'warn').length;
                  const yoy = r.yoy_5y || [];
                  return (
                    <tr
                      key={r.ticker}
                      onClick={() =>
                        navigate(
                          `/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(r.ticker)}`
                        )
                      }
                      className="border-b last:border-b-0 cursor-pointer transition-colors hover:bg-blue-500/[0.04]"
                      style={{ borderBottomColor: 'var(--b-border)' }}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(r.ticker)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono-num font-bold hover:underline"
                            style={{ color: 'var(--b-text)' }}
                          >
                            {r.ticker}
                          </Link>
                          {r.stale && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                              style={{ background: 'var(--b-tier1-bg)', color: 'var(--b-tier1-text)' }}
                            >
                              stale
                            </span>
                          )}
                        </div>
                        <div className="text-xs truncate max-w-[200px]" style={{ color: 'var(--b-muted)' }}>
                          {r.company}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                        <div>{fx(r.price)}</div>
                        {r.price_date && (
                          <div className="text-[10.5px]" style={{ color: 'var(--b-muted)' }}>
                            {r.price_date}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                        {formatMoney(r.market_cap, r.currency)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                        {fx(r.ps)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                        <div className="font-semibold">{pct(r.ttm_growth)}</div>
                        {yoy.length > 0 && (
                          <div className="flex justify-end gap-0.5 mt-0.5">
                            {yoy.slice(-3).map((y) => (
                              <span
                                key={y.end}
                                title={`${y.fy} (${y.end}): ${spct(y.yoy, 1)}`}
                                className="px-1 rounded text-[10px]"
                                style={{
                                  background:
                                    y.yoy < 0 ? 'var(--b-tier1-bg)' : 'var(--b-accent-soft)',
                                  color: y.yoy < 0 ? 'var(--b-tier1-text)' : 'var(--b-muted)',
                                }}
                              >
                                {spct(y.yoy, 0)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num font-bold whitespace-nowrap">
                        {fx(r.garp_q, 3)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {r.tier && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${tierBadgeClass(r.tier)}`}
                          >
                            T{r.tier} {TIER_NAMES[r.tier]}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-num whitespace-nowrap">
                        {z != null ? (
                          <span
                            className="font-semibold"
                            style={{
                              color:
                                z <= -1
                                  ? 'var(--b-tier4-text)'
                                  : z >= 1.5
                                    ? 'var(--b-tier1-text)'
                                    : 'var(--b-text)',
                            }}
                          >
                            {z >= 0 ? '+' : ''}
                            {z.toFixed(2)}σ
                          </span>
                        ) : (
                          <span style={{ color: 'var(--b-muted)' }}>n/a</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-xs line-clamp-2 max-w-[260px]" style={{ color: 'var(--b-muted)' }}>
                          {r.notes || '—'}
                        </div>
                        {warnFlags > 0 && (
                          <span
                            className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold"
                            style={{ background: 'var(--b-tier2-bg)', color: 'var(--b-tier2-text)' }}
                          >
                            ⚠ {warnFlags} flag{warnFlags > 1 ? 's' : ''}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openRemoveModal(r.ticker);
                          }}
                          title={`Remove ${r.ticker} from ${pfName}`}
                          aria-label={`Remove ${r.ticker}`}
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                          style={{ color: 'var(--b-muted)' }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Scatter & GARP Q Overview Charts */}
      {activeScorable.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="b-card p-5 space-y-2">
            <h2 className="text-sm font-bold tracking-tight">Where each name sits</h2>
            <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
              P/S vs TTM revenue growth with GARP tier bands. Further right and lower = cheaper per
              unit of growth. Click any dot to open the stock.
            </p>
            <GarpScatterChart
              stocks={activeScorable}
              portfolioId={portfolioId}
              isDark={colorMode === 'dark'}
            />
          </div>

          <div className="b-card p-5 space-y-2">
            <h2 className="text-sm font-bold tracking-tight">GARP Quotient by ticker</h2>
            <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Dashed vertical lines mark tier boundaries at Q = 0.3, 0.5, and 1.0.
            </p>
            <GarpBarsChart
              stocks={activeScorable}
              portfolioId={portfolioId}
              isDark={colorMode === 'dark'}
            />
          </div>
        </section>
      )}

      {/* Not Scorable Section */}
      {notScorable.length > 0 && (
        <section className="b-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowNotScorable((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              {showNotScorable ? (
                <ChevronDown className="w-4 h-4" style={{ color: 'var(--b-muted)' }} />
              ) : (
                <ChevronRight className="w-4 h-4" style={{ color: 'var(--b-muted)' }} />
              )}
              <h2 className="text-sm font-bold">Not scorable</h2>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono-num font-semibold"
                style={{ background: 'var(--b-surface-alt)', color: 'var(--b-muted)' }}
              >
                {notScorable.length}
              </span>
            </div>
            <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Zero/negative revenue, crypto, or options
            </span>
          </button>

          {showNotScorable && (
            <div className="overflow-x-auto border-t" style={{ borderTopColor: 'var(--b-border)' }}>
              <table className="w-full text-xs sm:text-[13px] border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderBottomColor: 'var(--b-border)',
                      color: 'var(--b-muted)',
                    }}
                  >
                    <th className="py-2.5 px-4 text-left font-semibold">Ticker</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Company</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Reason</th>
                    <th className="py-2.5 px-3 text-right font-semibold">As of</th>
                    <th className="py-2.5 px-2 w-9" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {notScorable.map((r) => (
                    <tr
                      key={r.ticker}
                      onClick={() =>
                        navigate(
                          `/stock/${encodeURIComponent(portfolioId)}/${encodeURIComponent(r.ticker)}`
                        )
                      }
                      className="border-b last:border-b-0 cursor-pointer hover:bg-blue-500/[0.04]"
                      style={{ borderBottomColor: 'var(--b-border)' }}
                    >
                      <td className="py-2.5 px-4 font-mono-num font-bold">
                        {r.ticker}
                        {r.kind && (
                          <span
                            className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-normal uppercase"
                            style={{ background: 'var(--b-surface-alt)', color: 'var(--b-muted)' }}
                          >
                            {r.kind}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">{r.company}</td>
                      <td className="py-2.5 px-3" style={{ color: 'var(--b-muted)' }}>
                        {r.unscorable_reason || 'Not scorable'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num" style={{ color: 'var(--b-muted)' }}>
                        {r.as_of || r.price_date || '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openRemoveModal(r.ticker);
                          }}
                          title={`Remove ${r.ticker}`}
                          aria-label={`Remove ${r.ticker}`}
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                          style={{ color: 'var(--b-muted)' }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Removed Section */}
      {removedList.length > 0 && (
        <section className="b-card overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRemoved((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              {showRemoved ? (
                <ChevronDown className="w-4 h-4" style={{ color: 'var(--b-muted)' }} />
              ) : (
                <ChevronRight className="w-4 h-4" style={{ color: 'var(--b-muted)' }} />
              )}
              <h2 className="text-sm font-bold">Removed</h2>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono-num font-semibold"
                style={{ background: 'var(--b-surface-alt)', color: 'var(--b-muted)' }}
              >
                {removedList.length}
              </span>
            </div>
            <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Kept for history
            </span>
          </button>

          {showRemoved && (
            <div className="overflow-x-auto border-t" style={{ borderTopColor: 'var(--b-border)' }}>
              <table className="w-full text-xs sm:text-[13px] border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{
                      background: 'var(--b-surface-alt)',
                      borderBottomColor: 'var(--b-border)',
                      color: 'var(--b-muted)',
                    }}
                  >
                    <th className="py-2.5 px-4 text-left font-semibold">Ticker</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Company</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Removed reason</th>
                  </tr>
                </thead>
                <tbody>
                  {removedList.map((r) => (
                    <tr
                      key={r.ticker}
                      className="border-b last:border-b-0"
                      style={{ borderBottomColor: 'var(--b-border)' }}
                    >
                      <td className="py-2.5 px-4 font-mono-num font-semibold">{r.ticker}</td>
                      <td className="py-2.5 px-3">{r.company}</td>
                      <td className="py-2.5 px-3" style={{ color: 'var(--b-muted)' }}>
                        {r.removed_reason || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Known Limits Note */}
      <section className="b-card p-5 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--b-muted)' }}>
          Known limits of the GARP Quotient
        </h2>
        <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
          <li>
            PEG&apos;s &ldquo;under 1.0 is cheap&rdquo; intuition does not transfer: P/S multiples are
            smaller than P/E multiples, so Quotients cluster low by construction. Compare names
            against each other.
          </li>
          <li>
            The Quotient is blind to margins, cash burn, balance sheet, customer concentration, and
            revenue quality.
          </li>
          <li>
            A score several times better than the rest of the list usually means a broken input, not
            a mispriced asset.
          </li>
          <li>
            Not checked automatically: acquisition-driven growth and revenue pulled forward. Read
            the filings and record it in your notes.
          </li>
        </ul>
      </section>

      {/* Manage Stock Modal */}
      <ManageStockModal
        open={modalOpen}
        mode={modalMode}
        portfolioId={portfolioId}
        portfolioName={pfName}
        existingTickers={allTickers.filter((t) => t.status !== 'removed').map((t) => t.ticker)}
        removeTicker={removeTarget}
        onClose={() => setModalOpen(false)}
        onCommitted={(info) => setCommitBanner(info)}
      />
    </div>
  );
}

export default PortfolioDetailPage;
