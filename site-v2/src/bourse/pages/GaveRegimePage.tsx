import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart,
  registerables,
  type ChartConfiguration,
  type ChartDataset,
  type ChartOptions,
} from 'chart.js';
import { ArrowDownRight, ArrowRight, ArrowUpRight, AlertTriangle, ChevronDown } from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import { loadGaveRegime } from '../lib/dataLoader';
import type { GaveRegimeData, GaveRegimeMonth } from '../lib/types';

Chart.register(...registerables);

const SIGNALS = [
  { key: 's1' as const, titre: 'Courbe des taux US', sous: '10 ans − 2 ans', unite: ' pt', dec: 2 },
  { key: 's2' as const, titre: 'PMI manufacturier', sous: 'moyenne États-Unis, zone euro, Chine', unite: '', dec: 1 },
  { key: 's3' as const, titre: 'Inflation sous-jacente US', sous: 'glissement sur 1 an', unite: ' %', dec: 1 },
  { key: 's4' as const, titre: 'Ratio or / obligations longues', sous: "once d'or ÷ ETF TLT", unite: '', dec: 1 },
];

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

const formatters = new Map<number, Intl.NumberFormat>();
function nf(d: number): Intl.NumberFormat {
  let f = formatters.get(d);
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
    formatters.set(d, f);
  }
  return f;
}

const fmt = (x: unknown, d = 2): string => (isNum(x) ? nf(d).format(x) : '–');
const sgn = (x: unknown, d = 2): string =>
  isNum(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + nf(d).format(Math.abs(x)) : '–';

const toDate = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1);
const moisLong = (ym: string) =>
  toDate(ym).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const moisCourt = (ym: string) =>
  toDate(ym).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
const jour = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

function TrendPill({ trend, dark, showArrow = false }: { trend: string | null; dark: boolean; showArrow?: boolean }) {
  if (!trend) {
    return <span style={{ color: 'var(--b-muted)' }}>–</span>;
  }
  const isHausse = trend === 'Hausse';
  const isBaisse = trend === 'Baisse';
  const bg = isHausse
    ? dark
      ? 'rgba(96, 165, 250, 0.16)'
      : '#EFF6FF'
    : isBaisse
      ? dark
        ? 'rgba(251, 146, 60, 0.16)'
        : '#FFF7ED'
      : 'var(--b-surface-alt)';
  const color = isHausse
    ? dark
      ? '#93C5FD'
      : '#1D4ED8'
    : isBaisse
      ? dark
        ? '#FDBA74'
        : '#C2410C'
      : 'var(--b-muted)';

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ background: bg, color }}
    >
      {showArrow && isHausse && <ArrowUpRight className="w-3.5 h-3.5" />}
      {showArrow && isBaisse && <ArrowDownRight className="w-3.5 h-3.5" />}
      {showArrow && !isHausse && !isBaisse && <ArrowRight className="w-3 h-3" />}
      {trend}
    </span>
  );
}

function RegimeChartCard({
  title,
  caption,
  config,
}: {
  title: string;
  caption: string;
  config: ChartConfiguration<'line', (number | null)[], string>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ch = new Chart(el, config);
    return () => {
      ch.destroy();
    };
  }, [config]);

  return (
    <section
      className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
      style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
    >
      <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
        {title}
      </h2>
      <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
        {caption}
      </p>
      <div className="relative w-full h-[250px] sm:h-[270px]">
        <canvas ref={canvasRef} />
      </div>
    </section>
  );
}

