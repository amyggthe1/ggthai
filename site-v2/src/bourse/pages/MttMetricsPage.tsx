import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  registerables,
  type ChartConfiguration,
  type ChartDataset,
  type Plugin,
} from 'chart.js';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import { loadMtt } from '../lib/dataLoader';
import type { MttData, MttSeasonalityIndex } from '../lib/types';

Chart.register(...registerables);

/* -------------------- Types -------------------- */
interface MidtermData {
  before: number;
  after: number;
  years: number[];
  median: number[];
  average: number[];
  upper: number[];
  lower: number[];
  current?: { year: number; path: number[] } | null;
  election?: boolean;
  kind?: 'midterm' | 'presidential' | 'custom';
  label?: string;
  full?: string;
  ahead?: boolean;
  shift?: number;
  ticks?: [number, string][];
}

interface SpxSeries {
  c: number[];
  day: number[];
  ym: number[];
  n: number;
}

interface NoteItem {
  type: 'box' | 'hline' | 'vline';
  under?: boolean;
  axis?: string;
  x0?: number;
  x1?: number;
  x?: number;
  y?: number;
  fill?: string;
  stroke?: string;
  color?: string;
  label?: string;
  below?: boolean;
  top?: number;
}

interface PeriodState {
  y0: number;
  y1: number;
  preset: string | null;
  m: number;
}

interface OwnOverride {
  y0?: number;
  y1?: number;
  m?: number;
}

interface TableCfg {
  ma: number;
  run: number;
  dir: 'below' | 'above';
  since: number;
  month: number;
  k: number;
  sign: 'down' | 'up';
}

interface EventCfg {
  date: string;
  years: 'cycle' | 'all';
  since: number;
  before: number;
  after: number;
}

