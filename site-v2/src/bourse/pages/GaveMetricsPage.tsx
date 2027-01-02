import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  registerables,
  type ChartConfiguration,
  type ChartDataset,
  type ChartOptions,
} from 'chart.js';
import { useBourse } from '../context/BourseContext';
import {
  ANN,
  CUSTOM_DEFAULT,
  CUSTOM_KEY,
  CUSTOM_LOG_AT,
  GAVE_NOTE,
  GAVE_SOURCES_NOTE,
  GAVE_STAMP,
  GAVE_SUBTITLE,
  GAVE_TITLE,
  M18_div,
  M18_gold,
  M18_labels,
  M18_oil,
  M18_sp,
  MA_WIN,
  MA_YEARS,
  OZ_TO_G,
  type AnnualRow,
} from '../data/gaveMetricsData';

Chart.register(...registerables);

interface StatTile {
  label: string;
  val: string;
}

const COLORS = {
  sp: '#2563eb',
  gold: '#F59E0B',
  bar: '#FFC72C',
  barEdge: '#E0A100',
  ratio: '#0d9488',
  ratioFaint: 'rgba(13,148,136,0.48)',
  oilGold: '#7c3aed',
  oilGoldMA: '#EA580C',
  oilGoldMAFaint: 'rgba(234,88,12,0.45)',
};

function calcOG(oil: number | null, gold: number | null): number | null {
  if (oil == null || gold == null || gold === 0) return null;
  return +(oil / gold).toFixed(5);
}

function ogPct(a: number, b: number): string {
  const v = (a / b - 1) * 100;
  return (v >= 0 ? '+' : '') + v.toFixed(0) + '%';
}

function idx(arr: readonly number[]): number[] {
  const base = arr[0];
  return arr.map((v) => +((v / base) * 100).toFixed(1));
}

function pctFrom100(v: number): string {
  return (v >= 100 ? '+' : '') + (v - 100).toFixed(0) + '%';
}

function trailingMean(vals: readonly (number | null)[], n: number): (number | null)[] {
  return vals.map((_, i) => {
    if (i < n - 1) return null;
    let sum = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const v = vals[j];
      if (v == null) return null;
      sum += v;
    }
    return +(sum / n).toFixed(4);
  });
}

function clampYears(n: number): number {
  const max = ANN.length - 1;
  return Math.min(max, Math.max(1, Math.round(n) || CUSTOM_DEFAULT));
}

function getThemePalette(dark: boolean) {
  return {
    oil: dark ? '#E5E7EB' : '#111827',
    grid: dark ? 'rgba(243,244,246,0.08)' : 'rgba(17,24,39,0.06)',
    grid100: dark ? '#6B7280' : '#94A3B8',
    text: dark ? '#9CA3AF' : '#475569',
  };
}

function buildStandardDatasets(
  grams: number[],
  spI: number[],
  goldI: number[],
  oilI: number[],
  og: (number | null)[],
  tension: number,
  oilColor: string
): ChartDataset<'line' | 'bar', (number | null)[]>[] {
  return [
    {
      type: 'bar',
      label: 'Dividend in gold (grams)',
      data: grams,
      yAxisID: 'yG',
      backgroundColor: COLORS.bar,
      borderColor: COLORS.barEdge,
      borderWidth: 0.5,
      order: 4,
    },
    {
      type: 'line',
      label: 'S&P 500',
      data: spI,
      yAxisID: 'yI',
      borderColor: COLORS.sp,
      backgroundColor: COLORS.sp,
      tension,
      borderWidth: 2.5,
      pointRadius: 0,
      order: 1,
    },
    {
      type: 'line',
      label: 'Gold',
      data: goldI,
      yAxisID: 'yI',
      borderColor: COLORS.gold,
      backgroundColor: COLORS.gold,
      tension,
      borderWidth: 2.5,
      pointRadius: 0,
      order: 2,
    },
    {
      type: 'line',
      label: 'Oil',
      data: oilI,
      yAxisID: 'yI',
      borderColor: oilColor,
      backgroundColor: oilColor,
      tension,
      borderWidth: 2.5,
      pointRadius: 0,
      order: 3,
    },
    {
      type: 'line',
      label: 'Oil ÷ gold (oz/bbl)',
      data: og,
      yAxisID: 'yO',
      borderColor: COLORS.oilGold,
      backgroundColor: COLORS.oilGold,
      tension,
      borderWidth: 2,
      borderDash: [6, 3],
      pointRadius: 0,
      order: 0,
    },
  ];
}

