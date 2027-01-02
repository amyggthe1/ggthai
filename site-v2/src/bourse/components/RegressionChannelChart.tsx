import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  CategoryScale,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  LogarithmicScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type TooltipItem,
} from 'chart.js';
import { Building2, ChevronDown, ChevronUp, ExternalLink, Globe, Users } from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import { loadMtt } from '../lib/dataLoader';
import type {
  FinancialsPanel,
  FinancialsRow,
  FinancialsTtm,
  FitWindowKey,
  MttData,
  MttSeasonalityIndex,
  PriceTrend,
  PriceTrendSeries,
  RegressionFit,
  StockBusiness,
  StockExchange,
} from '../lib/types';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  LogarithmicScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend
);

const YEAR_MS = 365.25 * 864e5;
const SEAS_STORAGE_KEY = 'garpSeasIdx';

const PERIOD_YEARS: Record<FitWindowKey, number | null> = {
  max: null,
  '10y': 10,
  '5y': 5,
  '3y': 3,
};

const PERIOD_LABELS: Record<FitWindowKey, string> = {
  max: 'All',
  '10y': '10Y',
  '5y': '5Y',
  '3y': '3Y',
};

export function isNum(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

export function fx(x: number | null | undefined, digits = 2): string {
  return isNum(x) ? x.toFixed(digits) : 'n/a';
}

export function pct(x: number | null | undefined, digits = 1): string {
  return isNum(x) ? `${(x * 100).toFixed(digits)}%` : 'n/a';
}

export function spct(x: number | null | undefined, digits = 0): string {
  return isNum(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)}%` : 'n/a';
}

export function formatPrice(v: number): string {
  if (!Number.isFinite(v)) return 'n/a';
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  return v.toPrecision(2);
}

export function formatMoney(x: number | null | undefined, ccy?: string | null): string {
  if (!isNum(x)) return 'n/a';
  const a = Math.abs(x);
  const s =
    a >= 1e12
      ? `${(a / 1e12).toFixed(2)}T`
      : a >= 1e9
        ? `${(a / 1e9).toFixed(2)}B`
        : a >= 1e6
          ? `${(a / 1e6).toFixed(1)}M`
          : a.toFixed(0);
  const prefix = ccy && ccy !== 'USD' ? `${ccy} ` : '$';
  return `${x < 0 ? '-' : ''}${prefix}${s}`;
}

export function formatCompactNumber(x: number | null | undefined): string {
  if (!isNum(x)) return 'n/a';
  const a = Math.abs(x);
  const s =
    a >= 1e12
      ? `${(a / 1e12).toFixed(2)}T`
      : a >= 1e9
        ? `${(a / 1e9).toFixed(2)}B`
        : a >= 1e6
          ? `${(a / 1e6).toFixed(1)}M`
          : a.toFixed(0);
  return `${x < 0 ? '-' : ''}${s}`;
}

export const TIER_NAMES: Record<number, string> = {
  1: 'Caution',
  2: 'Good',
  3: 'Great',
  4: 'Extremely promising',
};

export function toUtcMs(dateStr: string): number {
  return Date.parse(`${dateStr}T00:00:00Z`);
}

function formatUtcDate(dateStr: string): string {
  const t = toUtcMs(dateStr);
  if (!Number.isFinite(t)) return dateStr;
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function zoneLabel(z: number | null | undefined): string | null {
  if (!isNum(z)) return null;
  if (z >= 2) return 'Far above trend (beyond +2σ)';
  if (z >= 1) return 'Well above trend (+1σ to +2σ)';
  if (z >= 0) return 'Slightly above trend (0 to +1σ)';
  if (z >= -1) return 'Slightly below trend (0 to -1σ)';
  if (z >= -2) return 'Well below trend (-1σ to -2σ)';
  return 'Far below trend (beyond -2σ)';
}

/**
 * OLS log-price regression matching Bourse/assets/channel.js `fit()`.
 */
export function fitRegression(series: [string, number][]): RegressionFit {
  const t0 = toUtcMs(series[0][0]);
  const xs = series.map(([d]) => (toUtcMs(d) - t0) / YEAR_MS);
  const ys = series.map(([, c]) => Math.log(c));
  const n = xs.length;
  const mx = xs.reduce((acc, v) => acc + v, 0) / n;
  const my = ys.reduce((acc, v) => acc + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    sxx += dx * dx;
    sxy += dx * (ys[i] - my);
  }
  const b = sxx > 0 ? sxy / sxx : 0;
  const a = my - b * mx;
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const resid = ys[i] - (a + b * xs[i]);
    ss += resid * resid;
  }
  const sigma = n > 2 ? Math.sqrt(ss / (n - 2)) : 0;
  const fitEnd = a + b * xs[n - 1];
  const z = sigma > 0 ? (ys[n - 1] - fitEnd) / sigma : null;
  const levels: Record<string, number> = {};
  ([-2, -1, 0, 1, 2] as const).forEach((k) => {
    levels[String(k)] = Math.exp(fitEnd + k * sigma);
  });
  return {
    start: series[0][0],
    end: series[n - 1][0],
    years: xs[n - 1],
    n,
    a,
    b,
    sigma,
    trend_cagr: Math.exp(b) - 1,
    sigma_pct: Math.exp(sigma) - 1,
    z,
    zone: zoneLabel(z),
    levels,
    last_close: series[n - 1][1],
  };
}

/**
 * Builds a complete PriceTrend object from weekly [YYYY-MM-DD, close] pairs
 * (used for Twelve Data live fallback and custom series).
 */
export function buildPriceTrend(
  rawSeries: [string, number][],
  extra?: Partial<PriceTrend>
): PriceTrend | null {
  const series = rawSeries.filter(([, c]) => isNum(c) && c > 0);
  if (series.length < 30) return null;

  const ma: [string, number][] = [];
  const W = 40; // 40 weeks ≈ 200 trading days
  let sum = 0;
  series.forEach(([d, c], i) => {
    sum += c;
    if (i >= W) sum -= series[i - W][1];
    if (i >= W - 1) ma.push([d, sum / W]);
  });

  const tEnd = toUtcMs(series[series.length - 1][0]);
  const fits: Partial<Record<FitWindowKey, RegressionFit>> = {};
  (Object.entries(PERIOD_YEARS) as [FitWindowKey, number | null][]).forEach(([key, yrs]) => {
    let s = series;
    if (yrs) {
      const cutoff = tEnd - yrs * YEAR_MS;
      if (toUtcMs(series[0][0]) > cutoff + 60 * 864e5) return;
      s = series.filter(([d]) => toUtcMs(d) >= cutoff);
    }
    if (s.length >= 26) fits[key] = fitRegression(s);
  });

  const hist = (tEnd - toUtcMs(series[0][0])) / YEAR_MS;
  return {
    weekly: series,
    ma200: ma,
    ma_label: '40-week moving average (≈200-day)',
    fits,
    history_years: Math.round(hist * 10) / 10,
    ...(extra || {}),
  };
}

// ---------- Home market index matching Bourse/assets/channel.js ----------

const YAHOO_MKT: Record<string, string> = {
  NMS: 'IXIC',
  NGM: 'IXIC',
  NCM: 'IXIC',
  NAS: 'IXIC',
  NYQ: 'GSPC',
  NYS: 'GSPC',
  ASE: 'GSPC',
  PCX: 'GSPC',
  BTS: 'GSPC',
  PNK: 'GSPC',
  OQB: 'GSPC',
  OQX: 'GSPC',
  OEM: 'GSPC',
  PAR: 'FCHI',
  GER: 'GDAXI',
  FRA: 'GDAXI',
  STU: 'GDAXI',
  MUN: 'GDAXI',
  BER: 'GDAXI',
  DUS: 'GDAXI',
  HAM: 'GDAXI',
  JPX: 'N225',
  TYO: 'N225',
  OSA: 'N225',
  HKG: 'HSI',
};

const SUFFIX_MKT: Record<string, string> = {
  PA: 'FCHI',
  DE: 'GDAXI',
  F: 'GDAXI',
  BE: 'GDAXI',
  MU: 'GDAXI',
  SG: 'GDAXI',
  DU: 'GDAXI',
  HM: 'GDAXI',
  T: 'N225',
  HK: 'HSI',
};

interface HomeMarketInfo {
  key: string;
  where: string;
  other?: string;
}

function homeMarket(sym?: string | null, exch?: StockExchange | string | null): HomeMarketInfo {
  const s = String(sym || '').toUpperCase();
  if (exch && typeof exch === 'object' && exch.code === 'CCC') {
    return { key: 'WORLD', where: 'crypto', other: 'crypto' };
  }
  if (exch && typeof exch === 'object' && exch.code) {
    const where = exch.name || exch.code;
    const k = YAHOO_MKT[String(exch.code).toUpperCase()];
    return k ? { key: k, where } : { key: 'WORLD', where, other: where };
  }
  const x = String(typeof exch === 'string' ? exch : '').toUpperCase();
  if (x) {
    const rawExch = String(exch);
    if (/NASDAQ|XNAS/.test(x)) return { key: 'IXIC', where: rawExch };
    if (/NYSE|AMEX|OTC|CBOE|BATS|ARCA|XNYS/.test(x)) return { key: 'GSPC', where: rawExch };
    if (/EURONEXT|XPAR|PARIS/.test(x)) return { key: 'FCHI', where: rawExch };
    if (/XETR|XETRA|FSX|XFRA|FRANKFURT|GER/.test(x)) return { key: 'GDAXI', where: rawExch };
    if (/^TSE$|XTKS|TOKYO|JPX/.test(x)) return { key: 'N225', where: rawExch };
    if (/HKEX|XHKG|HONG KONG/.test(x)) return { key: 'HSI', where: rawExch };
    return { key: 'WORLD', where: rawExch, other: rawExch };
  }
  if (/-USD$/.test(s)) return { key: 'WORLD', where: 'crypto', other: 'crypto' };
  const m = s.match(/\.([A-Z]{1,3})$/);
  if (!m) return { key: 'GSPC', where: 'a US exchange' };
  return SUFFIX_MKT[m[1]]
    ? { key: SUFFIX_MKT[m[1]], where: '.' + m[1] }
    : { key: 'WORLD', where: '.' + m[1], other: '.' + m[1] };
}

const indexLevelCache = new WeakMap<MttSeasonalityIndex, [number, number][]>();

function rebuildIndexLevels(s: MttSeasonalityIndex): [number, number][] {
  const cached = indexLevelCache.get(s);
  if (cached) return cached;
  const out: [number, number][] = [];
  let level = 100;
  s.paths.forEach((p, i) => {
    const y = s.first_year + i;
    const t0 = Date.UTC(y, 0, 1);
    if (!p || !p.length) return;
    s.x.forEach((d, j) => {
      if (j < p.length && isNum(p[j])) {
        out.push([t0 + d * 864e5, (level * p[j]) / 100]);
      }
    });
    level = (level * p[p.length - 1]) / 100;
  });
  if (s.current && s.current.path) {
    const t0 = Date.UTC(s.current.year, 0, 1);
    s.current.path.forEach((v, d) => {
      if (isNum(v)) out.push([t0 + d * 864e5, (level * v) / 100]);
    });
  }
  indexLevelCache.set(s, out);
  return out;
}

function levelAt(series: [number, number][], t: number): number | null {
  if (
    !series.length ||
    t < series[0][0] - 7 * 864e5 ||
    t > series[series.length - 1][0] + 10 * 864e5
  ) {
    return null;
  }
  let lo = 0;
  let hi = series.length - 1;
  if (t <= series[0][0]) return series[0][1];
  if (t >= series[hi][0]) return series[hi][1];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] <= t) lo = mid;
    else hi = mid;
  }
  const dt = series[hi][0] - series[lo][0];
  if (dt === 0) return series[lo][1];
  return series[lo][1] + ((series[hi][1] - series[lo][1]) * (t - series[lo][0])) / dt;
}

// ---------- RegressionChannelChart Component ----------

export interface RegressionChannelChartProps {
  priceTrend: PriceTrend | null | undefined;
  ticker?: string;
  currency?: string | null;
  exchange?: StockExchange | string | null;
  title?: string;
  note?: React.ReactNode;
  compact?: boolean;
  showLevelsTable?: boolean;
  onLoadDividends?: () => Promise<PriceTrendSeries | null>;
}

export function RegressionChannelChart({
  priceTrend,
  ticker,
  currency,
  exchange,
  title,
  note,
  compact = false,
  showLevelsTable = false,
  onLoadDividends,
}: RegressionChannelChartProps) {
  const { colorMode } = useBourse();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [includeDividends, setIncludeDividends] = useState(false);
  const [divLoading, setDivLoading] = useState(false);
  const [divError, setDivError] = useState<string | null>(null);
  const [loadedDivSeries, setLoadedDivSeries] = useState<PriceTrendSeries | null>(null);

  const [preset, setPreset] = useState<FitWindowKey | null>('max');
  const [syncFit, setSyncFit] = useState(true);
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(0);

  const home = useMemo(
    () => homeMarket(priceTrend?.symbol || ticker, exchange || priceTrend?.exchange),
    [priceTrend?.symbol, priceTrend?.exchange, ticker, exchange]
  );

  const [showIndex, setShowIndex] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SEAS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [selectedIndexKey, setSelectedIndexKey] = useState<string>(home.key);
  const [mttData, setMttData] = useState<MttData | null>(() => window.MTT || null);
  const [mttLoading, setMttLoading] = useState(false);
  const [mttError, setMttError] = useState<string | null>(null);

  // Reset state whenever the underlying priceTrend changes
  useEffect(() => {
    setIncludeDividends(false);
    setDivLoading(false);
    setDivError(null);
    setLoadedDivSeries(null);
    setPreset('max');
    setSyncFit(true);
    const len = priceTrend?.weekly?.length ?? 0;
    setRangeStart(0);
    setRangeEnd(Math.max(0, len - 1));
    setSelectedIndexKey(home.key);
  }, [priceTrend, home.key]);

  // Lazily load MTT index data when "Index price from the start of the graph" is toggled on
  useEffect(() => {
    if (!showIndex) return;
    if (mttData) return;
    let active = true;
    setMttLoading(true);
    setMttError(null);
    loadMtt()
      .then((d) => {
        if (!active) return;
        setMttData(d);
        const S = d.seasonality || {};
        setSelectedIndexKey((prev) => (S[prev] ? prev : S.GSPC ? 'GSPC' : Object.keys(S)[0] || prev));
      })
      .catch(() => {
        if (active) setMttError('Index data could not be loaded.');
      })
      .finally(() => {
        if (active) setMttLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showIndex, mttData]);

  const activeDivSeries = priceTrend?.with_dividends || loadedDivSeries;
  const canDividends = Boolean(activeDivSeries || onLoadDividends);
  const activeSeries: PriceTrendSeries | null = useMemo(() => {
    if (!priceTrend) return null;
    if (includeDividends && activeDivSeries && activeDivSeries.weekly?.length) {
      return activeDivSeries;
    }
    return priceTrend;
  }, [priceTrend, includeDividends, activeDivSeries]);

  const weekly = activeSeries?.weekly ?? [];
  const totalPoints = weekly.length;
  const minGap = Math.min(26, Math.max(1, totalPoints - 1));

  // Clamp range bounds if series length changes
  const i0 = Math.max(0, Math.min(rangeStart, Math.max(0, totalPoints - 1 - minGap)));
  const i1 = Math.max(Math.min(i0 + minGap, Math.max(0, totalPoints - 1)), Math.min(rangeEnd, Math.max(0, totalPoints - 1)));

  const availablePresets = useMemo<FitWindowKey[]>(() => {
    if (!priceTrend) return ['max'];
    const keys: FitWindowKey[] = ['max', '10y', '5y', '3y'];
    return keys.filter((k) => {
      if (k === 'max') return true;
      if (priceTrend.fits?.[k]) return true;
      const yrs = PERIOD_YEARS[k];
      return yrs != null && priceTrend.history_years >= yrs - 0.15;
    });
  }, [priceTrend]);

  const handlePresetClick = (key: FitWindowKey) => {
    if (!totalPoints) return;
    const yrs = PERIOD_YEARS[key];
    if (!yrs) {
      setRangeStart(0);
      setRangeEnd(totalPoints - 1);
    } else {
      const tEnd = toUtcMs(weekly[totalPoints - 1][0]);
      const cutoff = tEnd - yrs * YEAR_MS;
      const idx = weekly.findIndex(([d]) => toUtcMs(d) >= cutoff);
      setRangeStart(idx >= 0 ? idx : 0);
      setRangeEnd(totalPoints - 1);
    }
    setPreset(key);
  };

  const handleDividendToggle = async (checked: boolean) => {
    if (!priceTrend) return;
    setDivError(null);
    if (!checked) {
      // Preserve selected dates when switching back
      const curD0 = weekly[i0]?.[0] ? toUtcMs(weekly[i0][0]) : 0;
      const curD1 = weekly[i1]?.[0] ? toUtcMs(weekly[i1][0]) : 0;
      setIncludeDividends(false);
      const nextW = priceTrend.weekly;
      if (nextW.length && curD0 && curD1) {
        const near = (t: number) =>
          nextW.reduce(
            (best, pt, idx) => (Math.abs(toUtcMs(pt[0]) - t) < Math.abs(toUtcMs(nextW[best][0]) - t) ? idx : best),
            0
          );
        const n0 = near(curD0);
        const n1 = near(curD1);
        if (n1 - n0 >= Math.min(26, nextW.length - 1)) {
          setRangeStart(n0);
          setRangeEnd(n1);
        } else {
          setRangeStart(0);
          setRangeEnd(nextW.length - 1);
          setPreset('max');
        }
      }
      return;
    }

    let nextSeries = activeDivSeries;
    if (!nextSeries && onLoadDividends) {
      setDivLoading(true);
      try {
        nextSeries = await onLoadDividends();
        if (nextSeries && nextSeries.weekly?.length) {
          setLoadedDivSeries(nextSeries);
        }
      } catch {
        nextSeries = null;
      } finally {
        setDivLoading(false);
      }
    }

    if (!nextSeries || !nextSeries.fits?.max || !nextSeries.weekly?.length) {
      setDivError('Dividend-adjusted prices unavailable');
      setIncludeDividends(false);
      return;
    }

    const curD0 = weekly[i0]?.[0] ? toUtcMs(weekly[i0][0]) : 0;
    const curD1 = weekly[i1]?.[0] ? toUtcMs(weekly[i1][0]) : 0;
    const nextW = nextSeries.weekly;
    const near = (t: number) =>
      nextW.reduce(
        (best, pt, idx) => (Math.abs(toUtcMs(pt[0]) - t) < Math.abs(toUtcMs(nextW[best][0]) - t) ? idx : best),
        0
      );
    const n0 = near(curD0);
    const n1 = near(curD1);
    setIncludeDividends(true);
    if (n1 - n0 >= Math.min(26, nextW.length - 1)) {
      setRangeStart(n0);
      setRangeEnd(n1);
    } else {
      setRangeStart(0);
      setRangeEnd(nextW.length - 1);
      setPreset('max');
    }
  };

  const handleShowIndexToggle = (checked: boolean) => {
    setShowIndex(checked);
    try {
      localStorage.setItem(SEAS_STORAGE_KEY, checked ? '1' : '0');
    } catch {
      // ignore
    }
  };

  // Compute active slice, active regression fit, index overlay, and summary stats
  const computed = useMemo(() => {
    if (!activeSeries || !weekly.length || !activeSeries.fits?.max) return null;
    const pts = weekly.slice(i0, i1 + 1);
    if (pts.length < 2) return null;

    const full = i0 === 0 && i1 === totalPoints - 1;
    let currentFit: RegressionFit;
    if (!syncFit || full) {
      currentFit = activeSeries.fits.max;
    } else if (preset && i1 === totalPoints - 1 && activeSeries.fits[preset]) {
      currentFit = activeSeries.fits[preset]!;
    } else {
      currentFit = fitRegression(pts);
    }

    const tStart = toUtcMs(pts[0][0]);
    const tEnd = toUtcMs(pts[pts.length - 1][0]);
    const fitT0 = toUtcMs(currentFit.start);
    const lineFrom = Math.max(tStart, fitT0);
    const lineAt = (t: number, k: number) =>
      Math.exp(currentFit.a + currentFit.b * ((t - fitT0) / YEAR_MS) + k * currentFit.sigma);

    const endClose = pts[pts.length - 1][1];
    const trendEnd = lineAt(tEnd, 0);
    const zEnd = currentFit.sigma > 0 ? (Math.log(endClose) - Math.log(trendEnd)) / currentFit.sigma : 0;
    const levels: Record<number, number> = {
      [-2]: lineAt(tEnd, -2),
      [-1]: lineAt(tEnd, -1),
      0: trendEnd,
      1: lineAt(tEnd, 1),
      2: lineAt(tEnd, 2),
    };

    const maPoints = (activeSeries.ma200 || [])
      .filter(([d]) => {
        const t = toUtcMs(d);
        return t >= tStart && t <= tEnd;
      })
      .map(([d, v]) => ({ x: toUtcMs(d), y: v }));

    // Build rescaled market index line
    let indexOverlay: {
      pts: { x: number; y: number }[];
      from: string;
      label: string;
      chg: number;
      stockChg: number;
    } | null = null;

    if (showIndex && mttData?.seasonality) {
      const idxObj = mttData.seasonality[selectedIndexKey];
      if (idxObj) {
        const levelsArr = rebuildIndexLevels(idxObj);
        const firstIdx = pts.findIndex(([d]) => levelAt(levelsArr, toUtcMs(d)) != null);
        if (firstIdx >= 0) {
          const base = levelAt(levelsArr, toUtcMs(pts[firstIdx][0]));
          const p0 = pts[firstIdx][1];
          if (base && base > 0) {
            const out: { x: number; y: number }[] = [];
            for (let k = firstIdx; k < pts.length; k++) {
              const t = toUtcMs(pts[k][0]);
              const v = levelAt(levelsArr, t);
              if (v != null && v > 0) {
                out.push({ x: t, y: (p0 * v) / base });
              }
            }
            if (out.length > 1) {
              indexOverlay = {
                pts: out,
                from: pts[firstIdx][0],
                label: idxObj.label || selectedIndexKey,
                chg: out[out.length - 1].y / p0 - 1,
                stockChg: pts[pts.length - 1][1] / p0 - 1,
              };
            }
          }
        }
      }
    }

    return {
      pts,
      tStart,
      tEnd,
      fitT0,
      lineFrom,
      lineAt,
      currentFit,
      endClose,
      zEnd,
      levels,
      maPoints,
      indexOverlay,
      atLatest: i1 === totalPoints - 1,
    };
  }, [activeSeries, weekly, i0, i1, totalPoints, syncFit, preset, showIndex, mttData, selectedIndexKey]);

  // Render Chart.js log-scale Regression Channel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !computed || !priceTrend) return;

    const isDark = colorMode === 'dark';
    const priceColor = isDark ? '#F3F4F6' : '#1E293B';
    const trendColor = isDark ? '#60A5FA' : '#2563EB';
    const band1Color = isDark ? 'rgba(96, 165, 250, 0.55)' : 'rgba(37, 99, 235, 0.48)';
    const band2Color = isDark ? 'rgba(167, 139, 250, 0.50)' : 'rgba(139, 92, 246, 0.45)';
    const bandFill = isDark ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.06)';
    const maColor = isDark ? '#FBBF24' : '#F59E0B';
    const gridColor = isDark ? 'rgba(243, 244, 246, 0.07)' : 'rgba(17, 24, 39, 0.06)';
    const tickColor = isDark ? '#9CA3AF' : '#64748B';
    const tooltipBg = isDark ? '#181B22' : '#FFFFFF';
    const tooltipBorder = isDark ? '#2A2F3A' : '#E5E7EB';
    const tooltipText = isDark ? '#F3F4F6' : '#111827';

    const { pts, tStart, tEnd, lineFrom, lineAt, currentFit, maPoints, indexOverlay } = computed;
    const priceData = pts.map(([d, c]) => ({ x: toUtcMs(d), y: c }));

    // Generate smooth line points across [lineFrom, tEnd] so tooltips and log curves render cleanly
    const regSteps = 32;
    const makeBand = (k: number) => {
      const arr: { x: number; y: number }[] = [];
      for (let s = 0; s <= regSteps; s++) {
        const t = lineFrom + ((tEnd - lineFrom) * s) / regSteps;
        arr.push({ x: t, y: lineAt(t, k) });
      }
      return arr;
    };

    const allVals = priceData
      .map((p) => p.y)
      .concat([lineAt(lineFrom, -2), lineAt(tEnd, -2), lineAt(lineFrom, 2), lineAt(tEnd, 2)])
      .concat(indexOverlay ? indexOverlay.pts.map((p) => p.y) : []);
    const vMin = Math.max(1e-6, Math.min(...allVals) * 0.86);
    const vMax = Math.max(...allVals) * 1.14;

    const ccy = priceTrend.currency || currency || '';
    const datasets: ChartConfiguration<'line', { x: number; y: number }[]>['data']['datasets'] = [
      {
        label: '+2σ',
        data: makeBand(2),
        borderColor: band2Color,
        borderWidth: 1,
        borderDash: [4, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 6,
      },
      {
        label: '-2σ',
        data: makeBand(-2),
        borderColor: band2Color,
        borderWidth: 1,
        borderDash: [4, 4],
        pointRadius: 0,
        pointHoverRadius: 0,
        backgroundColor: bandFill,
        fill: '-1', // fills between +2σ and -2σ
        order: 6,
      },
      {
        label: '+1σ',
        data: makeBand(1),
        borderColor: band1Color,
        borderWidth: 1.1,
        borderDash: [5, 3],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 5,
      },
      {
        label: '-1σ',
        data: makeBand(-1),
        borderColor: band1Color,
        borderWidth: 1.1,
        borderDash: [5, 3],
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 5,
      },
      {
        label: 'Regression line',
        data: makeBand(0),
        borderColor: trendColor,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 3,
      },
    ];

    if (maPoints.length) {
      datasets.push({
        label: priceTrend.ma_label || '200-day MA',
        data: maPoints,
        borderColor: maColor,
        borderWidth: 1.5,
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        order: 4,
      });
    }

    if (indexOverlay) {
      datasets.push({
        label: indexOverlay.label,
        data: indexOverlay.pts,
        borderColor: '#16a34a',
        borderWidth: 1.75,
        pointRadius: 0,
        pointHoverRadius: 3,
        fill: false,
        order: 2,
      });
    }

    datasets.push({
      label: includeDividends ? 'Weekly close (dividends reinvested)' : 'Weekly close',
      data: priceData,
      borderColor: priceColor,
      borderWidth: 2,
      pointRadius: (ctx) => (ctx.dataIndex === priceData.length - 1 ? 4 : 0),
      pointBackgroundColor: trendColor,
      pointBorderColor: isDark ? '#181B22' : '#FFFFFF',
      pointBorderWidth: 2,
      pointHoverRadius: 4,
      fill: false,
      order: 1,
    });

    const config: ChartConfiguration<'line', { x: number; y: number }[]> = {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: {
          mode: 'nearest',
          axis: 'x',
          intersect: false,
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: tooltipBg,
            borderColor: tooltipBorder,
            borderWidth: 1,
            titleColor: tooltipText,
            bodyColor: tooltipText,
            padding: 10,
            cornerRadius: 8,
            displayColors: true,
            filter: (item: TooltipItem<'line'>) => {
              const lbl = item.dataset.label || '';
              return !['+2σ', '-2σ', '+1σ', '-1σ', 'Regression line'].includes(lbl);
            },
            callbacks: {
              title: (items) => {
                if (!items.length) return '';
                const t = items[0].parsed.x;
                if (!isNum(t)) return '';
                return `Week of ${new Date(t).toISOString().slice(0, 10)}`;
              },
              label: (item) => {
                const y = item.parsed.y;
                if (!isNum(y)) return '';
                const lbl = item.dataset.label || '';
                return ` ${lbl}: ${formatPrice(y)}${ccy ? ' ' + ccy : ''}`;
              },
              afterBody: (items) => {
                const priceItem = items.find((it) => (it.dataset.label || '').startsWith('Weekly close'));
                if (!priceItem) return [];
                const t = priceItem.parsed.x;
                const y = priceItem.parsed.y;
                if (!isNum(t) || !isNum(y) || t < computed.fitT0) return [];
                const tr = lineAt(t, 0);
                const z = currentFit.sigma > 0 ? (Math.log(y) - Math.log(tr)) / currentFit.sigma : 0;
                return [
                  `Trend: ${formatPrice(tr)}${ccy ? ' ' + ccy : ''} (${z >= 0 ? '+' : ''}${z.toFixed(2)}σ)`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: tStart,
            max: tEnd,
            grid: { color: gridColor, drawTicks: false },
            border: { color: gridColor },
            ticks: {
              color: tickColor,
              maxTicksLimit: 8,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: (value) => {
                const t = Number(value);
                if (!Number.isFinite(t)) return '';
                const d = new Date(t);
                const spanYrs = (tEnd - tStart) / YEAR_MS;
                if (spanYrs < 2) {
                  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
                }
                return String(d.getUTCFullYear());
              },
            },
          },
          y: {
            type: 'logarithmic',
            position: 'right',
            min: vMin,
            max: vMax,
            grid: { color: gridColor },
            border: { color: gridColor },
            ticks: {
              color: tickColor,
              maxTicksLimit: 8,
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: (value) => {
                const n = Number(value);
                return Number.isFinite(n) ? formatPrice(n) : '';
              },
            },
          },
        },
      },
    };

    const chart = new Chart(canvas, config);
    return () => {
      chart.destroy();
    };
  }, [computed, priceTrend, colorMode, currency, includeDividends]);

  if (!priceTrend || !priceTrend.fits?.max || !weekly.length || !computed) {
    return (
      <section className="b-card p-5">
        <h2 className="text-base font-semibold">Regression channel</h2>
        <p className="text-sm mt-2" style={{ color: 'var(--b-muted)' }}>
          No price history available for this ticker.
        </p>
      </section>
    );
  }

  const ccy = priceTrend.currency || currency || '';
  const { currentFit, zEnd, endClose, levels, indexOverlay, atLatest, pts } = computed;
  const periodYears = (toUtcMs(pts[pts.length - 1][0]) - toUtcMs(pts[0][0])) / YEAR_MS;
  const fitYears = (toUtcMs(currentFit.end) - toUtcMs(currentFit.start)) / YEAR_MS;
  const reliabilityNote =
    priceTrend.history_years >= 20
      ? 'More than 20 years of history: the line is reliable.'
      : priceTrend.history_years >= 10
        ? '10–20 years of history: usable, but less reliable than with 20+ years.'
        : `Only ${priceTrend.history_years} years of history: treat the line with caution (a young listing rarely has a stable trend).`;

  const zBadgeClass =
    zEnd >= 1 ? 'b-tier-1' : zEnd <= -1 ? 'b-tier-4' : 'b-tier-3';

  const seasonalityIndices = mttData?.seasonality || {};
  const selectedIdxObj = seasonalityIndices[selectedIndexKey];

  return (
    <section className="b-card p-4 sm:p-5 space-y-3.5">
      {/* Header row + period buttons + Include dividends */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Regression channel{title ? ` · ${title}` : ''}
          </h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
            Log scale · OLS line with ±1σ and ±2σ bands ·{' '}
            {divLoading
              ? 'loading dividend-adjusted prices…'
              : divError
                ? `price without dividends (${divError})`
                : includeDividends
                  ? 'dividends reinvested (total return)'
                  : 'price without dividends'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period switcher */}
          <div
            className="inline-flex rounded-lg p-0.5 border"
            style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
            role="group"
            aria-label="Chart period"
          >
            {availablePresets.map((k) => {
              const active = preset === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handlePresetClick(k)}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    background: active ? 'var(--b-accent)' : 'transparent',
                    color: active ? '#FFFFFF' : 'var(--b-muted)',
                  }}
                >
                  {k === 'max' ? `All (${priceTrend.history_years}y)` : PERIOD_LABELS[k]}
                </button>
              );
            })}
          </div>

          {/* Include dividends checkbox */}
          <label
            className={`inline-flex items-center gap-1.5 text-xs select-none ${
              canDividends ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
            }`}
            style={{ color: 'var(--b-text)' }}
            title={
              canDividends
                ? 'Total return: dividends reinvested in the stock'
                : 'This stock paid no dividends over its history'
            }
          >
            <input
              type="checkbox"
              checked={includeDividends}
              disabled={!canDividends || divLoading}
              onChange={(e) => handleDividendToggle(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>Include dividends</span>
          </label>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className={`relative w-full ${compact ? 'h-[310px] sm:h-[340px]' : 'h-[330px] sm:h-[390px]'}`}>
        <canvas ref={canvasRef} aria-label="Log-scale regression channel chart" />
      </div>

      {/* Legend line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--b-muted)' }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 inline-block rounded" style={{ background: 'var(--b-chart-price)' }} />
          {includeDividends ? 'Weekly close (dividends reinvested)' : 'Weekly close'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 inline-block rounded" style={{ background: 'var(--b-chart-ma)' }} />
          {priceTrend.ma_label || '200-day moving average'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 inline-block rounded" style={{ background: 'var(--b-chart-trend)' }} />
          Regression line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-0 border-t border-dashed inline-block"
            style={{ borderTopColor: 'var(--b-chart-band1)' }}
          />
          ±1σ / ±2σ
        </span>
        {showIndex && indexOverlay && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 inline-block rounded" style={{ background: '#16a34a' }} />
            {indexOverlay.label}
          </span>
        )}
      </div>

      {/* One-line readout strip */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm"
        style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
      >
        <span>
          <span style={{ color: 'var(--b-muted)' }}>Trend </span>
          <strong className="font-mono-num">{spct(currentFit.trend_cagr, 1)}/yr</strong>
        </span>
        <span>
          <span style={{ color: 'var(--b-muted)' }}>1σ </span>
          <strong className="font-mono-num">±{(currentFit.sigma_pct * 100).toFixed(0)}%</strong>
        </span>
        <span>
          <span style={{ color: 'var(--b-muted)' }}>
            Distance{atLatest ? '' : ' at end'}{' '}
          </span>
          <strong className="font-mono-num">
            {zEnd >= 0 ? '+' : ''}
            {fx(zEnd, 2)}σ
          </strong>
        </span>
        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${zBadgeClass}`}>
          {zoneLabel(zEnd)}
        </span>
        <span className="text-xs font-mono-num ml-auto" style={{ color: 'var(--b-muted)' }}>
          {atLatest ? 'Last' : pts[pts.length - 1][0]}: {formatPrice(endClose)} {ccy} · line{' '}
          {formatPrice(levels[0])}
        </span>
      </div>

      {/* Interactive range controls + market index overlay */}
      <div className="space-y-2.5 pt-1 border-t" style={{ borderTopColor: 'var(--b-border)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span style={{ color: 'var(--b-muted)' }}>Period: </span>
            <strong className="font-mono-num">
              {formatUtcDate(pts[0][0])} – {formatUtcDate(pts[pts.length - 1][0])}
            </strong>{' '}
            <span style={{ color: 'var(--b-muted)' }}>({periodYears.toFixed(1)} years)</span>
          </div>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncFit}
              onChange={(e) => setSyncFit(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>Fit line on selected period</span>
          </label>
        </div>

        {/* Dual range sliders */}
        {totalPoints > 2 && (
          <div className="grid grid-cols-2 gap-3 items-center">
            <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--b-muted)' }}>
              <span className="shrink-0">Start</span>
              <input
                type="range"
                min={0}
                max={totalPoints - 1}
                value={i0}
                onChange={(e) => {
                  const next = Math.min(Number(e.target.value), i1 - minGap);
                  setRangeStart(Math.max(0, next));
                  setPreset(null);
                }}
                aria-label="Start of period"
                className="w-full accent-blue-600 cursor-pointer"
              />
            </label>
            <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--b-muted)' }}>
              <span className="shrink-0">End</span>
              <input
                type="range"
                min={0}
                max={totalPoints - 1}
                value={i1}
                onChange={(e) => {
                  const next = Math.max(Number(e.target.value), i0 + minGap);
                  setRangeEnd(Math.min(totalPoints - 1, next));
                  setPreset(null);
                }}
                aria-label="End of period"
                className="w-full accent-blue-600 cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* Market index overlay row */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label
            className="inline-flex items-center gap-1.5 cursor-pointer select-none"
            title="The index's real history over the period shown, rescaled to start at the stock's price"
          >
            <input
              type="checkbox"
              checked={showIndex}
              onChange={(e) => handleShowIndexToggle(e.target.checked)}
              className="rounded accent-emerald-600"
            />
            <span>Index price from the start of the graph</span>
          </label>

          {showIndex && Object.keys(seasonalityIndices).length > 0 && (
            <select
              value={selectedIndexKey}
              onChange={(e) => setSelectedIndexKey(e.target.value)}
              aria-label="Market index"
              className="px-2.5 py-1 rounded-lg border text-xs font-medium"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
                color: 'var(--b-text)',
              }}
            >
              {Object.entries(seasonalityIndices).map(([key, idx]) => (
                <option key={key} value={key}>
                  {idx.label || key}
                  {key === home.key && !home.other ? ' (where it trades)' : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {showIndex && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
            {mttLoading ? (
              'Loading index data…'
            ) : mttError ? (
              mttError
            ) : indexOverlay ? (
              <>
                {selectedIndexKey === home.key && !home.other
                  ? `Trades on ${home.where}: `
                  : ''}
                <strong style={{ color: 'var(--b-text)' }}>
                  {selectedIdxObj?.label || selectedIndexKey}
                </strong>
                .{' '}
                {home.other && selectedIndexKey === 'WORLD'
                  ? `No index for this market (${home.other}) in the data, so MSCI World is shown. `
                  : ''}
                From {formatUtcDate(indexOverlay.from)}, rescaled to the stock&apos;s close: index{' '}
                <strong className="font-mono-num" style={{ color: '#16a34a' }}>
                  {spct(indexOverlay.chg, 1)}
                </strong>
                , stock{' '}
                <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                  {spct(indexOverlay.stockChg, 1)}
                </strong>{' '}
                over the same weeks (prices without dividends).
              </>
            ) : (
              `No ${selectedIdxObj?.label || selectedIndexKey} history available for this period.`
            )}
          </p>
        )}
      </div>

      {/* Optional Sigma Levels Table (shown when standalone without side financials panel) */}
      {showLevelsTable && (
        <div className="overflow-x-auto pt-2 border-t" style={{ borderTopColor: 'var(--b-border)' }}>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--b-muted)' }}>
                <th className="text-left py-1.5 font-semibold">Channel Level</th>
                <th className="text-right py-1.5 font-semibold">Price ({ccy || 'USD'})</th>
                <th className="text-right py-1.5 font-semibold">Move from close</th>
              </tr>
            </thead>
            <tbody>
              {[2, 1, 0, -1, -2].map((k) => {
                const lvl = levels[k];
                const move = lvl / endClose - 1;
                return (
                  <tr
                    key={k}
                    className="border-t"
                    style={{
                      borderTopColor: 'var(--b-border)',
                      fontWeight: k === 0 ? 700 : 400,
                    }}
                  >
                    <td className="py-1.5">
                      {k === 0 ? 'Trend line' : `${k > 0 ? '+' : '−'}${Math.abs(k)}σ`}
                    </td>
                    <td className="py-1.5 text-right font-mono-num">{formatPrice(lvl)}</td>
                    <td className="py-1.5 text-right font-mono-num" style={{ color: 'var(--b-muted)' }}>
                      {spct(move, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {note && (
        <div className="text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
          {note}
        </div>
      )}

      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--b-muted)' }}>
        Line fitted on {fitYears.toFixed(1)} years ({currentFit.start} → {currentFit.end}).{' '}
        {reliabilityNote} About 95% of past closes sit inside ±2σ. A price near −2σ is cheap against
        its own history, near +2σ expensive.
      </p>
    </section>
  );
}

// ---------- Shared 10-Year + TTM Financials Panel (exact parity with channel.js) ----------

export interface FundamentalsPanelViewProps {
  fundamentals: FinancialsPanel | null | undefined;
  priceTrend: PriceTrend | null | undefined;
  quoteCurrency?: string | null;
}

export function FundamentalsPanelView({
  fundamentals,
  priceTrend,
  quoteCurrency,
}: FundamentalsPanelViewProps) {
  if (!fundamentals || !(fundamentals.rows || []).length) {
    return (
      <section className="b-card p-4 sm:p-5 h-full">
        <h3 className="text-sm font-semibold mb-2">Per share &amp; cash flow (10Y + TTM)</h3>
        <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
          {fundamentals?.message || 'No EPS, dividend or cash-flow data available.'}
        </p>
      </section>
    );
  }

  const rows = fundamentals.rows.slice().reverse();
  const t: FinancialsTtm = fundamentals.ttm || {};
  const hasTtm =
    [t.eps, t.bvps, t.roe, t.ocf, t.fcf, t.fcf_ps].some(isNum) || (isNum(t.dps) && t.dps > 0);

  const wks = priceTrend?.weekly || [];
  const priceCcy =
    priceTrend?.currency || quoteCurrency || fundamentals.div_currency || fundamentals.currency;
  const pence = priceCcy === 'GBp' && fundamentals.currency === 'GBP';
  const sameCcy = !priceCcy || !fundamentals.currency || priceCcy === fundamentals.currency || pence;

  const priceAt = (end: string | null): number | null => {
    if (!wks.length || !sameCcy) return null;
    if (!end) return wks[wks.length - 1][1] / (pence ? 100 : 1);
    if (end < wks[0][0]) return null;
    let lo = 0;
    let hi = wks.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (wks[mid][0] <= end) lo = mid;
      else hi = mid - 1;
    }
    return toUtcMs(end) - toUtcMs(wks[lo][0]) > 14 * 864e5
      ? null
      : wks[lo][1] / (pence ? 100 : 1);
  };

  const ocfPs = (r: FinancialsRow | FinancialsTtm): number | null =>
    isNum(r.ocf) && isNum(r.fcf) && isNum(r.fcf_ps) && r.fcf !== 0 && r.fcf_ps !== 0
      ? (r.ocf * r.fcf_ps) / r.fcf
      : null;

  const renderNum = (x: number | null | undefined, digits = 2) => {
    if (!isNum(x)) return <span style={{ color: 'var(--b-muted)' }}>n/a</span>;
    return (
      <span style={x < 0 ? { color: 'var(--b-tier1-text)' } : undefined}>
        {x.toFixed(digits)}
      </span>
    );
  };

  const renderDps = (x: number | null | undefined) => {
    if (!isNum(x) || x <= 0) return <span style={{ color: 'var(--b-muted)' }}>–</span>;
    return <span>{x.toFixed(2)}</span>;
  };

  const renderCf = (x: number | null | undefined) => {
    if (!isNum(x)) return <span style={{ color: 'var(--b-muted)' }}>n/a</span>;
    return (
      <span style={x < 0 ? { color: 'var(--b-tier1-text)' } : undefined}>
        {formatCompactNumber(x)}
      </span>
    );
  };

  const renderRoe = (x: number | null | undefined) => {
    if (!isNum(x)) return <span style={{ color: 'var(--b-muted)' }}>n/a</span>;
    return (
      <span style={x < 0 ? { color: 'var(--b-tier1-text)' } : undefined}>
        {(x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0)}%
      </span>
    );
  };

  const renderEarningYield = (end: string | null, e: number | null | undefined) => {
    const p = priceAt(end);
    if (!isNum(e) || p == null || p === 0) return <span style={{ color: 'var(--b-muted)' }}>n/a</span>;
    const v = e / p;
    return (
      <span
        style={v < 0 ? { color: 'var(--b-tier1-text)' } : undefined}
        title={`EPS ${e.toFixed(2)} ÷ price ${formatPrice(p)}${e > 0 ? ` (PER ${(p / e).toFixed(1)})` : ''}`}
      >
        {(v * 100).toFixed(1)}%
      </span>
    );
  };

  const renderMultiple = (
    end: string | null,
    perShare: number | null | undefined,
    what: string,
    negLabel: string
  ) => {
    const p = priceAt(end);
    if (!isNum(perShare) || perShare === 0 || p == null) {
      return <span style={{ color: 'var(--b-muted)' }}>n/a</span>;
    }
    if (perShare < 0) {
      return (
        <span style={{ color: 'var(--b-muted)' }} title={negLabel}>
          neg
        </span>
      );
    }
    const v = p / perShare;
    return (
      <span title={`Price ${formatPrice(p)} ÷ ${what} ${perShare.toFixed(2)}`}>
        {v >= 100 ? v.toFixed(0) : v.toFixed(1)}
      </span>
    );
  };

  const renderCells = (r: FinancialsRow | FinancialsTtm, end: string | null) => (
    <>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderNum(r.eps)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderEarningYield(end, r.eps)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderNum(r.bvps)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderRoe(r.roe)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderDps(r.dps)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderCf(r.ocf)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderCf(r.fcf)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">{renderNum(r.fcf_ps)}</td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">
        {renderMultiple(end, ocfPs(r), 'op. CF/share', 'Negative operating cash flow')}
      </td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">
        {renderMultiple(end, r.fcf_ps, 'FCF/share', 'Negative free cash flow')}
      </td>
      <td className="py-1.5 px-1.5 text-right font-mono-num">
        {renderMultiple(end, r.bvps, 'equity/share', "Negative shareholders' equity")}
      </td>
    </>
  );

  const errList = fundamentals.errors ? Object.values(fundamentals.errors) : [];
  const ccyNote =
    fundamentals.div_currency && fundamentals.div_currency !== fundamentals.currency
      ? `EPS, equity/sh, FCF/sh & cash flow in ${fundamentals.currency}; dividends in ${fundamentals.div_currency}.`
      : `In ${fundamentals.currency || 'USD'}.`;

  return (
    <section className="b-card p-4 sm:p-5 flex flex-col justify-between gap-3 h-full">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Per share &amp; cash flow</h3>
          <span className="text-[11px] font-mono-num" style={{ color: 'var(--b-muted)' }}>
            {fundamentals.currency || 'USD'} · {rows.length}Y{hasTtm ? ' + TTM' : ''}
          </span>
        </div>

        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[11.5px] whitespace-nowrap border-collapse">
            <thead>
              <tr
                className="border-b"
                style={{ borderBottomColor: 'var(--b-border)', color: 'var(--b-muted)' }}
              >
                <th className="py-1.5 pr-2 text-left font-semibold">FY</th>
                <th className="py-1.5 px-1.5 text-right font-semibold">EPS</th>
                <th
                  className="py-1.5 px-1.5 text-right font-semibold"
                  title="Earnings yield = diluted EPS ÷ price at fiscal year end"
                >
                  1/PER
                </th>
                <th
                  className="py-1.5 px-1.5 text-right font-semibold"
                  title="Shareholders' equity (book value) per share"
                >
                  Eq/sh
                </th>
                <th className="py-1.5 px-1.5 text-right font-semibold" title="Return on equity">
                  ROE
                </th>
                <th className="py-1.5 px-1.5 text-right font-semibold">Div</th>
                <th className="py-1.5 px-1.5 text-right font-semibold" title="Operating cash flow">
                  Op.CF
                </th>
                <th className="py-1.5 px-1.5 text-right font-semibold" title="Free cash flow">
                  FCF
                </th>
                <th className="py-1.5 px-1.5 text-right font-semibold" title="FCF per diluted share">
                  FCF/sh
                </th>
                <th className="py-1.5 px-1.5 text-right font-semibold">P/OCF</th>
                <th className="py-1.5 px-1.5 text-right font-semibold">P/FCF</th>
                <th className="py-1.5 px-1.5 text-right font-semibold">P/B</th>
              </tr>
            </thead>
            <tbody>
              {hasTtm && (
                <tr
                  className="border-b font-semibold"
                  style={{
                    borderBottomColor: 'var(--b-border)',
                    background: 'var(--b-surface-alt)',
                  }}
                >
                  <td
                    className="py-1.5 pr-2 font-mono-num"
                    title={`Trailing twelve months${t.bvps_end ? `; equity/sh at ${t.bvps_end}` : ''}`}
                  >
                    TTM
                  </td>
                  {renderCells(t, null)}
                </tr>
              )}
              {rows.map((r) => {
                const label = (r.fy || `FY${String(r.end).slice(0, 4)}`).replace('FY20', 'FY');
                return (
                  <tr
                    key={r.end}
                    className="border-b last:border-b-0"
                    style={{ borderBottomColor: 'var(--b-border)' }}
                  >
                    <td
                      className="py-1.5 pr-2 font-mono-num"
                      style={{ color: 'var(--b-muted)' }}
                      title={`Fiscal year ended ${r.end}`}
                    >
                      {label}
                    </td>
                    {renderCells(r, r.end)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--b-muted)' }}>
        {fundamentals.share_note && (
          <p
            className="px-2.5 py-1.5 rounded-lg font-medium"
            style={{ background: 'var(--b-tier2-bg)', color: 'var(--b-tier2-text)' }}
          >
            {fundamentals.share_note}
          </p>
        )}
        <p>
          Diluted EPS · 1/PER = earnings yield · Eq/sh = book value/share · ROE = net income ÷ avg
          equity · P/OCF, P/FCF, P/B at FY-end close (latest close for TTM)
          {!sameCcy
            ? `; multiples n/a because price is in ${priceCcy} and statements in ${fundamentals.currency}`
            : ''}
          . {ccyNote} {fundamentals.pays_dividends === false ? 'No dividends paid. ' : ''}Source:{' '}
          {fundamentals.source || 'n/a'}.
          {errList.length > 0 ? ` ${errList.join(' ')}` : ''}
        </p>
      </div>
    </section>
  );
}

// ---------- Shared Collapsible About the Company Card ----------

export function AboutCompanyCard({
  business,
  companyName,
}: {
  business: StockBusiness | null | undefined;
  companyName?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (!business || !business.summary) {
    return (
      <section className="b-card p-5">
        <h2 className="text-base font-semibold">About {companyName || 'the company'}</h2>
        <p className="text-sm mt-1.5" style={{ color: 'var(--b-muted)' }}>
          {business?.message || 'No business description available.'}
        </p>
      </section>
    );
  }

  const website =
    business.website && /^https?:\/\//i.test(business.website) ? business.website : null;
  const locationText = [business.city, business.country].filter(Boolean).join(', ');
  const paragraphs = String(business.summary)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const isLong = String(business.summary).length > 360 || paragraphs.length > 2;

  return (
    <section className="b-card p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">About {companyName || business.name || 'the company'}</h2>
        {business.source && (
          <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
            Source: {business.source}
          </span>
        )}
      </div>

      {(locationText || isNum(business.employees) || website) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs" style={{ color: 'var(--b-muted)' }}>
          {locationText && (
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              {locationText}
            </span>
          )}
          {isNum(business.employees) && (
            <span className="inline-flex items-center gap-1.5 font-mono-num">
              <Users className="w-3.5 h-3.5" />
              {business.employees.toLocaleString('en-US')} employees
            </span>
          )}
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: 'var(--b-accent)' }}
            >
              <Globe className="w-3.5 h-3.5" />
              {website.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      <div
        className={`text-sm leading-relaxed space-y-2 max-w-[82ch] ${
          isLong && !expanded ? 'line-clamp-4' : ''
        }`}
      >
        {paragraphs.map((p, idx) => (
          <p key={idx}>{p}</p>
        ))}
      </div>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
          style={{ color: 'var(--b-accent)' }}
        >
          {expanded ? (
            <>
              Show less <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Show more <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      )}
    </section>
  );
}

export default RegressionChannelChart;