/* -------------------- Constants & Helpers -------------------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
const MSTART = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334] as const;
const WIN_X: number[] = (() => {
  const arr: number[] = [];
  for (let k = 0; k < 365; k += 5) arr.push(k);
  arr.push(364);
  return arr;
})();

const SEAS_LIST: readonly { key: string; title: string }[] = [
  { key: 'IXIC', title: 'Nasdaq Composite' },
  { key: 'GDAXI', title: 'Dax' },
  { key: 'FCHI', title: 'CAC 40' },
  { key: 'GSPC', title: 'S&P 500' },
  { key: 'SPXEW', title: 'S&P 500 Equal Weight' },
  { key: 'DJI', title: 'Dow Jones' },
  { key: 'NDX', title: 'Nasdaq 100' },
  { key: 'N225', title: 'Nikkei 225 (Tokyo)' },
  { key: 'HSI', title: 'Hang Seng (Hong Kong)' },
  { key: 'WORLD', title: 'MSCI World' },
];

const PRESETS: Record<string, number | null> = { max: null, '30y': 30, '20y': 20, '10y': 10, '5y': 5 };
const FWD = [5, 21, 63, 126, 252] as const;
const DDW = [63, 126, 252] as const;
const TABLE_DEF: TableCfg = { ma: 200, run: 150, dir: 'below', since: 1950, month: 11, k: 3, sign: 'down' };
const EV_KIND = {
  midterm: { base: 1974, since: 1974, name: 'midterm' },
  presidential: { base: 1976, since: 1952, name: 'presidential' },
} as const;

const p2 = (n: number | string) => String(n).padStart(2, '0');
const signPct = (v: number, n = 1) => (v > 0 ? '+' : '') + v.toFixed(n) + '%';
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${p2(d)}-${p2(m)}-${y}`;
};
const edate = (e: number) => {
  const d = new Date(e * 864e5);
  return `${p2(d.getUTCDate())}-${p2(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
};
const mdyToDmy = (s: string | number | null) => {
  const [m, d, y] = String(s ?? '').split('/');
  return y ? `${p2(d)}-${p2(m)}-${y}` : String(s ?? '');
};
const isoOf = (e: number) => new Date(e * 864e5).toISOString().slice(0, 10);
const electionDay = (y: number) => {
  const wd = new Date(Date.UTC(y, 10, 1)).getUTCDay();
  return 1 + ((8 - wd) % 7) + 1;
};
const r1 = (v: number) => Math.round(v * 10) / 10;
const mean = (a: number[]) => a.reduce((t, v) => t + v, 0) / a.length;
const median = (a: number[]) => {
  const b = a.slice().sort((x, y) => x - y);
  const k = b.length >> 1;
  return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2;
};
const stat3 = (cols: number[][], label: string): (string | number | null)[][] => [
  [label + 'Average', ...cols.map((c) => (c.length ? r1(mean(c)) : null))],
  [label + 'Median', ...cols.map((c) => (c.length ? r1(median(c)) : null))],
  [label + '% Higher', ...cols.map((c) => (c.length ? r1((100 * c.filter((v) => v > 0).length) / c.length) : null))],
];
const fmtTablePct = (v: number | null, plus = false) =>
  v == null ? '?' : (plus && v > 0 ? '+' : '') + (Object.is(v, -0) ? '-0.0' : v.toFixed(1)) + '%';

function heatBg(v: number | null, scale: number): string | undefined {
  if (v == null || v === 0) return undefined;
  const a = (0.06 + 0.5 * Math.min(1, Math.abs(v) / scale)).toFixed(2);
  return `rgba(${v > 0 ? '34,160,80' : '220,50,50'},${a})`;
}

function getTheme(dark: boolean) {
  return {
    dark,
    ink: dark ? '#F3F4F6' : '#111827',
    ink2: dark ? '#9CA3AF' : '#475569',
    muted: dark ? '#6B7280' : '#94A3B8',
    grid: dark ? 'rgba(243,244,246,0.08)' : 'rgba(17,24,39,0.06)',
    axis: dark ? '#4B5563' : '#CBD5E1',
    teal: dark ? '#5fd0dc' : '#0e8a96',
    tealFill: dark ? 'rgba(95,208,220,.16)' : 'rgba(14,138,150,.14)',
    red: dark ? '#f87171' : '#c8414b',
    redFill: dark ? 'rgba(248,113,113,.14)' : 'rgba(200,65,75,.12)',
    navy: dark ? '#7ea6f4' : '#14285f',
    green: dark ? '#4ade80' : '#2e8b57',
    band: dark ? 'rgba(126,166,244,.25)' : 'rgba(120,165,220,.45)',
    blue: dark ? '#60a5fa' : '#1f6fbf',
    hl: '#e11d2e',
    now: dark ? '#fbbf24' : '#d97706',
    faint: dark ? 'rgba(240,239,236,.45)' : 'rgba(11,11,11,.4)',
    pos: dark ? '#4ade80' : '#15803d',
    neg: dark ? '#f87171' : '#b91c1c',
    warnBg: dark ? 'rgba(251, 191, 36, 0.14)' : '#FFFBEB',
    warnInk: dark ? '#FCD34D' : '#92400E',
  };
}

type MttTheme = ReturnType<typeof getTheme>;

function pathAt(s: MttSeasonalityIndex, p: number[], d: number): number {
  const x = s.x;
  let lo = 0;
  let hi = x.length - 1;
  if (d <= x[0]) return p[0];
  if (d >= x[hi]) return p[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (x[mid] <= d) lo = mid;
    else hi = mid;
  }
  return p[lo] + ((p[hi] - p[lo]) * (d - x[lo])) / (x[hi] - x[lo]);
}

function windowPath(s: MttSeasonalityIndex, year: number, m: number): number[] | null {
  const d0 = MSTART[m];
  const P = s.paths[year - s.first_year];
  const Q = d0 ? s.paths[year + 1 - s.first_year] : P;
  if (!P || !Q) return null;
  const base = d0 ? pathAt(s, P, d0 - 1) : 100;
  const end = P[P.length - 1];
  return WIN_X.map((k) => {
    const d = d0 + k;
    return d <= 364 ? (pathAt(s, P, d) / base) * 100 : (end / base) * pathAt(s, Q, d - 365);
  });
}

function evDefaultDate(spx: SpxSeries | null, kind: 'midterm' | 'presidential' = 'midterm'): string {
  const base = EV_KIND[kind].base;
  const lastDay = spx ? spx.day[spx.n - 1] : Math.floor(Date.now() / 864e5);
  const lastY = new Date(lastDay * 864e5).getUTCFullYear();
  let y = lastY;
  while ((y - base) % 4) y--;
  if (Date.UTC(y, 10, electionDay(y)) / 864e5 > lastDay) y -= 4;
  return `${y}-11-${p2(electionDay(y))}`;
}

function evKind(date: string): 'midterm' | 'presidential' | 'custom' {
  const [y, m, d] = (date || '').split('-').map(Number);
  if (m !== 11 || d !== electionDay(y)) return 'custom';
  return y % 4 === 0 ? 'presidential' : y % 2 === 0 ? 'midterm' : 'custom';
}

function makeNotesPlugin(items: NoteItem[], theme: MttTheme): Plugin {
  const draw = (c: Chart, under: boolean) => {
    if (!items.length) return;
    const { ctx, chartArea: a, scales: s } = c;
    if (!a) return;
    items.forEach((it) => {
      if (Boolean(it.under) !== under) return;
      const Y = s[it.axis || 'y'];
      ctx.save();
      ctx.font = '11px system-ui, sans-serif';
      if (it.type === 'box' && it.x0 != null && it.x1 != null) {
        const x0 = Math.max(a.left, s.x.getPixelForValue(it.x0));
        const x1 = Math.min(a.right, s.x.getPixelForValue(it.x1));
        if (it.fill) {
          ctx.fillStyle = it.fill;
          ctx.fillRect(x0, a.top, x1 - x0, a.bottom - a.top);
        }
        if (it.stroke) {
          ctx.strokeStyle = it.stroke;
          ctx.lineWidth = 2;
          ctx.strokeRect(x0 + 1, a.top + 1, x1 - x0 - 2, a.bottom - a.top - 2);
        }
      } else if (it.type === 'hline' && it.y != null && Y) {
        const y = Y.getPixelForValue(it.y);
        ctx.strokeStyle = it.color || theme.ink;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(a.left, y);
        ctx.lineTo(a.right, y);
        ctx.stroke();
        if (it.label) {
          ctx.fillStyle = it.color || theme.ink;
          ctx.textAlign = 'right';
          ctx.fillText(it.label, a.right - 28, y + (it.below ? 13 : -5));
        }
      } else if (it.type === 'vline' && it.x != null) {
        const x = s.x.getPixelForValue(it.x);
        ctx.strokeStyle = it.color || theme.muted;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(x, a.top + (it.top || 0));
        ctx.lineTo(x, a.bottom);
        ctx.stroke();
        if (it.label) {
          ctx.fillStyle = theme.muted;
          ctx.textAlign = 'left';
          ctx.font = 'italic 11px system-ui, sans-serif';
          ctx.fillText(it.label, x + 6, a.bottom - 8);
        }
      }
      ctx.restore();
    });
  };

  return {
    id: 'mttNotesInline',
    beforeDatasetsDraw(c) {
      draw(c, true);
    },
    afterDatasetsDraw(c) {
      draw(c, false);
    },
  };
}

function makeBarLabelsPlugin(fmt: (v: number) => string, color: string): Plugin {
  return {
    id: 'mttBarLabelsInline',
    afterDatasetsDraw(c) {
      const ctx = c.ctx;
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = '10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      c.data.datasets.forEach((d, k) => {
        c.getDatasetMeta(k).data.forEach((b, i) => {
          const v = d.data[i];
          if (typeof v === 'number' && Number.isFinite(v)) {
            ctx.fillText(fmt(v), b.x, v >= 0 ? b.y - 5 : b.y + 12);
          }
        });
      });
      ctx.restore();
    },
  };
}

function makeHatchPattern(color: string): CanvasPattern | string {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const ctx = c.getContext('2d');
  if (!ctx) return color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  [
    [-2, 2, 2, -2],
    [0, 8, 8, 0],
    [6, 10, 10, 6],
  ].forEach(([x0, y0, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  });
  return ctx.createPattern(c, 'repeat') || color;
}

/* -------------------- Reusable UI Components -------------------- */
function DualYearSlider({
  min,
  max,
  y0,
  y1,
  onChange,
  ariaLabelPrefix,
}: {
  min: number;
  max: number;
  y0: number;
  y1: number;
  onChange: (nextY0: number, nextY1: number) => void;
  ariaLabelPrefix: string;
}) {
  const span = Math.max(1, max - min);
  const clampedY0 = Math.min(max, Math.max(min, y0));
  const clampedY1 = Math.min(max, Math.max(clampedY0, y1));
  const leftPct = ((clampedY0 - min) / span) * 100;
  const widthPct = ((clampedY1 - clampedY0) / span) * 100;
  const z0 = clampedY0 > (min + max) / 2 ? 2 : 1;
  const z1 = 3 - z0;

  return (
    <div>
      <div className="mtt-dual-range">
        <div className="mtt-dual-track">
          <div className="mtt-dual-fill" style={{ left: `${leftPct}%`, width: `${widthPct}%` }} />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={clampedY0}
          style={{ zIndex: z0 }}
          aria-label={`${ariaLabelPrefix}, first year`}
          onChange={(e) => onChange(Math.min(Number(e.target.value), clampedY1), clampedY1)}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={clampedY1}
          style={{ zIndex: z1 }}
          aria-label={`${ariaLabelPrefix}, last year`}
          onChange={(e) => onChange(clampedY0, Math.max(Number(e.target.value), clampedY0))}
        />
      </div>
      <div className="flex justify-between text-[11px] font-mono-num mt-0.5" style={{ color: 'var(--b-muted)' }}>
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function ChartCanvas({
  config,
  heightClass,
}: {
  config: ChartConfiguration;
  heightClass: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ch = new Chart(el, config);
    return () => {
      ch.destroy();
    };
  }, [config]);
  return (
    <div className={`relative w-full ${heightClass}`}>
      <canvas ref={ref} />
    </div>
  );
}

/* -------------------- Seasonality Card -------------------- */
function SeasonalityCard({
  indexKey,
  title,
  entry,
  sharedPeriod,
  override,
  onOverrideChange,
  theme,
}: {
  indexKey: string;
  title: string;
  entry: MttSeasonalityIndex;
  sharedPeriod: PeriodState;
  override?: OwnOverride;
  onOverrideChange: (key: string, next: OwnOverride) => void;
  theme: MttTheme;
}) {
  const lo = entry.first_year;
  const hi = entry.first_year + entry.paths.length - 1;
  const o = override || {};
  const m = o.m != null ? o.m : sharedPeriod.m || 0;
  const d0 = MSTART[m];
  const mineY = o.y0 != null && o.y1 != null;
  const mineM = o.m != null;
  const pr = mineY
    ? { y0: o.y0!, y1: o.y1!, preset: null as string | null }
    : sharedPeriod;
  const dispY0 = mineY ? o.y0! : Math.min(hi, Math.max(lo, sharedPeriod.y0));
  const dispY1 = mineY ? o.y1! : Math.max(lo, Math.min(hi, sharedPeriod.y1));

  const computed = useMemo(() => {
    const a = Math.max(pr.y0, lo);
    const b = Math.min(pr.y1, hi);
    const used: number[][] = [];
    const yrs: number[] = [];
    for (let y = a; y <= b; y++) {
      const w = windowPath(entry, y, m);
      if (w) {
        used.push(w);
        yrs.push(y);
      }
    }
    const avg = used.length
      ? WIN_X.map((x, i) => ({ x, y: used.reduce((t, w) => t + w[i], 0) / used.length }))
      : [];

    const cur = entry.current;
    const now: { x: number; y: number }[] = [];
    let since = cur ? cur.year : hi + 1;
    if (cur && cur.path.length) {
      const last = cur.path.length - 1;
      if (last >= d0) {
        const base = d0 ? cur.path[d0 - 1] : 100;
        for (let d = d0; d <= last; d++) {
          now.push({ x: d - d0, y: (cur.path[d] / base) * 100 });
        }
      } else {
        const P = entry.paths[cur.year - 1 - lo];
        since = cur.year - 1;
        if (P) {
          const base = pathAt(entry, P, d0 - 1);
          const end = P[P.length - 1];
          for (let d = d0; d <= 364; d++) {
            now.push({ x: d - d0, y: (pathAt(entry, P, d) / base) * 100 });
          }
          for (let d = 0; d <= last; d++) {
            now.push({ x: 365 - d0 + d, y: (end / base) * cur.path[d] });
          }
        }
      }
    }
    const nowLast = now[now.length - 1];
    const span = yrs.length
      ? yrs[0] === yrs[yrs.length - 1]
        ? String(yrs[0])
        : `${yrs[0]}–${yrs[yrs.length - 1]}`
      : '';
    const endName = MON[(m + 11) % 12];

    let restPct: number | null = null;
    if (nowLast && used.length && nowLast.x < 364) {
      const i = WIN_X.findIndex((x) => x >= nowLast.x);
      const x1 = WIN_X[i];
      const x0 = WIN_X[Math.max(0, i - 1)];
      const here =
        i <= 0 || x1 === x0
          ? avg[Math.max(0, i)].y
          : avg[i - 1].y + ((avg[i].y - avg[i - 1].y) * (nowLast.x - x0)) / (x1 - x0);
      restPct = (avg[avg.length - 1].y / here - 1) * 100;
    }

    const clipped = used.length > 0 && pr.preset !== 'max' && (a > pr.y0 || b < pr.y1);
    const tk = MSTART.map((_, k) => (MSTART[(m + k) % 12] - d0 + 365) % 365);
    const dayLabel = (k: number) => {
      const d = (Math.round(k) + d0) % 365;
      let mm = 11;
      while (MSTART[mm] > d) mm--;
      return `${p2(d - MSTART[mm] + 1)}-${p2(mm + 1)}`;
    };

    const notes: NoteItem[] = nowLast ? [{ type: 'vline', x: nowLast.x, color: theme.faint }] : [];

    const config: ChartConfiguration = {
      type: 'line',
      data: {
        datasets: [
          {
            label: 'Average',
            data: avg,
            borderColor: theme.teal,
            backgroundColor: theme.tealFill,
            fill: 'start',
            borderWidth: 1.6,
            pointRadius: 0,
            pointHitRadius: 6,
            tension: 0,
            parsing: false,
          } as ChartDataset<'line', { x: number; y: number }[]>,
          {
            label: m ? `From ${MON[m]} ${since}` : String(cur ? cur.year : since),
            data: now,
            borderColor: theme.now,
            backgroundColor: theme.now,
            borderWidth: 1.8,
            pointRadius: 0,
            pointHitRadius: 6,
            tension: 0,
            parsing: false,
          } as ChartDataset<'line', { x: number; y: number }[]>,
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: {
          legend: {
            display: true,
            align: 'start',
            labels: { color: theme.ink2, boxWidth: 16, boxHeight: 2, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              title: (items) => (items[0]?.parsed.x != null ? dayLabel(items[0].parsed.x) : ''),
              label: (item) =>
                `${item.dataset.label ? item.dataset.label + ': ' : ''}${
                  item.parsed.y != null ? item.parsed.y.toFixed(1) : '–'
                }`,
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: 364,
            afterBuildTicks: (s) => {
              s.ticks = tk.map((v) => ({ value: v }));
            },
            ticks: {
              color: theme.ink2,
              callback: (v) => MON[(m + tk.indexOf(Number(v))) % 12] ?? '',
              autoSkip: false,
              maxRotation: 0,
              font: { size: 10 },
            },
            grid: { color: theme.grid },
          },
          y: {
            ticks: { color: theme.ink2, maxTicksLimit: 7, font: { size: 10 } },
            grid: { color: theme.grid },
          },
        },
      },
      plugins: [makeNotesPlugin(notes, theme)],
    };

    return {
      usedCount: used.length,
      avgEnd: avg.length ? avg[avg.length - 1].y : null,
      nowLast,
      since,
      curYear: cur ? cur.year : since,
      span,
      endName,
      restPct,
      clipped,
      config,
    };
  }, [entry, lo, hi, m, d0, pr.y0, pr.y1, pr.preset, theme]);

  return (
    <section
      className="rounded-[14px] border p-4 shadow-xs flex flex-col justify-between"
      style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
    >
      <div>
        <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
          {title}
        </h2>
        <p className="text-[11.5px] leading-snug mt-0.5 mb-2.5" style={{ color: 'var(--b-muted)' }}>
          {!computed.usedCount ? (
            <>
              No complete 12-month window for {pr.y0}–{pr.y1}: history starts in {lo}
            </>
          ) : !m ? (
            <>
              Average of {computed.span} ({computed.usedCount} year{computed.usedCount > 1 ? 's' : ''}):{' '}
              <strong style={{ color: 'var(--b-text)' }}>
                {signPct((computed.avgEnd ?? 100) - 100)}
              </strong>{' '}
              over the year
            </>
          ) : (
            <>
              Average of the {computed.usedCount} window{computed.usedCount > 1 ? 's' : ''} starting in{' '}
              {MON[m]} {computed.span}:{' '}
              <strong style={{ color: 'var(--b-text)' }}>
                {signPct((computed.avgEnd ?? 100) - 100)}
              </strong>{' '}
              over the 12 months
            </>
          )}
          {computed.nowLast && (
            <>
              {' · '}
              {!m
                ? `${computed.curYear} so far: ${signPct(computed.nowLast.y - 100)}`
                : `since the end of ${MON[(m + 11) % 12]} ${computed.since}: ${signPct(computed.nowLast.y - 100)}`}
              {computed.restPct != null && (
                <>
                  {' · '}from here to the end of {computed.endName}, the average{' '}
                  {computed.restPct < 0 ? 'loses' : 'adds'}{' '}
                  <strong style={{ color: 'var(--b-text)' }}>{signPct(computed.restPct)}</strong>
                </>
              )}
            </>
          )}
          {computed.clipped && <> · history starts in {lo}</>}
        </p>

        <ChartCanvas config={computed.config} heightClass="h-[210px]" />
      </div>

      {/* Per-chart start month & dual year slider */}
      <div className="mt-3 pt-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--b-border)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--b-muted)' }}>
            <span>Start at 100 in</span>
            <select
              value={m}
              aria-label={`Start month for ${title}`}
              onChange={(e) => onOverrideChange(indexKey, { ...o, m: Number(e.target.value) })}
              className="rounded-md border px-1.5 py-0.5 text-xs"
              style={{
                background: 'var(--b-bg)',
                borderColor: mineM ? 'var(--b-accent)' : 'var(--b-border)',
                color: 'var(--b-text)',
                fontWeight: mineM ? 600 : 400,
              }}
            >
              {MON.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <span className="font-mono-num text-[11.5px]" style={{ color: 'var(--b-muted)' }}>
            Years:{' '}
            <strong style={{ color: 'var(--b-text)' }}>
              {dispY0 === dispY1 ? dispY0 : `${dispY0} – ${dispY1}`}
            </strong>{' '}
            ({dispY1 - dispY0 + 1} year{dispY1 > dispY0 ? 's' : ''}
            {mineY ? ', this graph only' : ''})
          </span>
        </div>
        <DualYearSlider
          min={lo}
          max={hi}
          y0={dispY0}
          y1={dispY1}
          ariaLabelPrefix={title}
          onChange={(ny0, ny1) => onOverrideChange(indexKey, { ...o, y0: ny0, y1: ny1 })}
        />
      </div>
    </section>
  );
}

/* -------------------- Main Page -------------------- */
export default function MttMetricsPage() {
  const { colorMode, setPageTitle } = useBourse();
  const dark = colorMode === 'dark';
  const theme = useMemo(() => getTheme(dark), [dark]);

  const [data, setData] = useState<MttData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPageTitle('MTT metrics');
  }, [setPageTitle]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadMtt()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load MTT metrics data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Reconstruct daily SPX series once data arrives
  const spx = useMemo<SpxSeries | null>(() => {
    const s = data?.spx;
    if (!s || !s.c || !s.c.length) return null;
    const day = [s.d0];
    s.dd.forEach((g) => day.push(day[day.length - 1] + g));
    const ym = day.map((e) => {
      const d = new Date(e * 864e5);
      return d.getUTCFullYear() * 12 + d.getUTCMonth();
    });
    return { c: s.c, day, ym, n: s.c.length };
  }, [data]);

  // Seasonality bounds
  const seasBounds = useMemo(() => {
    const seas = data?.seasonality || {};
    const keys = Object.keys(seas);
    if (!keys.length) return { syAll: 1928, syMin: 1972, syMax: 2025 };
    const firsts = keys.map((k) => seas[k].first_year).sort((a, b) => a - b);
    const syAll = firsts[0];
    const syMin = firsts.length > 1 ? firsts[1] : firsts[0];
    const syMax = Math.max(...keys.map((k) => seas[k].first_year + seas[k].paths.length - 1));
    return { syAll, syMin, syMax };
  }, [data]);

  const [period, setPeriod] = useState<PeriodState>({ y0: 1928, y1: 2025, preset: 'max', m: 0 });
  const [own, setOwn] = useState<Record<string, OwnOverride>>({});
  const [periodInit, setPeriodInit] = useState(false);

  // Initialize shared period & per-chart overrides from localStorage once data loads
  useEffect(() => {
    if (!data || periodInit) return;
    const { syAll, syMin, syMax } = seasBounds;
    const nextPeriod: PeriodState = { y0: syAll, y1: syMax, preset: 'max', m: 0 };
    try {
      const sv = JSON.parse(localStorage.getItem('mttPeriod') || 'null');
      if (sv && sv.m >= 0 && sv.m <= 11) nextPeriod.m = Math.round(sv.m);
      if (sv && sv.preset in PRESETS) {
        nextPeriod.preset = sv.preset;
        const n = PRESETS[sv.preset];
        if (n) nextPeriod.y0 = syMax - n + 1;
      } else if (sv && sv.y0 >= syMin && sv.y1 <= syMax && sv.y0 <= sv.y1) {
        nextPeriod.y0 = sv.y0;
        nextPeriod.y1 = sv.y1;
        nextPeriod.preset = null;
      }
    } catch {
      // ignore
    }
    setPeriod(nextPeriod);

    const nextOwn: Record<string, OwnOverride> = {};
    try {
      const so = JSON.parse(localStorage.getItem('mttSeasOwn') || 'null') || {};
      const seas = data.seasonality || {};
      for (const k of Object.keys(so)) {
        const s = seas[k];
        if (!s) continue;
        const last = s.first_year + s.paths.length - 1;
        const o: OwnOverride = {};
        if (so[k].y0 >= s.first_year && so[k].y1 <= last && so[k].y0 <= so[k].y1) {
          o.y0 = so[k].y0;
          o.y1 = so[k].y1;
        }
        if (so[k].m >= 0 && so[k].m <= 11) o.m = Math.round(so[k].m);
        if (Object.keys(o).length) nextOwn[k] = o;
      }
    } catch {
      // ignore
    }
    setOwn(nextOwn);
    setPeriodInit(true);
  }, [data, periodInit, seasBounds]);

  const applySharedPeriod = (next: PeriodState, clearKind: 'years' | 'month' | 'all') => {
    setPeriod(next);
    try {
      localStorage.setItem('mttPeriod', JSON.stringify(next));
    } catch {
      // ignore
    }
    setOwn((prev) => {
      const updated: Record<string, OwnOverride> = {};
      for (const k of Object.keys(prev)) {
        const copy: OwnOverride = { ...prev[k] };
        if (clearKind === 'all' || clearKind === 'years') {
          delete copy.y0;
          delete copy.y1;
        }
        if (clearKind === 'all' || clearKind === 'month') {
          delete copy.m;
        }
        if (Object.keys(copy).length) updated[k] = copy;
      }
      try {
        localStorage.setItem('mttSeasOwn', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleOwnChange = (key: string, nextVal: OwnOverride) => {
    setOwn((prev) => {
      const updated = { ...prev, [key]: nextVal };
      try {
        localStorage.setItem('mttSeasOwn', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  // Up-months state
  const moBounds = useMemo(() => {
    const mo = data?.monthly;
    if (!mo || !mo.ret || !mo.ret.length) return { min: 1928, max: 2026 };
    return {
      min: mo.y0,
      max: mo.y0 + Math.floor((mo.m0 - 1 + mo.ret.length - 1) / 12),
    };
  }, [data]);

  const [upPeriods, setUpPeriods] = useState({ a0: 1928, a1: 1949, b0: 1950, b1: 2026 });
  const [upInit, setUpInit] = useState(false);

  useEffect(() => {
    if (!data?.monthly || upInit) return;
    const def = { a0: moBounds.min, a1: 1949, b0: 1950, b1: moBounds.max };
    try {
      const sv = JSON.parse(localStorage.getItem('mttUpMonths') || 'null');
      if (sv) {
        (['a0', 'a1', 'b0', 'b1'] as const).forEach((k) => {
          if (sv[k] >= moBounds.min && sv[k] <= moBounds.max) def[k] = sv[k];
        });
        if (def.a0 > def.a1) def.a0 = def.a1;
        if (def.b0 > def.b1) def.b0 = def.b1;
      }
    } catch {
      // ignore
    }
    setUpPeriods(def);
    setUpInit(true);
  }, [data, moBounds, upInit]);

  const updateUpPeriods = (next: typeof upPeriods) => {
    setUpPeriods(next);
    try {
      localStorage.setItem('mttUpMonths', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Interactive Tables state (200-day & December)
  const [tblCfg, setTblCfg] = useState<TableCfg>(() => {
    try {
      return { ...TABLE_DEF, ...JSON.parse(localStorage.getItem('mttTables') || '{}') };
    } catch {
      return { ...TABLE_DEF };
    }
  });

  const updateTblCfg = (patch: Partial<TableCfg>) => {
    setTblCfg((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('mttTables', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Interactive Event / Midterm chart state
  const [evCfg, setEvCfg] = useState<EventCfg>({
    date: '',
    years: 'cycle',
    since: 1974,
    before: 88,
    after: 80,
  });
  const [evInit, setEvInit] = useState(false);

  useEffect(() => {
    if (!data || evInit) return;
    const base: EventCfg = {
      date: evDefaultDate(spx, 'midterm'),
      years: 'cycle',
      since: 1974,
      before: 88,
      after: 80,
    };
    try {
      const sv = JSON.parse(localStorage.getItem('mttEvent') || '{}');
      Object.assign(base, sv);
      if (!/^\d{4}-\d\d-\d\d$/.test(base.date || '')) {
        base.date = evDefaultDate(spx, 'midterm');
      }
    } catch {
      // ignore
    }
    setEvCfg(base);
    setEvInit(true);
  }, [data, spx, evInit]);

  const updateEvCfg = (next: EventCfg) => {
    setEvCfg(next);
    try {
      localStorage.setItem('mttEvent', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  /* -------------------- Computed Sections -------------------- */

  // 1. Up months chart + table
  const upMonthsData = useMemo(() => {
    const mo = data?.monthly;
    if (!mo || !mo.ret || !mo.ret.length) return null;

    const upShare = (y0: number, y1: number) => {
      const out = MONTHS.map(() => ({ up: 0, n: 0, pct: null as number | null }));
      mo.ret.forEach((v, i) => {
        const k = mo.m0 - 1 + i;
        const y = mo.y0 + Math.floor(k / 12);
        if (y < y0 || y > y1 || v == null) return;
        const o = out[k % 12];
        o.n++;
        if (v > 0) o.up++;
      });
      out.forEach((o) => {
        o.pct = o.n ? (100 * o.up) / o.n : null;
      });
      return out;
    };

    const A = upShare(upPeriods.a0, upPeriods.a1);
    const Bp = upShare(upPeriods.b0, upPeriods.b1);
    const nm = (a: number, b: number) => (a === b ? String(a) : `${a}–${b}`);
    const la = nm(upPeriods.a0, upPeriods.a1);
    const lb = nm(upPeriods.b0, upPeriods.b1);

    const best = (s: typeof A) =>
      s.reduce((m, o, i) => (o.pct != null && (m < 0 || o.pct > (s[m].pct ?? -1)) ? i : m), -1);
    const worst = (s: typeof A) =>
      s.reduce((m, o, i) => (o.pct != null && (m < 0 || o.pct < (s[m].pct ?? 999)) ? i : m), -1);
    const say = (s: typeof A, l: string) =>
      best(s) < 0
        ? `${l}: no complete month`
        : `${l}: best ${MONTHS[best(s)]} (${s[best(s)].pct!.toFixed(0)}%), worst ${MONTHS[worst(s)]} (${s[worst(s)].pct!.toFixed(0)}%)`;

    const caption = `Share of years in which the S&P 500 ended the month higher than it started (price return, complete months only) · ${say(A, la)} · ${say(Bp, lb)}`;

    const hatchBg = makeHatchPattern(theme.ink2);
    const notes: NoteItem[] = [{ type: 'hline', y: 50, color: theme.ink2 }];

    const config: ChartConfiguration = {
      type: 'bar',
      data: {
        labels: [...MONTHS],
        datasets: [
          {
            label: la,
            data: A.map((o) => o.pct),
            backgroundColor: theme.ink,
            borderColor: theme.ink,
            borderWidth: 1,
            categoryPercentage: 0.62,
            barPercentage: 0.92,
          },
          {
            label: lb,
            data: Bp.map((o) => o.pct),
            backgroundColor: hatchBg,
            borderColor: theme.ink2,
            borderWidth: 1,
            categoryPercentage: 0.62,
            barPercentage: 0.92,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true,
            align: 'start',
            labels: { color: theme.ink2, boxWidth: 18, boxHeight: 10, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: (i) => {
                const o = (i.datasetIndex ? Bp : A)[i.dataIndex];
                return `${i.dataset.label}: ${
                  o.pct == null ? 'no data' : `${o.pct.toFixed(0)}% (${o.up} of ${o.n} years)`
                }`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: theme.ink2, autoSkip: false, maxRotation: 0, font: { size: 10 } },
          },
          y: {
            min: 0,
            max: 100,
            ticks: { color: theme.ink2, stepSize: 10, callback: (v) => `${v}%` },
            grid: { color: theme.grid },
            title: { display: true, text: 'Share of up months', color: theme.ink2 },
          },
        },
      },
      plugins: [makeNotesPlugin(notes, theme), makeBarLabelsPlugin((v) => `${v.toFixed(0)}%`, theme.ink2)],
    };

    const maxYrs = (s: typeof A) => Math.max(...s.map((o) => o.n));
    return { A, Bp, la, lb, maxA: maxYrs(A), maxB: maxYrs(Bp), caption, config };
  }, [data, upPeriods, theme]);

  // 2. Breadth chart
  const breadthData = useMemo(() => {
    const b = data?.breadth || [];
    if (!b.length) return null;
    const last = b[b.length - 1];
    const low = b.reduce((a, p) => (p[1] < a[1] ? p : a));
    const dateOf = (e: number) => new Date(e * 864e5);
    const ticks: number[] = [];
    const d0 = dateOf(b[0][0]);
    for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth() + 1; Date.UTC(y, m, 1) / 864e5 <= last[0]; m += 2) {
      if (m > 11) {
        m -= 12;
        y++;
      }
      ticks.push(Date.UTC(y, m, 1) / 864e5);
    }
    const yMin = Math.max(1, Math.min(7, Math.floor(low[1] - 1)));
    const notes: NoteItem[] = [{ type: 'hline', y: last[1], color: theme.blue, label: last[1].toFixed(2) }];

    const config: ChartConfiguration = {
      type: 'line',
      data: {
        datasets: [
          {
            data: b.map((p) => ({ x: p[0], y: p[1] })),
            borderColor: theme.red,
            backgroundColor: theme.redFill,
            borderWidth: 1.3,
            fill: 'start',
            pointRadius: 0,
            pointHitRadius: 6,
            tension: 0,
            parsing: false,
          } as ChartDataset<'line', { x: number; y: number }[]>,
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => (items[0]?.parsed.x != null ? edate(items[0].parsed.x) : ''),
              label: (item) => (item.parsed.y != null ? `${item.parsed.y.toFixed(1)}%` : '–'),
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: b[0][0] - 3,
            max: last[0] + 4,
            afterBuildTicks: (s) => {
              s.ticks = ticks.map((v) => ({ value: v }));
            },
            ticks: {
              color: theme.ink2,
              callback: (v) => {
                const d = dateOf(Number(v));
                return `${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
              },
              autoSkip: false,
              maxRotation: 0,
            },
            grid: { color: theme.grid },
          },
          y: {
            type: 'logarithmic',
            position: 'right',
            min: yMin,
            max: 110,
            afterBuildTicks: (s) => {
              s.ticks = [5, 7, 10, 15, 20, 25, 30, 35, 45, 55, 65, 80, 95]
                .filter((v) => v >= yMin)
                .map((v) => ({ value: v }));
            },
            ticks: { color: theme.ink2, callback: (v) => String(v), autoSkip: false },
            grid: { color: theme.grid },
          },
        },
      },
      plugins: [makeNotesPlugin(notes, theme)],
    };

    return { last, low, config };
  }, [data, theme]);

  // 3. FMS tech allocation chart
  const fmsData = useMemo(() => {
    const f = data?.fms;
    if (!f || !f.values?.length) return null;
    const v = f.values;
    const lab = f.months.map((m) => `${MON[Number(m.slice(5)) - 1]} '${m.slice(2, 4)}`);
    const n = v.length - 1;
    const latestVal = v[n] ?? 0;
    let lowBefore: string | null = null;
    for (let i = n - 1; i >= 0; i--) {
      const vi = v[i];
      if (vi != null && vi <= latestVal) {
        lowBefore = lab[i];
        break;
      }
    }

    const config: ChartConfiguration = {
      type: 'bar',
      data: {
        labels: lab,
        datasets: [
          {
            data: v,
            backgroundColor: v.map((_, i) => (i === n ? theme.hl : theme.navy)),
            barPercentage: 1,
            categoryPercentage: 0.92,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (i) => {
                const y = i.parsed.y;
                if (y == null) return '–';
                return `${y > 0 ? '+' : ''}${y.toFixed(0)} ppt`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: theme.ink2,
              autoSkip: false,
              maxRotation: 0,
              callback(val) {
                const l = this.getLabelForValue(Number(val));
                return l.startsWith('Jan') && Number(l.slice(-2)) % 2 === 0 ? l.slice(-3) : null;
              },
            },
          },
          y: {
            min: -40,
            max: 40,
            ticks: { color: theme.ink2, stepSize: 10 },
            grid: { color: theme.grid },
          },
        },
      },
    };

    return { latestLabel: lab[n], latestVal, lowBefore, config };
  }, [data, theme]);

  // 4. Interactive 200-day cross table (recomputed live from SPX)
  const table200Data = useMemo(() => {
    const side = tblCfg.dir === 'below' ? 'above' : 'below';
    const other = tblCfg.dir;
    if (spx) {
      const { c, day, n } = spx;
      const L = tblCfg.ma;
      const year = (i: number) => new Date(day[i] * 864e5).getUTCFullYear();
      const rows: (string | number | null)[][] = [];
      let sum = 0;
      let run = 0;
      let prior = false;
      for (let i = 0; i < n; i++) {
        sum += c[i];
        if (i >= L) sum -= c[i - L];
        if (i < L - 1) continue;
        const above = c[i] > sum / L;
        prior = tblCfg.dir === 'below' ? above : !above;
        if (prior) {
          run++;
          continue;
        }
        if (run >= tblCfg.run && year(i) >= tblCfg.since) {
          const fwd = FWD.map((k) => (i + k < n ? r1((c[i + k] / c[i] - 1) * 100) : null));
          const dd = DDW.map((k) =>
            i + k < n ? r1(Math.min(0, (Math.min(...c.slice(i + 1, i + k + 1)) / c[i] - 1) * 100)) : null
          );
          rows.push([edate(day[i]), run, ...fwd, ...dd]);
        }
        run = 0;
      }
      const cols = [...FWD, ...DDW].map((_, j) =>
        rows.map((r) => r[2 + j]).filter((v): v is number => typeof v === 'number')
      );
      const signal = stat3(cols, '');
      signal[2] = signal[2].map((v, j) => (j > 5 ? null : v));
      const bcols = FWD.map((k) => {
        const a: number[] = [];
        for (let i = 0; i + k < n; i++) {
          if (year(i) >= tblCfg.since) a.push((c[i + k] / c[i] - 1) * 100);
        }
        return a;
      });
      const baseline = stat3(bcols, '').map((r) => [...r, null, null, null]);
      const nowText = prior
        ? `${side} its ${tblCfg.ma}-day average for ${run} sessions`
        : `${other} its ${tblCfg.ma}-day average`;
      return {
        rows,
        signal,
        baseline,
        n: rows.length,
        n12: rows.filter((r) => r[6] != null).length,
        side,
        other,
        nowText,
      };
    }

    const fb = data?.t200;
    if (!fb) return null;
    return {
      rows: fb.rows.map((r) => [mdyToDmy(r[0]), ...r.slice(1)]),
      signal: fb.signal,
      baseline: fb.baseline,
      n: fb.n,
      n12: fb.n12,
      side,
      other,
      nowText: fb.above_now
        ? `above its 200-day average for ${fb.days_above_now} sessions`
        : 'below its 200-day average',
    };
  }, [spx, data, tblCfg]);

  // 5. Interactive December / monthly setup table (recomputed live from SPX)
  const tableDecData = useMemo(() => {
    if (spx) {
      const { c, ym, n } = spx;
      const end = new Map<number, number>();
      for (let i = 0; i < n; i++) end.set(ym[i], c[i]);
      const lastYm = ym[n - 1];
      const ret = (m: number) =>
        m < lastYm && end.has(m) && end.has(m - 1) ? (end.get(m)! / end.get(m - 1)! - 1) * 100 : null;
      const offs: number[] = [];
      for (let j = tblCfg.k; j >= 0; j--) offs.push(-j);
      const ok = tblCfg.sign === 'down' ? (v: number) => v < 0 : (v: number) => v > 0;
      const rows: (number | null)[][] = [];
      const all: number[][] = offs.map(() => []);
      for (let y = tblCfg.since; y <= Math.floor(lastYm / 12) + 1; y++) {
        const v = offs.map((o) => ret(y * 12 + tblCfg.month + o));
        v.forEach((x, j) => {
          if (x != null) all[j].push(x);
        });
        const cond = v.slice(0, tblCfg.k);
        if (cond.every((x): x is number => x != null && ok(x))) {
          rows.push([y, ...v.map((x) => (x == null ? null : r1(x)))]);
        }
      }
      const cols = offs.map((_, j) =>
        rows.map((r) => r[1 + j]).filter((x): x is number => typeof x === 'number')
      );
      const heads = offs.map((o) => MONTHS[(tblCfg.month + o + 120) % 12]);
      return {
        rows,
        stats: stat3(cols, ''),
        all: stat3(all, 'All Years '),
        heads,
        crosses: tblCfg.month - tblCfg.k < 0,
      };
    }

    const fb = data?.dec;
    if (!fb) return null;
    return {
      rows: fb.rows,
      stats: fb.stats,
      all: fb.all,
      heads: ['September', 'October', 'November', 'December'],
      crosses: false,
    };
  }, [spx, data, tblCfg]);

  // 6. Interactive Event / Midterm elections chart (recomputed live from SPX)
  const eventChartData = useMemo(() => {
    let m: MidtermData | null = null;
    if (spx && /^\d{4}-\d\d-\d\d$/.test(evCfg.date)) {
      const { c, day, n } = spx;
      const B = evCfg.before;
      const A = evCfg.after;
      const [y0, m0, d0] = evCfg.date.split('-').map(Number);
      const election = m0 === 11 && d0 === electionDay(y0);
      const at = (e: number) => {
        let lo = 0;
        let hi = n - 1;
        let k = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (day[mid] <= e) {
            k = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        return k;
      };
      const anchorDay = (y: number) => Date.UTC(y, m0 - 1, election ? electionDay(y) : d0) / 864e5;
      const path = (i: number) => {
        const p: (number | null)[] = [];
        for (let j = i - B; j <= Math.min(n - 1, i + A); j++) {
          p.push(j < 0 ? null : (c[j] / c[i] - 1) * 100);
        }
        return p;
      };
      const lastY = new Date(day[n - 1] * 864e5).getUTCFullYear();
      const years: number[] = [];
      const paths: number[][] = [];
      let ref = -1;
      for (let y = Math.max(evCfg.since, 1950); y <= lastY; y++) {
        if (y === y0 || (evCfg.years === 'cycle' && (((y - y0) % 4) + 4) % 4 !== 0)) continue;
        const e = anchorDay(y);
        const i = at(e);
        if (e > day[n - 1] || i - B < 0 || i + A >= n) continue;
        years.push(y);
        paths.push(path(i) as number[]);
        ref = i;
      }
      const col = (k: number) => paths.map((p) => p[k]).sort((a, b) => a - b);
      const q = (s: number[], f: number) => {
        const pos = (s.length - 1) * f;
        const lo = Math.floor(pos);
        return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (pos - lo);
      };
      const kind = evKind(evCfg.date);
      const built: MidtermData = {
        before: B,
        after: A,
        years,
        election,
        kind,
        median: [],
        average: [],
        upper: [],
        lower: [],
        label: election ? 'Election Day' : `${p2(d0)}-${p2(m0)}`,
        full: longDate(evCfg.date),
        ticks: [],
      };
      if (paths.length) {
        for (let k = 0; k <= B + A; k++) {
          const s = col(k);
          built.median.push(q(s, 0.5));
          built.average.push(s.reduce((t, v) => t + v, 0) / s.length);
          built.upper.push(q(s, 0.9));
          built.lower.push(q(s, 0.1));
        }
      }
      const e0 = anchorDay(y0);
      if (e0 <= day[n - 1]) {
        const i = at(e0);
        if (i >= 0) {
          built.current = {
            year: y0,
            path: path(i).filter((v): v is number => v != null),
          };
          built.shift = Math.max(0, B - i);
          if (i + A < n || ref < 0) ref = i;
        }
      } else {
        built.ahead = true;
      }
      if (ref >= 0) {
        for (let k = -B + 1; k <= A; k++) {
          const j = ref + k;
          if (j < 1 || j >= n) continue;
          const a = new Date(day[j] * 864e5);
          const b = new Date(day[j - 1] * 864e5);
          if (a.getUTCMonth() !== b.getUTCMonth()) {
            built.ticks!.push([k, MON[a.getUTCMonth()]]);
          }
        }
      }
      m = built;
    } else if (data?.midterm) {
      m = {
        election: true,
        kind: 'midterm',
        label: 'Election Day',
        full: 'Election Day',
        ticks: [
          [-87, 'Jul'],
          [-65, 'Aug'],
          [-44, 'Sep'],
          [-23, 'Oct'],
          [-2, 'Nov'],
          [19, 'Dec'],
          [40, 'Jan'],
          [61, 'Feb'],
        ],
        ...data.midterm,
      };
    }

    if (!m) return null;

    const x0 = -m.before;
    const seq = (arr: number[], start: number) => arr.map((v, i) => ({ x: start + i, y: v }));
    const has = m.median.length > 0;
    const ds: ChartDataset<'line', { x: number; y: number }[]>[] = has
      ? [
          {
            label: '90th %ile',
            data: seq(m.upper, x0),
            borderColor: 'transparent',
            backgroundColor: 'transparent',
            borderWidth: 0,
            pointRadius: 0,
            parsing: false,
          },
          {
            label: '10th %ile',
            data: seq(m.lower, x0),
            borderColor: 'transparent',
            backgroundColor: theme.band,
            fill: '-1',
            borderWidth: 0,
            pointRadius: 0,
            parsing: false,
          },
          {
            label: 'Median',
            data: seq(m.median, x0),
            borderColor: theme.navy,
            backgroundColor: theme.navy,
            borderWidth: 2,
            pointRadius: 0,
            pointHitRadius: 6,
            parsing: false,
          },
          {
            label: 'Average',
            data: seq(m.average, x0),
            borderColor: theme.green,
            backgroundColor: theme.green,
            borderWidth: 2,
            pointRadius: 0,
            pointHitRadius: 6,
            parsing: false,
          },
        ]
      : [];

    let curNote = '';
    if (m.current && m.current.path.length) {
      const p = m.current.path;
      const startOffset = x0 + (m.shift || 0);
      const k = startOffset + p.length - 1;
      ds.push({
        label: String(m.current.year),
        data: seq(p, startOffset),
        borderColor: theme.now,
        backgroundColor: theme.now,
        borderWidth: 2.2,
        pointRadius: 0,
        pointHitRadius: 6,
        parsing: false,
      });
      const medIdx = k - x0;
      curNote =
        ` · ${m.current.year}: ${signPct(p[p.length - 1])} ` +
        `${k >= 0 ? `${k} sessions after` : `${-k} sessions before`} ${
          m.election ? 'Election Day' : m.full
        }` +
        (has && m.median[medIdx] != null ? `, against a median of ${signPct(m.median[medIdx])}` : '');
    } else if (m.ahead) {
      curNote = ` · ${m.full} is still ahead: only the other years are shown`;
    }

    const which = !spx
      ? 'midterm years'
      : evCfg.years !== 'cycle'
        ? 'every other year'
        : m.kind === 'custom'
          ? 'same year of the 4-year election cycle'
          : `${EV_KIND[m.kind || 'midterm'].name} election years`;

    const caption =
      (has
        ? `S&P 500, % change against the close of ${
            m.election ? 'Election Day' : `${m.label} (or the last session before it)`
          }, ${which} ${m.years[0]}–${m.years[m.years.length - 1]} (${m.years.length}) · band = 10th to 90th percentile`
        : 'No other year has a complete window with these settings') + curNote;

    const allVals = [...m.upper, ...m.lower, ...(m.current ? m.current.path : [])];
    const minY = allVals.length ? Math.min(-20, 5 * Math.floor(Math.min(...allVals) / 5)) : -20;
    const maxY = allVals.length ? Math.max(20, 5 * Math.ceil(Math.max(...allVals) / 5)) : 20;
    const ticks = m.ticks || [];
    const tv = ticks.map((t) => t[0]);
    const notes: NoteItem[] = [
      { type: 'vline', x: 0, label: m.label || 'Election Day', top: 40 },
      { type: 'hline', y: 0, color: theme.axis },
    ];

    const config: ChartConfiguration = {
      type: 'line',
      data: { datasets: ds },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true,
            align: 'start',
            labels: {
              color: theme.ink2,
              boxWidth: 18,
              boxHeight: 2,
              filter: (l) => !/%ile/.test(l.text),
            },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const x = items[0]?.parsed.x;
                if (x == null) return '';
                return x === 0
                  ? m!.label || 'Election Day'
                  : `${Math.abs(x)} sessions ${x < 0 ? 'before' : 'after'}`;
              },
              label: (item) =>
                `${item.dataset.label ? item.dataset.label + ': ' : ''}${
                  item.parsed.y != null ? signPct(item.parsed.y) : '–'
                }`,
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            min: x0,
            max: m.after,
            afterBuildTicks: (s) => {
              s.ticks = tv.map((v) => ({ value: v }));
            },
            ticks: {
              color: theme.ink2,
              callback: (v) => (ticks[tv.indexOf(Number(v))] || [0, ''])[1],
              autoSkip: false,
              maxRotation: 0,
            },
            grid: { color: theme.grid },
          },
          y: {
            min: minY,
            max: maxY,
            ticks: {
              color: theme.ink2,
              stepSize: 5,
              callback: (v) => {
                const num = Number(v);
                return num < 0 ? `(${Math.abs(num)})%` : `${num}%`;
              },
            },
            grid: { color: theme.grid },
          },
        },
      },
      plugins: [makeNotesPlugin(notes, theme)],
    };

    return { caption, config };
  }, [spx, data, evCfg, theme]);

  if (loading) {
    return (
      <div
        className="rounded-[14px] border p-8 text-center text-sm"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
      >
        Loading MTT metrics data…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className="rounded-[14px] border p-5 text-sm"
        style={{ background: theme.warnBg, color: theme.warnInk, borderColor: 'var(--b-border)' }}
      >
        {error || 'No data yet: data/mtt.js is missing. Run scripts/fetch_mtt.py then scripts/build_mtt.py.'}
      </div>
    );
  }

  const maxSpxYear = spx ? new Date(spx.day[spx.n - 1] * 864e5).getUTCFullYear() : 2026;
  const maxEvDate = spx ? isoOf(spx.day[spx.n - 1] + 366) : '2027-12-31';
  const curEvKind = evKind(evCfg.date);

  const decTarget = tableDecData ? tableDecData.heads[tableDecData.heads.length - 1] : 'December';
  const decBefore = tableDecData ? tableDecData.heads.slice(0, -1) : ['September', 'October', 'November'];
  const decList =
    decBefore.length > 1
      ? `${decBefore.slice(0, -1).join(', ')} and ${decBefore[decBefore.length - 1]}`
      : decBefore[0];

  const inputStyle: React.CSSProperties = {
    background: 'var(--b-bg)',
    borderColor: 'var(--b-border)',
    color: 'var(--b-text)',
  };

  return (
    <div className="space-y-6">
      {/* Dual-handle slider CSS */}
      <style>{`
        .mtt-dual-range { position: relative; height: 22px; }
        .mtt-dual-track { position: absolute; left: 9px; right: 9px; top: 9px; height: 4px; border-radius: 2px; background: var(--b-border); }
        .mtt-dual-fill { position: absolute; top: 0; bottom: 0; background: var(--b-accent); border-radius: 2px; }
        .mtt-dual-range input[type=range] { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: 22px; margin: 0; background: none; pointer-events: none; -webkit-appearance: none; appearance: none; }
        .mtt-dual-range input[type=range]::-webkit-slider-runnable-track { background: none; height: 22px; }
        .mtt-dual-range input[type=range]::-moz-range-track { background: none; }
        .mtt-dual-range input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; pointer-events: auto; width: 16px; height: 16px; margin-top: 3px; border-radius: 50%; background: var(--b-accent); border: 2px solid var(--b-surface); box-shadow: 0 0 0 1px var(--b-accent); cursor: grab; }
        .mtt-dual-range input[type=range]::-moz-range-thumb { pointer-events: auto; width: 14px; height: 14px; border-radius: 50%; background: var(--b-accent); border: 2px solid var(--b-surface); box-shadow: 0 0 0 1px var(--b-accent); cursor: grab; }
      `}</style>

      {/* Header & Stamp */}
      <div>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
          Year-end seasonality, breadth and positioning, and the impact around an event
        </h1>
        <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--b-muted)' }}>
          The graphs of a Le Podcast de la Bourse video, rebuilt from their underlying data and
          recomputed on every data refresh (weekdays, after the US close). Orange lines show where
          the current year or cycle stands.
        </p>
        <div
          className="inline-flex flex-wrap items-center rounded-full px-3 py-1 text-xs font-medium mt-3 font-mono-num"
          style={{
            background: theme.warnBg,
            color: theme.warnInk,
            border: `1px solid ${dark ? 'rgba(251, 191, 36, 0.25)' : '#FDE68A'}`,
          }}
        >
          Data through {longDate(data.asof)} · S&amp;P 500{' '}
          {data.sp500.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          {data.generated_at && (
            <>
              {' · '}rebuilt {longDate(data.generated_at.slice(0, 10))}
              {data.generated_at.slice(10)}
            </>
          )}
          {data.stale && data.stale.length > 0 && ` · not refreshed this time: ${data.stale.join(', ')}`}
        </div>
      </div>

      {/* Stale-data warning banner */}
      {data.stale && data.stale.length > 0 && (
        <div
          className="rounded-[12px] border px-4 py-3 text-sm flex items-start gap-2.5"
          style={{
            background: theme.warnBg,
            color: theme.warnInk,
            borderColor: dark ? 'rgba(251, 191, 36, 0.3)' : '#FDE68A',
          }}
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <strong>Partial refresh warning:</strong> the following datasets could not be refreshed on
            the last run and show their previous values: <strong>{data.stale.join(', ')}</strong>.
          </div>
        </div>
      )}

      {/* ==================== SECTION 1: SEASONALITY ==================== */}
      <div className="space-y-3">
        <h3
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--b-muted)' }}
        >
          Seasonality — average path of the year
        </h3>

        {/* Shared seasonality controls */}
        <section
          className="rounded-[14px] border p-4 shadow-xs space-y-3"
          style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
        >
          {/* Presets + summary */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-lg border overflow-hidden"
              style={{ borderColor: 'var(--b-border)' }}
            >
              {Object.entries(PRESETS)
                .filter(([, n]) => !n || n <= seasBounds.syMax - seasBounds.syMin + 1)
                .map(([k, n]) => {
                  const active = period.preset === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        applySharedPeriod(
                          {
                            ...period,
                            y0: n ? seasBounds.syMax - n + 1 : seasBounds.syAll,
                            y1: seasBounds.syMax,
                            preset: k,
                          },
                          'years'
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium cursor-pointer border-r last:border-r-0 transition-colors"
                      style={{
                        borderColor: 'var(--b-border)',
                        background: active ? 'var(--b-accent)' : 'transparent',
                        color: active ? '#FFFFFF' : 'var(--b-muted)',
                      }}
                    >
                      {k === 'max' ? 'All years' : `Last ${n}`}
                    </button>
                  );
                })}
            </div>
            <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Years averaged:{' '}
              <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                {period.preset === 'max'
                  ? 'every year each index has'
                  : period.y0 === period.y1
                    ? period.y0
                    : `${period.y0} – ${period.y1}`}
              </strong>{' '}
              <span className="font-mono-num">
                {period.preset === 'max'
                  ? `(S&P 500 from ${seasBounds.syAll})`
                  : `(${period.y1 - period.y0 + 1} year${period.y1 > period.y0 ? 's' : ''})`}
              </span>
            </span>
          </div>

          {/* 12-month start selector + Reset */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Start at 100 in
            </span>
            <div
              className="inline-flex flex-wrap rounded-lg border overflow-hidden"
              style={{ borderColor: 'var(--b-border)' }}
            >
              {MON.map((name, idx) => {
                const active = period.m === idx;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => applySharedPeriod({ ...period, m: idx }, 'month')}
                    className="px-2 py-1 text-xs font-medium cursor-pointer border-r last:border-r-0 transition-colors"
                    style={{
                      borderColor: 'var(--b-border)',
                      background: active ? 'var(--b-accent)' : 'transparent',
                      color: active ? '#FFFFFF' : 'var(--b-muted)',
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              title="Back to January and all years, on every graph"
              onClick={() =>
                applySharedPeriod(
                  { y0: seasBounds.syAll, y1: seasBounds.syMax, preset: 'max', m: 0 },
                  'all'
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--b-border)', color: 'var(--b-text)', background: 'var(--b-surface-alt)' }}
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          {/* Shared dual-handle slider */}
          <DualYearSlider
            min={seasBounds.syMin}
            max={seasBounds.syMax}
            y0={Math.max(period.y0, seasBounds.syMin)}
            y1={period.y1}
            ariaLabelPrefix="Shared seasonality years"
            onChange={(ny0, ny1) =>
              applySharedPeriod({ ...period, y0: ny0, y1: ny1, preset: null }, 'years')
            }
          />
        </section>

        <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
          Index, 100 at the last close before the start month, then the 12 months that follow · teal
          = average of the windows starting in the selected years, orange = the window in progress ·
          each index uses the selected years it has
        </p>

        {/* 10 Seasonality Index Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
          {SEAS_LIST.map(({ key, title }) => {
            const entry = data.seasonality?.[key];
            if (!entry) return null;
            return (
              <SeasonalityCard
                key={key}
                indexKey={key}
                title={title}
                entry={entry}
                sharedPeriod={period}
                override={own[key]}
                onOverrideChange={handleOwnChange}
                theme={theme}
              />
            );
          })}
        </div>
      </div>

      {/* ==================== SECTION 2: SHARE OF UP MONTHS ==================== */}
      {upMonthsData && (
        <section
          className="rounded-[14px] border p-4 sm:p-5 shadow-xs space-y-4"
          style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
        >
          <div>
            <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
              S&amp;P 500 seasonality: share of up months, two periods compared
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
              {upMonthsData.caption}
            </p>
          </div>

          {/* Two dual-handle period sliders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="space-y-1">
              <div className="text-xs" style={{ color: 'var(--b-muted)' }}>
                Period 1 (solid bars):{' '}
                <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                  {upPeriods.a0 === upPeriods.a1 ? upPeriods.a0 : `${upPeriods.a0} – ${upPeriods.a1}`}
                </strong>{' '}
                <span className="font-mono-num">
                  ({upPeriods.a1 - upPeriods.a0 + 1} year{upPeriods.a1 > upPeriods.a0 ? 's' : ''})
                </span>
              </div>
              <DualYearSlider
                min={moBounds.min}
                max={moBounds.max}
                y0={upPeriods.a0}
                y1={upPeriods.a1}
                ariaLabelPrefix="Period 1"
                onChange={(a0, a1) => updateUpPeriods({ ...upPeriods, a0, a1 })}
              />
            </div>

            <div className="space-y-1">
              <div className="text-xs" style={{ color: 'var(--b-muted)' }}>
                Period 2 (hatched bars):{' '}
                <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                  {upPeriods.b0 === upPeriods.b1 ? upPeriods.b0 : `${upPeriods.b0} – ${upPeriods.b1}`}
                </strong>{' '}
                <span className="font-mono-num">
                  ({upPeriods.b1 - upPeriods.b0 + 1} year{upPeriods.b1 > upPeriods.b0 ? 's' : ''})
                </span>
              </div>
              <DualYearSlider
                min={moBounds.min}
                max={moBounds.max}
                y0={upPeriods.b0}
                y1={upPeriods.b1}
                ariaLabelPrefix="Period 2"
                onChange={(b0, b1) => updateUpPeriods({ ...upPeriods, b0, b1 })}
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() =>
                updateUpPeriods({ a0: moBounds.min, a1: 1949, b0: 1950, b1: moBounds.max })
              }
              className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--b-border)', background: 'var(--b-surface-alt)', color: 'var(--b-text)' }}
            >
              Before and after 1950
            </button>
          </div>

          <ChartCanvas config={upMonthsData.config} heightClass="h-[260px] sm:h-[300px]" />

          {/* Summary table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-xs font-mono-num">
              <thead>
                <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                  <th className="text-left py-1.5 px-2 font-sans font-semibold">Period</th>
                  {MONTHS.map((m) => (
                    <th key={m} className="text-center py-1.5 px-2 font-sans font-semibold">
                      {m.slice(0, 3)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  { label: `${upMonthsData.la} (${upMonthsData.maxA} years)`, data: upMonthsData.A },
                  { label: `${upMonthsData.lb} (${upMonthsData.maxB} years)`, data: upMonthsData.Bp },
                ].map((row) => (
                  <tr key={row.label} style={{ borderBottom: '1px solid var(--b-border)' }}>
                    <td className="py-1.5 px-2 text-left whitespace-nowrap font-sans font-medium">
                      {row.label}
                    </td>
                    {row.data.map((o, idx) => (
                      <td
                        key={idx}
                        title={`${o.up} of ${o.n} years`}
                        className="py-1.5 px-2 text-center font-semibold"
                        style={{
                          color:
                            o.pct == null
                              ? 'var(--b-muted)'
                              : o.pct > 50
                                ? theme.pos
                                : o.pct < 50
                                  ? theme.neg
                                  : 'var(--b-text)',
                        }}
                      >
                        {o.pct == null ? '–' : `${o.pct.toFixed(0)}%`}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
            After the figure &quot;Saisonnalité du S&amp;P 500 avant et après 1950&quot; (source:
            Valentin Aufrand). Computed here from Yahoo Finance month-end closes, which start in
            1928; a month counts as up when its close is above the previous month&apos;s close.
            Hover a bar or a cell for the number of years.
          </p>
        </section>
      )}

      {/* ==================== SECTION 3: BREADTH & POSITIONING ==================== */}
      <div className="space-y-4">
        <h3
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--b-muted)' }}
        >
          Breadth and positioning
        </h3>

        {breadthData && (
          <section
            className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
          >
            <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
              S&amp;P 500 stocks above their 5-day average
            </h2>
            <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
              Share of S&amp;P 500 members closing above their own 5-day average, recomputed from
              the daily closes of today&apos;s members (Barchart&apos;s $S5FD is the same measure):{' '}
              <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                {breadthData.last[1].toFixed(1)}%
              </strong>{' '}
              on {edate(breadthData.last[0])} · low of the window {breadthData.low[1].toFixed(1)}% on{' '}
              {edate(breadthData.low[0])} · log scale
            </p>
            <ChartCanvas config={breadthData.config} heightClass="h-[260px] sm:h-[300px]" />
          </section>
        )}

        {fmsData && (
          <section
            className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
          >
            <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
              Fund managers&apos; tech allocation, monthly change
            </h2>
            <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
              Net % overweight tech, month-on-month change in percentage points · BofA Global Fund
              Manager Survey · latest {fmsData.latestLabel}:{' '}
              <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                {fmsData.latestVal > 0 ? '+' : ''}
                {fmsData.latestVal.toFixed(0)} ppt
              </strong>
              {fmsData.latestVal < 0 && fmsData.lowBefore
                ? `, the biggest cut since ${fmsData.lowBefore}`
                : ''}{' '}
              · history traced from the video, new months typed into mtt/fms_tech.csv
            </p>
            <ChartCanvas config={fmsData.config} heightClass="h-[260px] sm:h-[300px]" />
          </section>
        )}
      </div>

      {/* ==================== SECTION 4: INTERACTIVE HISTORICAL TABLES ==================== */}
      <div className="space-y-4">
        <h3
          className="text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--b-muted)' }}
        >
          What history says after a setup like this one
        </h3>

        {/* Table 1: 200-day cross */}
        {table200Data && (
          <section
            className="rounded-[14px] border p-4 sm:p-5 shadow-xs space-y-3"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
          >
            <div>
              <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
                First close {table200Data.other} the {tblCfg.ma}-day average after a long run{' '}
                {table200Data.side}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
                S&amp;P 500 forward returns after {tblCfg.run}+ consecutive closes {table200Data.side}{' '}
                the {tblCfg.ma}-day average ({tblCfg.since} – {longDate(data.asof)}) · today the
                index is {table200Data.nowText} · rows still filling in are highlighted
              </p>
            </div>

            {spx && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs" style={{ color: 'var(--b-muted)' }}>
                <label className="inline-flex items-center gap-1.5">
                  First close
                  <select
                    value={tblCfg.dir}
                    onChange={(e) => updateTblCfg({ dir: e.target.value as 'below' | 'above' })}
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                  >
                    <option value="below">below</option>
                    <option value="above">above</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  the
                  <select
                    value={tblCfg.ma}
                    onChange={(e) => updateTblCfg({ ma: Number(e.target.value) })}
                    className="rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  >
                    {[20, 50, 100, 150, 200].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  -day average
                </label>
                <label className="inline-flex items-center gap-1.5">
                  after at least
                  <input
                    type="number"
                    min={5}
                    max={1000}
                    step={5}
                    value={tblCfg.run}
                    onChange={(e) =>
                      updateTblCfg({
                        run: Math.min(1000, Math.max(5, Math.round(Number(e.target.value)) || 5)),
                      })
                    }
                    className="w-20 rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                  sessions on the other side
                </label>
                <label className="inline-flex items-center gap-1.5">
                  since
                  <input
                    type="number"
                    min={1950}
                    max={maxSpxYear}
                    step={1}
                    value={tblCfg.since}
                    onChange={(e) =>
                      updateTblCfg({
                        since: Math.min(2100, Math.max(1950, Math.round(Number(e.target.value)) || 1950)),
                      })
                    }
                    className="w-20 rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                </label>
                <button
                  type="button"
                  title="Back to 200 days, 150 sessions, close below, since 1950, and December after a down autumn"
                  onClick={() => updateTblCfg({ ...TABLE_DEF })}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--b-border)', background: 'var(--b-surface-alt)', color: 'var(--b-text)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-xs font-mono-num">
                <thead>
                  <tr style={{ color: 'var(--b-muted)' }}>
                    <th colSpan={2} />
                    <th
                      colSpan={5}
                      className="text-center py-1 px-2 font-sans font-semibold border-b"
                      style={{ borderColor: theme.axis }}
                    >
                      S&amp;P 500 forward returns
                    </th>
                    <th
                      colSpan={3}
                      className="text-center py-1 px-2 font-sans font-semibold border-b border-l-2"
                      style={{ borderColor: theme.axis }}
                    >
                      Max drawdown
                    </th>
                  </tr>
                  <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                    <th className="text-left py-1.5 px-2 font-sans font-semibold">Signal date</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">
                      Days {table200Data.side}
                    </th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">1 week</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">1 month</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">3 months</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">6 months</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">12 months</th>
                    <th
                      className="text-center py-1.5 px-2 font-sans font-semibold border-l-2"
                      style={{ borderColor: theme.axis }}
                    >
                      3 months
                    </th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">6 months</th>
                    <th className="text-center py-1.5 px-2 font-sans font-semibold">12 months</th>
                  </tr>
                </thead>
                <tbody>
                  {table200Data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-3 px-2 font-sans" style={{ color: 'var(--b-muted)' }}>
                        No signal with these settings.
                      </td>
                    </tr>
                  ) : (
                    table200Data.rows.map((r, rIdx) => {
                      const isOpen = r.slice(2).some((v) => v == null);
                      return (
                        <tr
                          key={rIdx}
                          style={{
                            borderBottom: '1px solid var(--b-border)',
                            background: isOpen ? theme.warnBg : undefined,
                            color: isOpen ? theme.warnInk : undefined,
                            fontWeight: isOpen ? 600 : 400,
                          }}
                        >
                          <td className="py-1 px-2 text-left whitespace-nowrap">{r[0]}</td>
                          <td className="py-1 px-2 text-center whitespace-nowrap">{r[1]}</td>
                          {r.slice(2).map((v, cIdx) => (
                            <td
                              key={cIdx}
                              className={`py-1 px-2 text-center whitespace-nowrap ${
                                cIdx === 5 ? 'border-l-2' : ''
                              }`}
                              style={{
                                borderColor: cIdx === 5 ? theme.axis : undefined,
                                background: isOpen
                                  ? undefined
                                  : heatBg(typeof v === 'number' ? v : null, cIdx < 5 ? 25 : 22),
                              }}
                            >
                              {fmtTablePct(typeof v === 'number' ? v : null)}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}

                  {/* Signal summary */}
                  <tr style={{ borderBottom: `1px solid ${theme.axis}` }}>
                    <td
                      colSpan={10}
                      className="pt-3 pb-1 px-2 text-left font-sans font-semibold"
                      style={{ color: 'var(--b-text)' }}
                    >
                      {tblCfg.run}+ days {table200Data.side} (n={table200Data.n}; 12-month n=
                      {table200Data.n12})
                    </td>
                  </tr>
                  {table200Data.rows.length > 0 &&
                    table200Data.signal.map((r, idx) => (
                      <tr
                        key={`sig-${idx}`}
                        style={{ borderBottom: '1px solid var(--b-border)', color: 'var(--b-muted)' }}
                      >
                        <td colSpan={2} className="py-1 px-2 text-left font-sans font-medium">
                          {r[0]}
                        </td>
                        {r.slice(1).map((v, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-1 px-2 text-center ${cIdx === 5 ? 'border-l-2' : ''}`}
                            style={{ borderColor: cIdx === 5 ? theme.axis : undefined }}
                          >
                            {v == null ? '' : fmtTablePct(Number(v))}
                          </td>
                        ))}
                      </tr>
                    ))}

                  {/* Baseline summary */}
                  <tr style={{ borderBottom: `1px solid ${theme.axis}` }}>
                    <td
                      colSpan={10}
                      className="pt-3 pb-1 px-2 text-left font-sans font-semibold"
                      style={{ color: 'var(--b-text)' }}
                    >
                      All days since {tblCfg.since} (baseline)
                    </td>
                  </tr>
                  {table200Data.baseline.map((r, idx) => (
                    <tr
                      key={`base-${idx}`}
                      style={{ borderBottom: '1px solid var(--b-border)', color: 'var(--b-muted)' }}
                    >
                      <td colSpan={2} className="py-1 px-2 text-left font-sans font-medium">
                        {r[0]}
                      </td>
                      {r.slice(1).map((v, cIdx) => (
                        <td
                          key={cIdx}
                          className={`py-1 px-2 text-center ${cIdx === 5 ? 'border-l-2' : ''}`}
                          style={{ borderColor: cIdx === 5 ? theme.axis : undefined }}
                        >
                          {v == null ? '' : fmtTablePct(Number(v))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Signal = first close {table200Data.other} the {tblCfg.ma}-day simple average after{' '}
              {tblCfg.run} or more consecutive closes {table200Data.side}. Forward returns over 5,
              21, 63, 126 and 252 sessions. Max drawdown = lowest close in the next 63 / 126 / 252
              sessions against the signal close, capped at 0%. Table designed by Carson Investment
              Research (@ryandetrick), whose settings are 200 days, 150 sessions, close below, since
              1950; computed here from Yahoo Finance closes.
            </p>
          </section>
        )}

        {/* Table 2: December after down Sep-Oct-Nov */}
        {tableDecData && (
          <section
            className="rounded-[14px] border p-4 sm:p-5 shadow-xs space-y-3"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
          >
            <div>
              <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
                {decTarget} after {tblCfg.sign === 'down' ? 'a down' : 'an up'} {decList}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
                S&amp;P 500 monthly price returns in the years when {decList}{' '}
                {decBefore.length > 1 ? 'were all' : 'was'} {tblCfg.sign} (since {tblCfg.since})
                {tableDecData.rows.length > 0 &&
                  ` · ${tableDecData.rows.length} case${tableDecData.rows.length > 1 ? 's' : ''}`}
                {tableDecData.crosses &&
                  ` · the year shown is ${decTarget}'s; earlier months may belong to the year before`}
              </p>
            </div>

            {spx && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs" style={{ color: 'var(--b-muted)' }}>
                <div
                  className="inline-flex rounded-lg border overflow-hidden"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  {(
                    [
                      ['autumn', 11],
                      ['winter', 2],
                      ['spring', 5],
                      ['summer', 8],
                    ] as const
                  ).map(([season, moIdx]) => {
                    const active = tblCfg.k === 3 && tblCfg.month === moIdx;
                    return (
                      <button
                        key={season}
                        type="button"
                        onClick={() => updateTblCfg({ month: moIdx, k: 3 })}
                        className="px-2.5 py-1 text-xs font-medium cursor-pointer border-r last:border-r-0 transition-colors"
                        style={{
                          borderColor: 'var(--b-border)',
                          background: active ? 'var(--b-accent)' : 'transparent',
                          color: active ? '#FFFFFF' : 'var(--b-muted)',
                        }}
                      >
                        After the {season}
                      </button>
                    );
                  })}
                </div>
                <label className="inline-flex items-center gap-1.5">
                  Month
                  <select
                    value={tblCfg.month}
                    onChange={(e) => updateTblCfg({ month: Number(e.target.value) })}
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  after
                  <select
                    value={tblCfg.k}
                    onChange={(e) => updateTblCfg({ k: Number(e.target.value) })}
                    className="rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  >
                    {[1, 2, 3, 4, 5, 6].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  month(s) all
                  <select
                    value={tblCfg.sign}
                    onChange={(e) => updateTblCfg({ sign: e.target.value as 'down' | 'up' })}
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                  >
                    <option value="down">down</option>
                    <option value="up">up</option>
                  </select>
                </label>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-xs font-mono-num">
                <thead>
                  <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                    <th className="text-left py-1.5 px-2 font-sans font-semibold">Year</th>
                    {tableDecData.heads.map((h) => (
                      <th key={h} className="text-center py-1.5 px-2 font-sans font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableDecData.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={tableDecData.heads.length + 1}
                        className="py-3 px-2 font-sans"
                        style={{ color: 'var(--b-muted)' }}
                      >
                        No year matches these settings.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {tableDecData.rows.map((r, rIdx) => {
                        const isOpen = r[r.length - 1] == null;
                        return (
                          <tr
                            key={rIdx}
                            style={{
                              borderBottom: '1px solid var(--b-border)',
                              background: isOpen ? theme.warnBg : undefined,
                              color: isOpen ? theme.warnInk : undefined,
                              fontWeight: isOpen ? 600 : 400,
                            }}
                          >
                            <td className="py-1 px-2 text-left whitespace-nowrap">{r[0]}</td>
                            {r.slice(1).map((v, cIdx) => (
                              <td
                                key={cIdx}
                                className="py-1 px-2 text-center whitespace-nowrap"
                                style={{
                                  color: isOpen
                                    ? undefined
                                    : v == null
                                      ? undefined
                                      : v > 0
                                        ? theme.pos
                                        : theme.neg,
                                }}
                              >
                                {fmtTablePct(v, true)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}

                      {tableDecData.stats.map((r, idx) => {
                        const isPlain = r[0] === '% Higher';
                        return (
                          <tr
                            key={`dstat-${idx}`}
                            style={{ borderBottom: '1px solid var(--b-border)', color: 'var(--b-muted)' }}
                          >
                            <td className="py-1 px-2 text-left font-sans font-medium">{r[0]}</td>
                            {r.slice(1).map((v, cIdx) => (
                              <td
                                key={cIdx}
                                className="py-1 px-2 text-center"
                                style={{
                                  color:
                                    v == null || isPlain
                                      ? undefined
                                      : Number(v) > 0
                                        ? theme.pos
                                        : theme.neg,
                                }}
                              >
                                {v == null
                                  ? ''
                                  : isPlain
                                    ? `${Number(v).toFixed(1)}%`
                                    : fmtTablePct(Number(v), true)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </>
                  )}

                  <tr style={{ borderBottom: `1px solid ${theme.axis}` }}>
                    <td
                      colSpan={tableDecData.heads.length + 1}
                      className="pt-3 pb-1 px-2 text-left font-sans font-semibold"
                      style={{ color: 'var(--b-text)' }}
                    >
                      All years since {tblCfg.since}
                    </td>
                  </tr>
                  {tableDecData.all.map((r, idx) => {
                    const isPlain = /Higher/.test(String(r[0]));
                    return (
                      <tr
                        key={`dall-${idx}`}
                        style={{ borderBottom: '1px solid var(--b-border)', color: 'var(--b-muted)' }}
                      >
                        <td className="py-1 px-2 text-left font-sans font-medium">{r[0]}</td>
                        {r.slice(1).map((v, cIdx) => (
                          <td
                            key={cIdx}
                            className="py-1 px-2 text-center"
                            style={{
                              color:
                                v == null || isPlain
                                  ? undefined
                                  : Number(v) > 0
                                    ? theme.pos
                                    : theme.neg,
                            }}
                          >
                            {v == null
                              ? ''
                              : isPlain
                                ? `${Number(v).toFixed(1)}%`
                                : fmtTablePct(Number(v), true)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Table designed by Carson Investment Research (@ryandetrick), whose version is December
              after a down September, October and November; computed here from Yahoo Finance
              month-end closes. A month still in progress shows &quot;?&quot;. The starting year is
              the one set in the table above.
            </p>
          </section>
        )}
      </div>

      {/* ==================== SECTION 5: IMPACT AROUND AN EVENT / MIDTERMS ==================== */}
      {eventChartData && (
        <div className="space-y-3">
          <h3
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--b-muted)' }}
          >
            Impact around an event
          </h3>
          <section
            className="rounded-[14px] border p-4 sm:p-5 shadow-xs space-y-3"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
          >
            <div>
              <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
                S&amp;P 500 around a selected date
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--b-muted)' }}>
                {eventChartData.caption}
              </p>
            </div>

            {spx && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs" style={{ color: 'var(--b-muted)' }}>
                <label className="inline-flex items-center gap-1.5">
                  Event
                  <select
                    value={curEvKind}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'midterm' || val === 'presidential') {
                        updateEvCfg({
                          ...evCfg,
                          date: evDefaultDate(spx, val),
                          years: 'cycle',
                          since: EV_KIND[val].since,
                        });
                      }
                    }}
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                  >
                    <option value="midterm">US midterm elections</option>
                    <option value="presidential">US presidential elections</option>
                    <option value="custom">Other date</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  Date
                  <input
                    type="date"
                    min="1950-01-01"
                    max={maxEvDate}
                    value={evCfg.date}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/^\d{4}-\d\d-\d\d$/.test(v) && v >= '1950-01-01') {
                        updateEvCfg({ ...evCfg, date: v });
                      }
                    }}
                    className="rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                </label>

                <label className="inline-flex items-center gap-1.5">
                  compared with
                  <select
                    value={evCfg.years}
                    onChange={(e) =>
                      updateEvCfg({ ...evCfg, years: e.target.value as 'cycle' | 'all' })
                    }
                    className="rounded-lg border px-2 py-1 text-xs"
                    style={inputStyle}
                  >
                    <option value="cycle">the same year of the 4-year election cycle</option>
                    <option value="all">every other year</option>
                  </select>
                </label>

                <label className="inline-flex items-center gap-1.5">
                  since
                  <input
                    type="number"
                    min={1950}
                    max={2100}
                    step={1}
                    value={evCfg.since}
                    onChange={(e) =>
                      updateEvCfg({
                        ...evCfg,
                        since: Math.min(2100, Math.max(1950, Math.round(Number(e.target.value)) || 1950)),
                      })
                    }
                    className="w-20 rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                </label>

                <label className="inline-flex items-center gap-1.5">
                  sessions before
                  <input
                    type="number"
                    min={5}
                    max={250}
                    step={1}
                    value={evCfg.before}
                    onChange={(e) =>
                      updateEvCfg({
                        ...evCfg,
                        before: Math.min(250, Math.max(5, Math.round(Number(e.target.value)) || 5)),
                      })
                    }
                    className="w-16 rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                </label>

                <label className="inline-flex items-center gap-1.5">
                  after
                  <input
                    type="number"
                    min={5}
                    max={250}
                    step={1}
                    value={evCfg.after}
                    onChange={(e) =>
                      updateEvCfg({
                        ...evCfg,
                        after: Math.min(250, Math.max(5, Math.round(Number(e.target.value)) || 5)),
                      })
                    }
                    className="w-16 rounded-lg border px-2 py-1 text-xs font-mono-num"
                    style={inputStyle}
                  />
                </label>

                <button
                  type="button"
                  title="Back to the midterm Election Day chart"
                  onClick={() =>
                    updateEvCfg({
                      date: evDefaultDate(spx, 'midterm'),
                      years: 'cycle',
                      since: 1974,
                      before: 88,
                      after: 80,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--b-border)', background: 'var(--b-surface-alt)', color: 'var(--b-text)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            )}

            <ChartCanvas config={eventChartData.config} heightClass="h-[300px] sm:h-[340px]" />

            <p className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Each year is set to 0% at the close of the selected date (the last session before it
              when the market was closed). Lines: median and average of the other years; band: 10th
              to 90th percentile; orange: the year of the selected date. The Event menu switches
              between US midterm elections (other midterm years since 1974) and US presidential
              elections (other presidential years since 1952), each set on the latest Election Day;
              when the date is the US Election Day of its year, the other years are anchored on
              their own Election Day. The default is the midterm chart designed by Goldman Sachs
              (midterm years since 1974, 88 sessions before, 80 after).
            </p>
          </section>
        </div>
      )}

      {/* Closing Methodology Note & Disclaimer */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 text-xs leading-relaxed space-y-2"
        style={{
          background: 'var(--b-surface-alt)',
          borderColor: 'var(--b-border)',
          color: 'var(--b-muted)',
        }}
      >
        <p>
          Where the numbers come from: daily closes from Yahoo Finance (S&amp;P 500 since 1927,
          Nasdaq Composite since 1971, Nasdaq 100 since 1985, Dax since 1987, CAC 40 since 1990,
          Dow Jones since 1992 on Yahoo), fetched and recomputed by the site&apos;s data refresh.
          Checked against the video: the 200-day table reproduces Carson&apos;s 36 signals and every
          printed figure, and the December table is identical. Known differences: the seasonality
          averages are a plain average of each year&apos;s path and do not match Seasonax to the
          decimal (its look-back is not stated). Two graphs have no free source for the original
          series: the 5-day breadth is recomputed from today&apos;s S&amp;P 500 members (so past
          months ignore index changes), and the fund manager survey is typed in by hand once a
          month. Not financial advice.
        </p>
        <p className="pt-1 border-t" style={{ borderColor: 'var(--b-border)' }}>
          Graphs after a Le Podcast de la Bourse video (Seasonax, Barchart, BofA, Carson, Goldman
          Sachs), recomputed from public price data. Figures may be approximate or wrong;
          cross-check before acting. Not financial advice.
        </p>
      </section>
    </div>
  );
}