function buildStandardOptions(
  yTitle: string,
  log: boolean,
  maxTicks: number,
  dark: boolean
): ChartOptions<'line' | 'bar'> {
  const pal = getThemePalette(dark);
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          color: pal.text,
          boxWidth: 12,
          font: { size: 11 },
          sort: (a, b) => (a.datasetIndex ?? 0) - (b.datasetIndex ?? 0),
        },
      },
      tooltip: {
        callbacks: {
          label: (c) => {
            const y = c.parsed.y;
            if (y == null) return `${c.dataset.label}: –`;
            if (c.dataset.yAxisID === 'yO') return `${c.dataset.label}: ${y.toFixed(4)}`;
            if (c.dataset.label?.includes('grams')) return `${c.dataset.label}: ${y.toFixed(2)} g`;
            return `${c.dataset.label}: ${y.toFixed(0)}`;
          },
        },
      },
    },
    scales: {
      yI: {
        type: log ? 'logarithmic' : 'linear',
        position: 'left',
        title: { display: true, text: yTitle, color: pal.text },
        ticks: { color: pal.text },
        grid: {
          color: (c) => (c.tick?.value === 100 ? pal.grid100 : pal.grid),
        },
      },
      yG: {
        position: 'right',
        beginAtZero: true,
        title: { display: true, text: 'grams / dividend', color: pal.text },
        ticks: { color: pal.text },
        grid: { drawOnChartArea: false },
      },
      yO: {
        position: 'right',
        beginAtZero: true,
        title: { display: true, text: 'oil ÷ gold (oz/bbl)', color: COLORS.oilGold },
        ticks: {
          color: COLORS.oilGold,
          callback: (v) => Number(v).toFixed(3),
        },
        grid: { drawOnChartArea: false },
      },
      x: {
        ticks: { color: pal.text, maxRotation: 0, autoSkip: true, maxTicksLimit: maxTicks },
        grid: { color: pal.grid },
      },
    },
  };
}

interface ChartPanelProps {
  title: string;
  caption: string;
  config: ChartConfiguration<'line' | 'bar', (number | null)[], string | number>;
  stats: StatTile[];
  controls?: React.ReactNode;
}