export default function GaveRegimePage() {
  const { colorMode, setPageTitle } = useBourse();
  const dark = colorMode === 'dark';

  const [data, setData] = useState<GaveRegimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const friseScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPageTitle('Régime Gave');
  }, [setPageTitle]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadGaveRegime()
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erreur lors du chargement des données.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Scroll the signal frise to the latest months on mount/data load
  useEffect(() => {
    if (friseScrollRef.current && data?.months?.length) {
      friseScrollRef.current.scrollLeft = friseScrollRef.current.scrollWidth;
    }
  }, [data]);

  const pendingMonths = useMemo(() => {
    if (!data?.months?.length) return [];
    const names: [string, string][] = [
      ['t2', 'taux 2 ans'],
      ['t10', 'taux 10 ans'],
      ['ism', 'PMI ISM US'],
      ['ez', 'PMI zone euro'],
      ['cn', 'PMI Chine'],
      ['core', 'inflation sous-jacente'],
      ['gold', 'or'],
      ['tlt', 'TLT'],
    ];
    const startIdx = data.last == null ? 0 : data.last + 1;
    return data.months
      .slice(startIdx)
      .map((m) => {
        const missing = names
          .filter(([k]) => {
            const v = k === 'core' ? m.s3?.v : m[k as keyof GaveRegimeMonth];
            return !isNum(v);
          })
          .map(([, label]) => label);
        return { m, missing };
      })
      .filter((x) => x.missing.length > 0);
  }, [data]);

  const charts = useMemo(() => {
    if (!data?.months?.length) return null;
    const labels = data.months.map((m) => moisCourt(m.m));
    const n = labels.length;
    const H = data.ratio_hist || [];

    const pal = {
      text: dark ? '#9CA3AF' : '#475569',
      grid: dark ? 'rgba(243,244,246,0.08)' : 'rgba(17,24,39,0.06)',
      muted: dark ? '#6B7280' : '#94A3B8',
      blue: dark ? '#60A5FA' : '#2563EB',
      orange: dark ? '#FB923C' : '#EB6834',
      green: dark ? '#34D399' : '#0CA30C',
      gold: dark ? '#FBBF24' : '#F59E0B',
      red: dark ? '#F87171' : '#DC2626',
    };

    const mkLine = (
      label: string,
      values: (number | null)[],
      color: string,
      extra?: Partial<ChartDataset<'line', (number | null)[]>>
    ): ChartDataset<'line', (number | null)[]> => ({
      type: 'line',
      label,
      data: values,
      borderColor: color,
      backgroundColor: color,
      borderWidth: 2.2,
      pointRadius: 0,
      tension: 0.25,
      spanGaps: true,
      ...extra,
    });

    const flat = (v: number, len: number) => Array.from({ length: len }, () => v);
    const dash: Partial<ChartDataset<'line', (number | null)[]>> = {
      borderWidth: 1.3,
      borderDash: [5, 4],
    };

    const mkOpts = (dec: number, maxTicks: number): ChartOptions<'line'> => ({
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
            label: (c) => `${c.dataset.label} : ${fmt(c.parsed.y, dec)}`,
          },
        },
      },
      scales: {
        x: {
          ticks: { color: pal.text, maxRotation: 0, autoSkip: true, maxTicksLimit: maxTicks },
          grid: { display: false },
        },
        y: {
          ticks: {
            color: pal.text,
            callback: (v) => fmt(Number(v), dec > 1 ? 1 : dec),
          },
          grid: { color: pal.grid },
        },
      },
    });

    const c1: ChartConfiguration<'line', (number | null)[], string> = {
      type: 'line',
      data: {
        labels,
        datasets: [
          mkLine('Taux 2 ans', data.months.map((m) => m.t2 ?? null), pal.orange),
          mkLine('Taux 10 ans', data.months.map((m) => m.t10 ?? null), pal.blue),
        ],
      },
      options: mkOpts(2, 8),
    };

    const c2: ChartConfiguration<'line', (number | null)[], string> = {
      type: 'line',
      data: {
        labels,
        datasets: [
          mkLine('ISM États-Unis', data.months.map((m) => m.ism ?? null), pal.blue),
          mkLine('Zone euro', data.months.map((m) => m.ez ?? null), pal.green),
          mkLine('Chine', data.months.map((m) => m.cn ?? null), pal.red),
          mkLine('Seuil ' + fmt(data.params.pmi, 0), flat(data.params.pmi, n), pal.muted, dash),
        ],
      },
      options: mkOpts(1, 8),
    };

    const c3: ChartConfiguration<'line', (number | null)[], string> = {
      type: 'line',
      data: {
        labels,
        datasets: [
          mkLine('Inflation sous-jacente', data.months.map((m) => m.s3?.v ?? null), pal.blue),
          mkLine('Seuil haut ' + fmt(data.params.infl_hi, 1) + ' %', flat(data.params.infl_hi, n), pal.red, dash),
          mkLine('Seuil bas ' + fmt(data.params.infl_lo, 1) + ' %', flat(data.params.infl_lo, n), pal.muted, dash),
        ],
      },
      options: mkOpts(1, 8),
    };

    const c4: ChartConfiguration<'line', (number | null)[], string> = {
      type: 'line',
      data: {
        labels: H.map((x) => moisCourt(x.m)),
        datasets: [
          mkLine('Ratio or / TLT', H.map((x) => x.ratio), pal.gold),
          mkLine('Moyenne mobile 7 ans', H.map((x) => x.ma7), pal.blue),
        ],
      },
      options: mkOpts(1, 9),
    };

    const c4Caption = H.length
      ? `Ratio mensuel et moyenne mobile 7 ans · ${moisCourt(H[0].m)} à ${moisCourt(H[H.length - 1].m)}`
      : 'Ratio mensuel et moyenne mobile 7 ans';

    return { c1, c2, c3, c4, c4Caption };
  }, [data, dark]);

  if (loading) {
    return (
      <div
        className="rounded-[14px] border p-8 text-center text-sm"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
      >
        Chargement des données Régime Gave…
      </div>
    );
  }

  if (error || !data || !data.months || !data.months.length) {
    return (
      <div
        className="rounded-[14px] border p-5 text-sm"
        style={{
          background: dark ? 'rgba(251, 191, 36, 0.14)' : '#FFFBEB',
          borderColor: dark ? 'rgba(251, 191, 36, 0.25)' : '#FDE68A',
          color: dark ? '#FCD34D' : '#92400E',
        }}
      >
        {error || (
          <>
            Aucune donnée : lancer <code>python scripts/build_gave_regime.py</code>.
          </>
        )}
      </div>
    );
  }

  const S = data.summary;
  const L = data.last != null ? data.months[data.last] : null;
  const rowsDesc = data.months.slice().reverse();
  const notedRows = rowsDesc.filter((m) => m.note);
  const confirmed = data.months.filter((m) => m.consec != null && m.consec >= data.params.confirm);
  const guideSections = (data.guide?.sections || []).filter((s) => !/^codes couleur/i.test(s.title));

  const verdictBorderColor =
    S?.orient === 'Hausse'
      ? 'var(--b-accent)'
      : S?.orient === 'Baisse'
        ? dark
          ? '#FB923C'
          : '#EB6834'
        : 'var(--b-muted)';

  const friseColors = {
    h: dark ? '#60A5FA' : '#2563EB',
    b: dark ? '#FB923C' : '#EB6834',
    m: dark ? '#4B5563' : '#CBD5E1',
    none: dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)',
  };

  const cellStyle = (kind: string, isConf: boolean, isCur: boolean): React.CSSProperties => {
    const base: React.CSSProperties = {
      height: 22,
      minWidth: 16,
      borderRadius: 4,
    };
    if (kind === 'h') base.background = friseColors.h;
    else if (kind === 'b') base.background = friseColors.b;
    else if (kind === 'm') base.background = friseColors.m;
    else if (kind === 'none') base.background = friseColors.none;
    else base.border = `1px dashed ${dark ? '#4B5563' : '#CBD5E1'}`;

    if (isConf) {
      base.outline = `2px solid var(--b-text)`;
      base.outlineOffset = 1;
    }
    if (isCur) {
      base.boxShadow = `0 3px 0 -1px var(--b-muted)`;
    }
    return base;
  };

  return (
    <div className="space-y-5">
      {/* Intro subtitle */}
      {data.guide?.subtitle && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--b-muted)' }}>
          {data.guide.subtitle}
        </p>
      )}

      {/* Top Verdict Banner */}
      <section
        className="rounded-[14px] border p-5 shadow-xs"
        style={{
          background: 'var(--b-surface)',
          borderColor: 'var(--b-border)',
          borderLeftWidth: 4,
          borderLeftColor: verdictBorderColor,
        }}
      >
        {S && L ? (
          <>
            <div className="text-xs" style={{ color: 'var(--b-muted)' }}>
              Dernier mois analysé :{' '}
              <strong style={{ color: 'var(--b-text)' }}>{moisLong(S.m)}</strong>
              {L.releve ? ` · relevé du ${jour(L.releve)}` : ''}
            </div>
            <div className="text-lg sm:text-xl font-bold mt-1 mb-3" style={{ color: 'var(--b-text)' }}>
              {S.verdict}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Orientation commune', val: S.orient },
                { label: 'Mois consécutifs', val: String(S.consec) },
                { label: 'Signaux en hausse', val: `${L.up ?? 0} sur ${L.dispo ?? 0}` },
                { label: 'Signaux en baisse', val: `${L.down ?? 0} sur ${L.dispo ?? 0}` },
              ].map((tile) => (
                <div
                  key={tile.label}
                  className="rounded-[10px] border px-3 py-2.5"
                  style={{ background: 'var(--b-surface-alt)', borderColor: 'var(--b-border)' }}
                >
                  <div className="text-[11px]" style={{ color: 'var(--b-muted)' }}>
                    {tile.label}
                  </div>
                  <div
                    className="font-mono-num text-[15px] font-semibold mt-0.5"
                    style={{ color: 'var(--b-text)' }}
                  >
                    {tile.val}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs mt-3" style={{ color: 'var(--b-muted)' }}>
              Changement de régime = au moins {data.params.need} signaux sur 4 dans le même sens
              pendant {data.params.confirm} mois consécutifs ou plus.
            </p>
          </>
        ) : (
          <p className="text-sm" style={{ color: 'var(--b-muted)' }}>
            Pas encore assez de mois saisis pour une analyse.
          </p>
        )}
      </section>

      {/* Missing-PMI / Pending months alert banner */}
      {pendingMonths.length > 0 && (
        <div
          className="rounded-[12px] border px-4 py-3 text-sm flex items-start gap-3"
          style={{
            background: dark ? 'rgba(251, 191, 36, 0.14)' : '#FFFBEB',
            borderColor: dark ? 'rgba(251, 191, 36, 0.3)' : '#FDE68A',
            color: dark ? '#FCD34D' : '#92400E',
          }}
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            {pendingMonths.map((item) => (
              <div key={item.m.m}>
                <strong>{moisLong(item.m.m)}</strong> : en attente de {item.missing.join(', ')}.
              </div>
            ))}
            <div className="text-xs opacity-90">
              Les PMI se saisissent dans <code>gave-regime/saisie.csv</code> ; le reste est relevé
              automatiquement.
            </div>
          </div>
        </div>
      )}

      {/* Frise des signaux */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
          Frise des signaux
        </h2>
        <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
          Une ligne par signal, une case par mois. Changement de régime : au moins {data.params.need}{' '}
          cases de la même couleur dans une colonne, {data.params.confirm} mois de suite.{' '}
          {confirmed.length
            ? `Confirmé ${confirmed.length} fois sur la période : ${confirmed.map((m) => moisCourt(m.m)).join(', ')}.`
            : 'Aucun changement confirmé sur la période.'}
        </p>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs mb-3" style={{ color: 'var(--b-muted)' }}>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block w-3 h-3 rounded-[3px]" style={{ background: friseColors.h }} />
            Hausse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block w-3 h-3 rounded-[3px]" style={{ background: friseColors.b }} />
            Baisse
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block w-3 h-3 rounded-[3px]" style={{ background: friseColors.m }} />
            Mixte
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i
              className="inline-block w-3 h-3 rounded-[3px]"
              style={{ border: `1px dashed ${dark ? '#6B7280' : '#94A3B8'}` }}
            />
            Pas de tendance (donnée ou historique manquant)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i
              className="inline-block w-3 h-3 rounded-[3px]"
              style={{ outline: '2px solid var(--b-text)', outlineOffset: 1 }}
            />
            Changement de régime confirmé
          </span>
        </div>

        <div ref={friseScrollRef} className="overflow-x-auto pb-1">
          <div
            className="grid gap-[3px] items-center text-xs min-w-max"
            style={{
              gridTemplateColumns: `max-content repeat(${data.months.length}, minmax(18px, 1fr))`,
              color: 'var(--b-muted)',
            }}
          >
            {SIGNALS.map((sg, i) => (
              <div key={sg.key} className="contents">
                <div className="pr-3 whitespace-nowrap">
                  {i + 1} · {sg.titre}
                </div>
                {data.months.map((m) => {
                  const s = m[sg.key];
                  const trend = s?.trend ?? null;
                  const kind =
                    trend === 'Hausse'
                      ? 'h'
                      : trend === 'Baisse'
                        ? 'b'
                        : trend === 'Mixte'
                          ? 'm'
                          : 'na';
                  const tip = `${moisLong(m.m)} · ${trend ? trend + (s?.lect ? ' · ' + s.lect : '') : 'pas de tendance'}`;
                  return <div key={m.m} title={tip} style={cellStyle(kind, false, false)} />;
                })}
              </div>
            ))}

            {/* Spacer row */}
            <div className="h-2" style={{ gridColumn: '1 / -1' }} />

            {/* Synthesis row */}
            <div className="pr-3 whitespace-nowrap font-semibold" style={{ color: 'var(--b-text)' }}>
              Orientation commune
            </div>
            {data.months.map((m) => {
              const kind =
                m.orient === 'Hausse'
                  ? 'h'
                  : m.orient === 'Baisse'
                    ? 'b'
                    : m.orient === 'Aucune'
                      ? 'none'
                      : 'na';
              const isConf = m.consec != null && m.consec >= data.params.confirm;
              const isCur = Boolean(S && m.m === S.m);
              const tip = `${moisLong(m.m)} · ${m.verdict || "pas encore d'analyse"}`;
              return <div key={m.m} title={tip} style={cellStyle(kind, isConf, isCur)} />;
            })}

            {/* X-axis labels */}
            <div />
            {data.months.map((m) => {
              const mo = Number(m.m.slice(5));
              const label =
                mo === 1
                  ? moisCourt(m.m)
                  : mo % 3 === 1
                    ? toDate(m.m).toLocaleDateString('fr-FR', { month: 'short' })
                    : '';
              return (
                <div
                  key={m.m}
                  className="text-[11px] whitespace-nowrap overflow-visible w-0 pt-0.5"
                  style={{ color: 'var(--b-muted)' }}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4 Signal Cards */}
      {L && S && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {SIGNALS.map((sg, i) => {
            const s = L[sg.key];
            const top = S.signals[i];
            const extra = sg.key === 's4' ? ` · MM 7 ans ${fmt(s?.ma7, 1)}` : '';
            return (
              <section
                key={sg.key}
                className="rounded-[14px] border p-4 shadow-xs flex flex-col justify-between"
                style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
              >
                <div>
                  <div
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--b-muted)' }}
                  >
                    Signal {i + 1}
                  </div>
                  <h2 className="text-[15px] font-bold mt-0.5" style={{ color: 'var(--b-text)' }}>
                    {sg.titre}
                  </h2>
                  <div className="text-xs mb-2" style={{ color: 'var(--b-muted)' }}>
                    {sg.sous}
                  </div>
                  <div
                    className="font-mono-num text-2xl font-bold tracking-tight"
                    style={{ color: 'var(--b-text)' }}
                  >
                    {isNum(s?.v) ? fmt(s.v, sg.dec) + sg.unite : '–'}
                  </div>
                  <div className="text-xs mt-1 mb-2.5 font-mono-num" style={{ color: 'var(--b-muted)' }}>
                    vs mois préc. {sgn(s?.d, sg.dec)} · moy. 12 mois {fmt(s?.avg, sg.dec)}
                    {extra}
                  </div>
                  <TrendPill trend={top?.trend ?? s?.trend ?? null} dark={dark} showArrow />
                </div>
                <p className="text-xs leading-relaxed mt-3" style={{ color: 'var(--b-muted)' }}>
                  {top?.lect || s?.lect || ''}
                </p>
              </section>
            );
          })}
        </div>
      )}

      {/* 4 Historical Charts */}
      {charts && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RegimeChartCard
            title="Signal 1 · Taux US 2 ans et 10 ans"
            caption="Moyennes mensuelles, en %"
            config={charts.c1}
          />
          <RegimeChartCard
            title="Signal 2 · PMI manufacturiers"
            caption="50 = seuil entre expansion et contraction"
            config={charts.c2}
          />
          <RegimeChartCard
            title="Signal 3 · Inflation sous-jacente US"
            caption="Glissement sur 1 an, en % · zone de pause entre les deux seuils"
            config={charts.c3}
          />
          <RegimeChartCard
            title="Signal 4 · Ratio or / TLT"
            caption={charts.c4Caption}
            config={charts.c4}
          />
        </div>
      )}

      {/* Monthly History Table */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--b-text)' }}>
          Historique mensuel
        </h2>
        <p className="text-xs mt-0.5 mb-3" style={{ color: 'var(--b-muted)' }}>
          Chaque valeur est comparée au mois précédent et à la moyenne des 12 mois précédents. Mois
          le plus récent en premier.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-[13px] font-mono-num">
            <thead>
              <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                <th rowSpan={2} className="text-left py-2 px-2 font-semibold font-sans">
                  Mois
                </th>
                <th
                  colSpan={2}
                  className="text-left py-1.5 px-2 font-semibold font-sans border-l"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  1 · Courbe 10a−2a
                </th>
                <th
                  colSpan={2}
                  className="text-left py-1.5 px-2 font-semibold font-sans border-l"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  2 · PMI moyen
                </th>
                <th
                  colSpan={2}
                  className="text-left py-1.5 px-2 font-semibold font-sans border-l"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  3 · Inflation s.-j.
                </th>
                <th
                  colSpan={3}
                  className="text-left py-1.5 px-2 font-semibold font-sans border-l"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  4 · Or / TLT
                </th>
                <th
                  colSpan={3}
                  className="text-left py-1.5 px-2 font-semibold font-sans border-l"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  Synthèse
                </th>
              </tr>
              <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                <th className="text-right py-1.5 px-2 font-semibold font-sans border-l" style={{ borderColor: 'var(--b-border)' }}>
                  Écart
                </th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans">Tendance</th>
                <th className="text-right py-1.5 px-2 font-semibold font-sans border-l" style={{ borderColor: 'var(--b-border)' }}>
                  Valeur
                </th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans">Tendance</th>
                <th className="text-right py-1.5 px-2 font-semibold font-sans border-l" style={{ borderColor: 'var(--b-border)' }}>
                  %
                </th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans">Tendance</th>
                <th className="text-right py-1.5 px-2 font-semibold font-sans border-l" style={{ borderColor: 'var(--b-border)' }}>
                  Ratio
                </th>
                <th className="text-right py-1.5 px-2 font-semibold font-sans">MM 7 ans</th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans">Tendance</th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans border-l" style={{ borderColor: 'var(--b-border)' }}>
                  Orientation
                </th>
                <th className="text-right py-1.5 px-2 font-semibold font-sans">Mois</th>
                <th className="text-left py-1.5 px-2 font-semibold font-sans">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {rowsDesc.map((m) => {
                const isLast = Boolean(S && m.m === S.m);
                return (
                  <tr
                    key={m.m}
                    style={{
                      borderBottom: '1px solid var(--b-border)',
                      background: isLast ? 'var(--b-accent-soft)' : 'transparent',
                      fontWeight: isLast ? 600 : 400,
                    }}
                  >
                    <td className="py-2 px-2 whitespace-nowrap font-sans">{moisCourt(m.m)}</td>
                    <td
                      className="py-2 px-2 text-right whitespace-nowrap border-l"
                      style={{ borderColor: 'var(--b-border)' }}
                      title={m.s1?.lect || ''}
                    >
                      {fmt(m.s1?.v, 2)}
                    </td>
                    <td className="py-2 px-2">
                      <TrendPill trend={m.s1?.trend ?? null} dark={dark} />
                    </td>
                    <td
                      className="py-2 px-2 text-right whitespace-nowrap border-l"
                      style={{ borderColor: 'var(--b-border)' }}
                      title={m.s2?.lect || ''}
                    >
                      {fmt(m.s2?.v, 1)}
                    </td>
                    <td className="py-2 px-2">
                      <TrendPill trend={m.s2?.trend ?? null} dark={dark} />
                    </td>
                    <td
                      className="py-2 px-2 text-right whitespace-nowrap border-l"
                      style={{ borderColor: 'var(--b-border)' }}
                      title={m.s3?.lect || ''}
                    >
                      {fmt(m.s3?.v, 1)}
                    </td>
                    <td className="py-2 px-2">
                      <TrendPill trend={m.s3?.trend ?? null} dark={dark} />
                    </td>
                    <td
                      className="py-2 px-2 text-right whitespace-nowrap border-l"
                      style={{ borderColor: 'var(--b-border)' }}
                      title={m.s4?.lect || ''}
                    >
                      {fmt(m.s4?.v, 1)}
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap">{fmt(m.s4?.ma7, 1)}</td>
                    <td className="py-2 px-2">
                      <TrendPill trend={m.s4?.trend ?? null} dark={dark} />
                    </td>
                    <td className="py-2 px-2 border-l" style={{ borderColor: 'var(--b-border)' }}>
                      {m.orient ? (
                        m.orient === 'Aucune' ? (
                          <span className="font-sans" style={{ color: 'var(--b-muted)' }}>
                            Aucune
                          </span>
                        ) : (
                          <TrendPill trend={m.orient} dark={dark} />
                        )
                      ) : (
                        <span style={{ color: 'var(--b-muted)' }}>–</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap">
                      {m.consec == null ? '–' : m.consec}
                    </td>
                    <td
                      className="py-2 px-2 font-sans min-w-[200px] max-w-[340px]"
                      style={{ color: 'var(--b-muted)' }}
                    >
                      {m.verdict || ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collapsible Données du mois (saisie.csv) */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        <details>
          <summary className="cursor-pointer list-none flex items-center justify-between gap-2 select-none">
            <div>
              <span className="font-bold text-[15px]" style={{ color: 'var(--b-text)' }}>
                Données du mois
              </span>{' '}
              <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
                (fichier saisie.csv : collecte automatique, PMI saisis à la main)
              </span>
            </div>
            <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--b-muted)' }} />
          </summary>
          <div className="overflow-x-auto mt-3">
            <table className="w-full border-collapse text-xs sm:text-[13px] font-mono-num">
              <thead>
                <tr style={{ color: 'var(--b-muted)', borderBottom: '1px solid var(--b-border)' }}>
                  <th className="text-left py-2 px-2 font-sans">Mois</th>
                  <th className="text-left py-2 px-2 font-sans">Relevé</th>
                  <th className="text-right py-2 px-2 font-sans">Taux 2 ans</th>
                  <th className="text-right py-2 px-2 font-sans">Taux 10 ans</th>
                  <th className="text-right py-2 px-2 font-sans">PMI ISM US</th>
                  <th className="text-right py-2 px-2 font-sans">PMI zone euro</th>
                  <th className="text-right py-2 px-2 font-sans">PMI Chine</th>
                  <th className="text-right py-2 px-2 font-sans">Inflation s.-j.</th>
                  <th className="text-right py-2 px-2 font-sans">Or ($/once)</th>
                  <th className="text-right py-2 px-2 font-sans">TLT ($)</th>
                </tr>
              </thead>
              <tbody>
                {rowsDesc.map((m) => (
                  <tr key={m.m} style={{ borderBottom: '1px solid var(--b-border)' }}>
                    <td className="py-1.5 px-2 whitespace-nowrap font-sans">
                      {moisCourt(m.m)}
                      {m.note ? ' *' : ''}
                    </td>
                    <td className="py-1.5 px-2 whitespace-nowrap" style={{ color: 'var(--b-muted)' }}>
                      {m.releve ? new Date(m.releve + 'T00:00:00').toLocaleDateString('fr-FR') : '–'}
                    </td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.t2, 2)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.t10, 2)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.ism, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.ez, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.cn, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.s3?.v, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.gold, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{fmt(m.tlt, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {notedRows.length > 0 && (
            <div className="mt-3 text-xs" style={{ color: 'var(--b-muted)' }}>
              <p className="font-semibold mb-1">* Notes</p>
              <ul className="list-disc pl-5 space-y-1">
                {notedRows.map((m) => (
                  <li key={m.m}>
                    <strong style={{ color: 'var(--b-text)' }}>{moisCourt(m.m)}</strong> : {m.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </details>
      </section>

      {/* Parameters Table */}
      <section
        className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
        style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
      >
        <h2 className="text-[15px] font-bold tracking-tight mb-3" style={{ color: 'var(--b-text)' }}>
          Paramètres des règles
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-[minmax(180px,280px)_1fr] gap-y-2.5 gap-x-5 text-sm">
          {data.params_table.map(([label, val, note]) => (
            <div key={label} className="contents">
              <dt className="font-semibold text-[13px]" style={{ color: 'var(--b-text)' }}>
                {label}
              </dt>
              <dd className="text-[13px]" style={{ color: 'var(--b-muted)' }}>
                <strong className="font-mono-num" style={{ color: 'var(--b-text)' }}>
                  {typeof val === 'number' ? fmt(val, Number.isInteger(val) ? 0 : 1) : val}
                </strong>
                {note && <span className="block text-xs mt-0.5 opacity-85">{note}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs mt-3" style={{ color: 'var(--b-muted)' }}>
          Réglables dans le fichier <code>gave-regime/parametres.json</code>.
        </p>
      </section>

      {/* Mode d'emploi Guide Sections (collapsible cleanly) */}
      {guideSections.length > 0 && (
        <section
          className="rounded-[14px] border p-4 sm:p-5 shadow-xs"
          style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
        >
          <details>
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 select-none">
              <div>
                <span className="font-bold text-[15px]" style={{ color: 'var(--b-text)' }}>
                  Mode d&apos;emploi &amp; origine des données
                </span>{' '}
                <span className="text-xs" style={{ color: 'var(--b-muted)' }}>
                  ({guideSections.length} sections : routine mensuelle, signaux, régimes, sources)
                </span>
              </div>
              <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--b-muted)' }} />
            </summary>
            <div className="mt-4 space-y-5">
              {guideSections.map((sec) => (
                <div
                  key={sec.title}
                  className="pt-4 border-t first:pt-0 first:border-t-0"
                  style={{ borderColor: 'var(--b-border)' }}
                >
                  <h3 className="text-sm font-bold mb-2.5" style={{ color: 'var(--b-text)' }}>
                    {sec.title}
                  </h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-[minmax(160px,240px)_1fr] gap-y-2.5 gap-x-5 text-[13px]">
                    {sec.rows.map(([a, b, c], idx) => (
                      <div key={idx} className="contents">
                        <dt className="font-semibold" style={{ color: 'var(--b-text)' }}>
                          {a}
                        </dt>
                        <dd style={{ color: 'var(--b-muted)' }}>
                          {b || ''}
                          {c && <span className="block text-xs mt-0.5 opacity-80">{c}</span>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </details>
        </section>
      )}

      {/* Disclaimer */}
      <p className="text-xs leading-relaxed" style={{ color: 'var(--b-muted)' }}>
        Outil de suivi personnel, pas un conseil en investissement. Taux, inflation, or et TLT :
        collecte automatique (FRED, Yahoo Finance) ; PMI saisis à la main. Vérifiez les chiffres avant
        de décider.
      </p>
    </div>
  );
}