function GaveChartCard({ title, caption, config, stats, controls }: ChartPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const chart = new Chart(el, config);
    return () => {
      chart.destroy();
    };
  }, [config]);

  return (
    <section
      className="rounded-[14px] border p-4 sm:p-5 shadow-xs transition-colors"
      style={{
        background: 'var(--b-surface)',
        borderColor: 'var(--b-border)',
      }}
    >
      <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
        {title}
      </h2>
      <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
        {caption}
      </p>
      {controls && <div className="mb-3">{controls}</div>}
      <div className="relative w-full h-[290px] sm:h-[340px]">
        <canvas ref={canvasRef} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 mt-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-[10px] border px-3 py-2.5"
            style={{
              background: 'var(--b-surface-alt)',
              borderColor: 'var(--b-border)',
            }}
          >
            <div className="text-[11px] leading-tight" style={{ color: 'var(--b-muted)' }}>
              {s.label}
            </div>
            <div
              className="font-mono-num text-[14px] font-semibold mt-1 leading-snug"
              style={{ color: 'var(--b-text)' }}
            >
              {s.val}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function buildAnnualPanel(
  rows: readonly AnnualRow[],
  tag: string,
  log: boolean,
  dark: boolean
): { config: ChartConfiguration<'line' | 'bar', (number | null)[], string | number>; stats: StatTile[] } {
  const pal = getThemePalette(dark);
  const labels = rows.map((r) => r[0]);
  const grams = rows.map((r) => +(r[2] / (r[3] / OZ_TO_G)).toFixed(3));
  const spI = idx(rows.map((r) => r[1]));
  const goldI = idx(rows.map((r) => r[3]));
  const oilI = idx(rows.map((r) => r[4]));
  const og = rows.map((r) => calcOG(r[4], r[3]) as number);

  const lastSp = spI[spI.length - 1];
  const lastGold = goldI[goldI.length - 1];
  const lastOil = oilI[oilI.length - 1];
  const lastGrams = grams[grams.length - 1];
  const lastOg = og[og.length - 1];

  return {
    config: {
      type: 'line',
      data: {
        labels,
        datasets: buildStandardDatasets(grams, spI, goldI, oilI, og, 0.25, pal.oil),
      },
      options: buildStandardOptions('index (start = 100' + (log ? ', log' : '') + ')', log, 11, dark),
    },
    stats: [
      { label: `S&P 500 · ${tag}`, val: pctFrom100(lastSp) },
      { label: `Gold · ${tag}`, val: pctFrom100(lastGold) },
      { label: `Oil · ${tag}`, val: pctFrom100(lastOil) },
      {
        label: `Dividend in gold · ${tag}`,
        val: `${lastGrams.toFixed(2)} g (${((lastGrams / grams[0] - 1) * 100).toFixed(0)}%)`,
      },
      {
        label: `Oil ÷ gold · ${tag}`,
        val: `${lastOg.toFixed(4)} oz/bbl (${ogPct(lastOg, og[0])})`,
      },
    ],
  };
}

export default function GaveMetricsPage() {
  const { colorMode, setPageTitle } = useBourse();
  const dark = colorMode === 'dark';

  useEffect(() => {
    setPageTitle('Gave metrics');
  }, [setPageTitle]);

  const [customYears, setCustomYears] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(CUSTOM_KEY));
      return clampYears(saved);
    } catch {
      return CUSTOM_DEFAULT;
    }
  });

  const maxYears = ANN.length - 1;

  const handleCustomChange = (val: number) => {
    const clamped = clampYears(val);
    setCustomYears(clamped);
    try {
      localStorage.setItem(CUSTOM_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  // Panel 1: 30-year trailing 7-year moving average
  const panelMA30 = useMemo(() => {
    const pal = getThemePalette(dark);
    const maSp = trailingMean(ANN.map((r) => r[1]), MA_WIN);
    const maGold = trailingMean(ANN.map((r) => r[3]), MA_WIN);
    const ratio = ANN.map((r) => +(r[1] / r[3]).toFixed(4));
    const maRatio = trailingMean(ratio, MA_WIN);
    const ogRaw = ANN.map((r) => calcOG(r[4], r[3]));
    const maOG = trailingMean(ogRaw, MA_WIN);

    const first = Math.max(ANN.length - MA_YEARS, MA_WIN - 1);
    const labels = ANN.slice(first).map((r) => r[0]);
    const spI = idx(maSp.slice(first) as number[]);
    const goldI = idx(maGold.slice(first) as number[]);
    const rRaw = ratio.slice(first);
    const rMa = maRatio.slice(first) as number[];
    const oRaw = ogRaw.slice(first) as number[];
    const oMa = maOG.slice(first) as number[];

    const lo = rMa.indexOf(Math.min(...rMa));
    const hi = rMa.indexOf(Math.max(...rMa));

    const config: ChartConfiguration<'line' | 'bar', (number | null)[], string | number> = {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            type: 'line',
            label: 'S&P 500 ÷ gold (raw annual)',
            data: rRaw,
            yAxisID: 'yR',
            borderColor: COLORS.ratioFaint,
            backgroundColor: COLORS.ratioFaint,
            borderWidth: 1.5,
            borderDash: [4, 3],
            pointRadius: 0,
            tension: 0.25,
            order: 4,
          },
          {
            type: 'line',
            label: 'S&P 500 ÷ gold · 7-yr avg',
            data: rMa,
            yAxisID: 'yR',
            borderColor: COLORS.ratio,
            backgroundColor: COLORS.ratio,
            borderWidth: 2.5,
            pointRadius: 0,
            tension: 0.25,
            order: 3,
          },
          {
            type: 'line',
            label: 'S&P 500 · 7-yr avg',
            data: spI,
            yAxisID: 'yI',
            borderColor: COLORS.sp,
            backgroundColor: COLORS.sp,
            borderWidth: 2.5,
            pointRadius: 0,
            tension: 0.25,
            order: 1,
          },
          {
            type: 'line',
            label: 'Gold · 7-yr avg',
            data: goldI,
            yAxisID: 'yI',
            borderColor: COLORS.gold,
            backgroundColor: COLORS.gold,
            borderWidth: 2.5,
            pointRadius: 0,
            tension: 0.25,
            order: 2,
          },
          {
            type: 'line',
            label: 'Oil ÷ gold (raw annual)',
            data: oRaw,
            yAxisID: 'yO',
            borderColor: COLORS.oilGoldMAFaint,
            backgroundColor: COLORS.oilGoldMAFaint,
            borderWidth: 1.5,
            borderDash: [4, 3],
            pointRadius: 0,
            tension: 0.25,
            order: 6,
          },
          {
            type: 'line',
            label: 'Oil ÷ gold · 7-yr avg',
            data: oMa,
            yAxisID: 'yO',
            borderColor: COLORS.oilGoldMA,
            backgroundColor: COLORS.oilGoldMA,
            borderWidth: 2.5,
            pointRadius: 0,
            tension: 0.25,
            order: 5,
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
            position: 'top',
            labels: { color: pal.text, boxWidth: 12, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: (c) => {
                const y = c.parsed.y;
                if (y == null) return `${c.dataset.label}: –`;
                if (c.dataset.yAxisID === 'yO') return `${c.dataset.label}: ${y.toFixed(4)}`;
                if (c.dataset.yAxisID === 'yR') return `${c.dataset.label}: ${y.toFixed(2)}`;
                return `${c.dataset.label}: ${y.toFixed(0)}`;
              },
            },
          },
        },
        scales: {
          yI: {
            position: 'left',
            title: { display: true, text: `index (7-yr avg, ${labels[0]} = 100)`, color: pal.text },
            ticks: { color: pal.text },
            grid: { color: (c) => (c.tick?.value === 100 ? pal.grid100 : pal.grid) },
          },
          yR: {
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'S&P 500 / gold ($/oz)', color: pal.text },
            ticks: { color: pal.text },
          },
          yO: {
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'oil ÷ gold (oz/bbl)', color: COLORS.oilGoldMA },
            ticks: { color: COLORS.oilGoldMA, callback: (v) => Number(v).toFixed(3) },
          },
          x: {
            ticks: { color: pal.text, maxRotation: 0, autoSkip: true, maxTicksLimit: 11 },
            grid: { color: pal.grid },
          },
        },
      },
    };

    const stats: StatTile[] = [
      { label: `S&P 500 7-yr avg · ${labels.length} yr`, val: pctFrom100(spI[spI.length - 1]) },
      { label: `Gold 7-yr avg · ${labels.length} yr`, val: pctFrom100(goldI[goldI.length - 1]) },
      {
        label: 'S&P/gold · 7-yr avg now',
        val: `${rMa[rMa.length - 1].toFixed(2)} (raw ${rRaw[rRaw.length - 1].toFixed(2)})`,
      },
      {
        label: 'S&P/gold · 7-yr avg range',
        val: `${rMa[lo].toFixed(2)} (${labels[lo]}) to ${rMa[hi].toFixed(2)} (${labels[hi]})`,
      },
      {
        label: 'Oil/gold · 7-yr avg now',
        val: `${oMa[oMa.length - 1].toFixed(4)} (raw ${oRaw[oRaw.length - 1].toFixed(4)})`,
      },
    ];

    return {
      title: `${labels.length} years — ${MA_WIN}-year moving average, ${labels[0]} to ${labels[labels.length - 1]}`,
      caption: `Annual data, trailing ${MA_WIN}-year mean · S&P 500 and gold indexed to 100 at ${labels[0]} · right axes: S&P 500 ÷ gold ($/oz) and oil ÷ gold (oz/bbl, orange), dashed lines = raw annual ratios`,
      config,
      stats,
    };
  }, [dark]);

  // Panel 2: Custom N-year window
  const panelCustom = useMemo(() => {
    const n = clampYears(customYears);
    const rows = ANN.slice(-(n + 1));
    const log = n >= CUSTOM_LOG_AT;
    const from = rows[0][0];
    const to = rows[rows.length - 1][0];
    const built = buildAnnualPanel(rows, `${n} yr`, log, dark);
    return {
      title: `${n} ${n === 1 ? 'year' : 'years'} — ${from} to ${to}`,
      caption:
        `Annual · indexed to 100 at year-end ${from}` +
        (log ? ` · log scale (used from ${CUSTOM_LOG_AT} years up)` : ''),
      ...built,
    };
  }, [customYears, dark]);

  // Panel 3: 18 months (monthly)
  const panel18M = useMemo(() => {
    const pal = getThemePalette(dark);
    const grams = M18_sp.map((_, i) => +(M18_div[i] / (M18_gold[i] / OZ_TO_G)).toFixed(3));
    const spI = idx(M18_sp);
    const goldI = idx(M18_gold);
    const oilI = idx(M18_oil);
    const og = M18_oil.map((v, i) => calcOG(v, M18_gold[i]) as number);

    const lastSp = spI[spI.length - 1];
    const lastGold = goldI[goldI.length - 1];
    const lastOil = oilI[oilI.length - 1];
    const lastGrams = grams[grams.length - 1];
    const lastOg = og[og.length - 1];

    const config: ChartConfiguration<'line' | 'bar', (number | null)[], string | number> = {
      type: 'line',
      data: {
        labels: [...M18_labels],
        datasets: buildStandardDatasets(grams, spI, goldI, oilI, og, 0.3, pal.oil),
      },
      options: buildStandardOptions('index (start = 100)', false, 10, dark),
    };

    const stats: StatTile[] = [
      { label: 'S&P 500 · 18 mo', val: pctFrom100(lastSp) },
      { label: 'Gold · 18 mo', val: pctFrom100(lastGold) },
      { label: 'Oil · 18 mo', val: pctFrom100(lastOil) },
      {
        label: 'Dividend in gold · 18 mo',
        val: `${lastGrams.toFixed(2)} g (${((lastGrams / grams[0] - 1) * 100).toFixed(0)}%)`,
      },
      {
        label: 'Oil ÷ gold · 18 mo',
        val: `${lastOg.toFixed(4)} oz/bbl (${ogPct(lastOg, og[0])})`,
      },
    ];

    return {
      title: '18 months — May 2025 to Oct 2026',
      caption: 'Monthly · indexed to 100 at May 2025',
      config,
      stats,
    };
  }, [dark]);

  // Panels 4–7: Fixed annual windows (7, 15, 25, 50 years)
  const panel7Y = useMemo(
    () => buildAnnualPanel(ANN.filter((r) => r[0] >= 2019), '7 yr', false, dark),
    [dark]
  );
  const panel15Y = useMemo(
    () => buildAnnualPanel(ANN.filter((r) => r[0] >= 2011), '15 yr', false, dark),
    [dark]
  );
  const panel25Y = useMemo(
    () => buildAnnualPanel(ANN.filter((r) => r[0] >= 2001), '25 yr', false, dark),
    [dark]
  );
  const panel50Y = useMemo(
    () => buildAnnualPanel(ANN.filter((r) => r[0] >= 1976), '50 yr', true, dark),
    [dark]
  );

  return (
    <div className="space-y-5">
      {/* Page Intro + Stamp */}
      <div>
        <h1 className="text-lg sm:text-xl font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
          {GAVE_TITLE}
        </h1>
        <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--b-muted)' }}>
          {GAVE_SUBTITLE}
        </p>
        <div
          className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium mt-3 font-mono-num"
          style={{
            background: dark ? 'rgba(251, 191, 36, 0.14)' : '#FFFBEB',
            color: dark ? '#FCD34D' : '#92400E',
            border: `1px solid ${dark ? 'rgba(251, 191, 36, 0.25)' : '#FDE68A'}`,
          }}
        >
          {GAVE_STAMP}
        </div>
      </div>

      {/* 1. 30-year 7-year moving average */}
      <GaveChartCard
        title={panelMA30.title}
        caption={panelMA30.caption}
        config={panelMA30.config}
        stats={panelMA30.stats}
      />

      {/* 2. Custom N-year window */}
      <GaveChartCard
        title={panelCustom.title}
        caption={panelCustom.caption}
        config={panelCustom.config}
        stats={panelCustom.stats}
        controls={
          <div className="flex flex-wrap items-center gap-3 text-sm" style={{ color: 'var(--b-muted)' }}>
            <label htmlFor="gm-custom-years" className="font-medium">
              Number of years
            </label>
            <input
              id="gm-custom-years"
              type="number"
              min={1}
              max={maxYears}
              step={1}
              inputMode="numeric"
              value={customYears}
              onChange={(e) => handleCustomChange(Number(e.target.value))}
              className="font-mono-num w-20 rounded-lg border px-2.5 py-1 text-sm"
              style={{
                background: 'var(--b-bg)',
                borderColor: 'var(--b-border)',
                color: 'var(--b-text)',
              }}
            />
            <input
              type="range"
              min={1}
              max={maxYears}
              step={1}
              value={customYears}
              onChange={(e) => handleCustomChange(Number(e.target.value))}
              aria-label="Number of years"
              className="flex-1 min-w-[160px] max-w-[360px] cursor-pointer"
              style={{ accentColor: 'var(--b-accent)' }}
            />
            <span className="font-mono-num text-xs">
              1 – {maxYears} yrs
            </span>
          </div>
        }
      />

      {/* 3. 18 months (monthly) */}
      <GaveChartCard
        title={panel18M.title}
        caption={panel18M.caption}
        config={panel18M.config}
        stats={panel18M.stats}
      />

      {/* 4. 7 years */}
      <GaveChartCard
        title="7 years — 2019 to 2026"
        caption="Indexed to 100 at year-end 2019"
        config={panel7Y.config}
        stats={panel7Y.stats}
      />

      {/* 5. 15 years */}
      <GaveChartCard
        title="15 years — 2011 to 2026"
        caption="Indexed to 100 at year-end 2011"
        config={panel15Y.config}
        stats={panel15Y.stats}
      />

      {/* 6. 25 years */}
      <GaveChartCard
        title="25 years — 2001 to 2026"
        caption="Indexed to 100 at year-end 2001"
        config={panel25Y.config}
        stats={panel25Y.stats}
      />

      {/* 7. 50 years (log scale) */}
      <GaveChartCard
        title="50 years — 1976 to 2026"
        caption="Indexed to 100 at year-end 1976 · log scale (the range is too wide for a linear axis)"
        config={panel50Y.config}
        stats={panel50Y.stats}
      />

      {/* Closing caveats note & sources */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 text-xs leading-relaxed space-y-2"
        style={{
          background: 'var(--b-surface-alt)',
          borderColor: 'var(--b-border)',
          color: 'var(--b-muted)',
        }}
      >
        <p>{GAVE_NOTE}</p>
        <p className="pt-1 border-t" style={{ borderColor: 'var(--b-border)' }}>
          {GAVE_SOURCES_NOTE}
        </p>
      </section>
    </div>
  );
}
