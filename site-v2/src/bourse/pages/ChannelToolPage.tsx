import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import { useBourse } from '../context/BourseContext';
import {
  AboutCompanyCard,
  FundamentalsPanelView,
  RegressionChannelChart,
  buildPriceTrend,
} from '../components/RegressionChannelChart';
import { loadLookup } from '../lib/dataLoader';
import {
  commitLookupRequest,
  ghActionsUrl,
  ghReadLarge,
  guessYahooSymbol,
  loadGhConfig,
  searchYahooSymbols,
} from '../lib/vault';
import type {
  FinancialsPanel,
  FinancialsRow,
  LookupData,
  PriceTrend,
  PriceTrendSeries,
  StockBusiness,
  StockEntry,
  StockExchange,
  SymbolSearchItem,
  UnlockedGhSession,
} from '../lib/types';

const TD_KEY_STORAGE = 'garp-twelvedata-key';
const STALE_DAYS = 7;
const WAIT_MS = 4 * 60000;
const POLL_MS = 10000;

interface WatchlistRecord extends StockEntry {
  _pid: string;
  _pname: string;
}

interface SearchOption {
  symbol: string;
  name: string;
  local: boolean;
  tag?: string;
  exchange?: string;
  country?: string;
  us?: boolean;
  yahoo?: string | null;
  record?: WatchlistRecord;
}

interface ActiveChartState {
  sourceKind: 'watchlist' | 'yahoo' | 'twelvedata';
  symbol: string;
  title: string;
  currency?: string | null;
  exchange?: StockExchange | string | null;
  priceTrend: PriceTrend;
  fundamentals: FinancialsPanel | null;
  business: StockBusiness | null;
  companyName?: string;
  watchlistPid?: string;
  watchlistPname?: string;
  yahooGeneratedAt?: string;
  yahooAgeDays?: number;
  yahooSym?: string;
  tdTicker?: string;
  tdExchange?: string | null;
  noteText?: string;
  onLoadDividends?: () => Promise<PriceTrendSeries | null>;
}

function getTdKey(): string {
  try {
    return localStorage.getItem(TD_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

function ageDays(iso: string): number {
  return (Date.now() - Date.parse(iso)) / 864e5;
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function fyFromEnd(end: string): string {
  const d = new Date(`${end}T00:00:00Z`);
  return `FY${d.getUTCMonth() === 0 && d.getUTCDate() <= 10 ? d.getUTCFullYear() - 1 : d.getUTCFullYear()}`;
}

// ---------- Twelve Data live fetchers (matching Bourse/assets/channel-page.js) ----------

async function fetchTwelveDataPrices(
  tk: string,
  exch: string | null,
  withDivs = false
): Promise<{ meta: Record<string, string>; series: [string, number][] }> {
  const today = new Date().toISOString().slice(0, 10);
  const cacheKey = `garp-td-${tk}-${exch || ''}${withDivs ? '-tr' : ''}-${today}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached) as { meta: Record<string, string>; series: [string, number][] };
  } catch {
    // ignore
  }
  const key = getTdKey();
  if (!key) {
    throw new Error(
      `${tk} is not in the watchlist. Add a free Twelve Data API key below (kept only in this browser) to chart it live.`
    );
  }
  const url =
    `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(tk)}` +
    (exch ? `&exchange=${encodeURIComponent(exch)}` : '') +
    `&interval=1week&outputsize=5000&order=ASC${withDivs ? '&adjust=all' : ''}&apikey=${encodeURIComponent(key)}`;

  let json: {
    status?: string;
    message?: string;
    meta?: Record<string, string>;
    values?: { datetime: string; close: string }[];
  };
  try {
    const res = await fetch(url);
    json = (await res.json()) as typeof json;
  } catch {
    throw new Error('Could not reach Twelve Data. Check your connection and try again.');
  }
  if (json.status === 'error' || !Array.isArray(json.values)) {
    throw new Error(`Twelve Data: ${json.message || 'no data for this ticker.'}`);
  }
  const series: [string, number][] = json.values
    .map((v) => [v.datetime.slice(0, 10), parseFloat(v.close)] as [string, number])
    .filter(([, c]) => Number.isFinite(c) && c > 0);
  const out = { meta: json.meta || {}, series };
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify(out));
  } catch {
    // ignore
  }
  return out;
}

async function fetchTwelveDataFundamentals(
  tk: string,
  exch: string | null
): Promise<FinancialsPanel> {
  const cacheKey = `garp-tdf3-${tk}-${exch || ''}`;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null') as {
      at: number;
      data: FinancialsPanel;
    } | null;
    if (cached && Date.now() - cached.at < 7 * 864e5) return cached.data;
  } catch {
    // ignore
  }
  const key = getTdKey();
  const q =
    `symbol=${encodeURIComponent(tk)}` +
    (exch ? `&exchange=${encodeURIComponent(exch)}` : '') +
    `&apikey=${encodeURIComponent(key)}`;

  const get = async (path: string): Promise<Record<string, unknown>> => {
    try {
      const res = await fetch(
        `https://api.twelvedata.com/${path}${path.includes('?') ? '&' : '?'}${q}`
      );
      const j = (await res.json()) as Record<string, unknown>;
      return j.status === 'error' ? { error: String(j.message || 'error') } : j;
    } catch {
      return { error: 'could not reach Twelve Data' };
    }
  };

  const [inc, cf, dv, bs] = await Promise.all([
    get('income_statement?period=annual'),
    get('cash_flow?period=annual'),
    get('dividends?range=full'),
    get('balance_sheet?period=annual'),
  ]);

  type TempRow = FinancialsRow & { _shares?: number | null; _equity?: number | null; _ni?: number | null };
  const rows: Record<string, TempRow> = {};
  const errors: Record<string, string> = {};
  const slot = (end: string): TempRow =>
    (rows[end] = rows[end] || { end, fy: fyFromEnd(end) });
  const planMsg = (what: string, e: string) =>
    `${what}: not available (${/plan|upgrade|grow|pro/i.test(e) ? 'needs a paid Twelve Data plan' : e}).`;

  if (typeof inc.error === 'string') {
    errors.eps = planMsg('EPS', inc.error);
  } else {
    const list = (inc.income_statement as Record<string, unknown>[]) || [];
    list.forEach((x) => {
      const fd = String(x.fiscal_date || '');
      if (!fd) return;
      const r = slot(fd);
      r.eps = (x.eps_diluted ?? x.eps_basic ?? null) as number | null;
      r._shares = (x.diluted_shares_outstanding ?? x.basic_shares_outstanding ?? null) as number | null;
      r._ni = (x.net_income ?? null) as number | null;
    });
  }

  const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 21 * 864e5;
  if (typeof bs.error === 'string') {
    errors.bs = planMsg('Equity', bs.error);
  } else {
    const list = (bs.balance_sheet as Record<string, unknown>[]) || [];
    list.forEach((x) => {
      const se = x.shareholders_equity as { total_shareholders_equity?: number } | undefined;
      const eq = se?.total_shareholders_equity ?? null;
      const fd = String(x.fiscal_date || '');
      if (eq == null || !fd) return;
      const matchKey = Object.keys(rows).find((e) => near(e, fd));
      slot(matchKey || fd)._equity = eq;
    });
  }

  if (typeof cf.error === 'string') {
    errors.cf = planMsg('Cash flow', cf.error);
  } else {
    const list = (cf.cash_flow as Record<string, unknown>[]) || [];
    list.forEach((x) => {
      const fd = String(x.fiscal_date || '');
      if (!fd) return;
      const r = slot(fd);
      const op = x.operating_activities as { operating_cash_flow?: number } | undefined;
      r.ocf = op?.operating_cash_flow ?? null;
      r.fcf = (x.free_cash_flow ?? null) as number | null;
    });
  }

  const divs: [string, number][] =
    typeof dv.error === 'string'
      ? []
      : (((dv.dividends as { ex_date: string; amount: number }[]) || [])
          .map((d) => [d.ex_date, Number(d.amount)] as [string, number])
          .filter(([, a]) => a > 0));
  if (typeof dv.error === 'string') {
    errors.dps = planMsg('Dividends', dv.error);
  }

  const ordered = Object.values(rows).sort((a, b) => (a.end < b.end ? -1 : 1));
  ordered.forEach((r, i) => {
    r.fcf_ps = r.fcf != null && r._shares ? r.fcf / r._shares : null;
    r.bvps = r._equity != null && r._shares ? r._equity / r._shares : null;
    const open = i > 0 ? ordered[i - 1]._equity : null;
    const base =
      open != null && open > 0 && r._equity != null ? (open + r._equity) / 2 : r._equity ?? null;
    r.roe =
      r._ni != null && r._equity != null && r._equity > 0 && base != null && base > 0
        ? r._ni / base
        : null;
  });

  ordered.forEach((r, i) => {
    const start =
      i > 0
        ? ordered[i - 1].end
        : new Date(Date.parse(r.end) - 365 * 864e5).toISOString().slice(0, 10);
    r.dps =
      typeof dv.error === 'string'
        ? null
        : divs.filter(([d]) => d > start && d <= r.end).reduce((s, [, a]) => s + a, 0);
  });

  const cleanRows: FinancialsRow[] = ordered.slice(-10).map((r) => ({
    end: r.end,
    fy: r.fy,
    eps: r.eps,
    ocf: r.ocf,
    fcf: r.fcf,
    fcf_ps: r.fcf_ps,
    bvps: r.bvps,
    roe: r.roe,
    dps: r.dps,
  }));

  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const meta = (inc.meta || cf.meta || dv.meta || {}) as { currency?: string };
  const data: FinancialsPanel = {
    currency: meta.currency || 'USD',
    source: 'Twelve Data',
    pays_dividends: typeof dv.error === 'string' ? undefined : divs.length > 0,
    rows: cleanRows,
    ttm: {
      dps:
        typeof dv.error === 'string'
          ? null
          : divs.filter(([d]) => d > yearAgo).reduce((s, [, a]) => s + a, 0),
    },
    errors,
    message: Object.values(errors).join(' '),
  };

  if (!Object.keys(errors).length) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data }));
    } catch {
      // ignore
    }
  }
  return data;
}

async function fetchTwelveDataProfile(
  tk: string,
  exch: string | null
): Promise<StockBusiness> {
  const cacheKey = `garp-tdp-${tk}-${exch || ''}`;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null') as {
      at: number;
      data: StockBusiness;
    } | null;
    if (cached && Date.now() - cached.at < 30 * 864e5) return cached.data;
  } catch {
    // ignore
  }
  const key = getTdKey();
  const url =
    `https://api.twelvedata.com/profile?symbol=${encodeURIComponent(tk)}` +
    (exch ? `&exchange=${encodeURIComponent(exch)}` : '') +
    `&apikey=${encodeURIComponent(key)}`;

  try {
    const j = (await (await fetch(url)).json()) as Record<string, unknown>;
    if (j.status === 'error') {
      const msg = String(j.message || 'error');
      return {
        message:
          'Company profile not available' +
          (/plan|upgrade|grow|pro/i.test(msg) ? ' on your Twelve Data plan.' : `: ${msg}.`),
      };
    }
    const data: StockBusiness = {
      summary: (j.description as string) || null,
      website: (j.website as string) || null,
      employees: typeof j.employees === 'number' ? j.employees : null,
      city: (j.city as string) || null,
      country: (j.country as string) || null,
      source: 'Twelve Data',
      name: (j.name as string) || null,
    };
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data }));
    } catch {
      // ignore
    }
    return data;
  } catch {
    return { message: 'Company profile: could not reach Twelve Data.' };
  }
}

// ---------- Main ChannelToolPage ----------

export function ChannelToolPage() {
  const { ticker: paramTicker } = useParams<{ ticker?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { manifest, portfoliosCache, getPortfolio, setPageTitle } = useBourse();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchOption[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    kind?: 'info' | 'warn';
    actionsUrl?: string;
  } | null>(null);
  const [activeChart, setActiveChart] = useState<ActiveChartState | null>(null);

  // Twelve Data key box
  const [tdKeySaved, setTdKeySaved] = useState<boolean>(() => Boolean(getTdKey()));
  const [tdKeyInput, setTdKeyInput] = useState('');
  const [keyBoxOpen, setKeyBoxOpen] = useState(false);

  // Yahoo GitHub lookup password modal
  const [pwPrompt, setPwPrompt] = useState<{
    sym: string;
    tk: string;
    exch: string | null;
    prevGeneratedAt: string | null;
    interim: boolean;
    myRun: number;
  } | null>(null);
  const [pwInput, setPwInput] = useState('');
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const runRef = useRef(0);
  const searchSeqRef = useRef(0);
  const ghSessionRef = useRef<UnlockedGhSession | null>(null);
  const lastRequestedRef = useRef<{ tk: string; exch: string | null; ysym?: string | null } | null>(
    null
  );

  // Preload all portfolios so watchlist search & instant resolution work across DX, DI, etc.
  useEffect(() => {
    if (!manifest?.portfolios?.length) return;
    manifest.portfolios.forEach((p) => {
      if (!portfoliosCache[p.id.toLowerCase()]) {
        getPortfolio(p.id).catch(() => {});
      }
    });
  }, [manifest, portfoliosCache, getPortfolio]);

  // Flat list of all active watchlist tickers across portfolios
  const allWatchlist = useMemo<WatchlistRecord[]>(() => {
    const out: WatchlistRecord[] = [];
    const seen = new Set<string>();
    const pfs = manifest?.portfolios || [];
    for (const pf of pfs) {
      const data = portfoliosCache[pf.id.toLowerCase()];
      if (!data) continue;
      for (const r of data.tickers || []) {
        if (r.status === 'removed' || seen.has(r.ticker)) continue;
        seen.add(r.ticker);
        out.push({ ...r, _pid: pf.id, _pname: pf.name || pf.id.toUpperCase() });
      }
    }
    return out;
  }, [manifest, portfoliosCache]);

  const matchWatchlist = useCallback(
    (q: string): SearchOption[] => {
      const u = q.toUpperCase();
      const l = q.toLowerCase();
      const wordStart = new RegExp(`(^|[^a-z0-9])${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
      const score = (r: WatchlistRecord) => {
        const name = (r.company || '').toLowerCase();
        if (r.ticker === u) return 0;
        if (r.ticker.startsWith(u)) return 1;
        if (wordStart.test(name)) return 2;
        if (name.includes(l)) return 3;
        return 9;
      };
      return allWatchlist
        .map((r) => [score(r), r] as const)
        .filter(([s]) => s < 9)
        .sort((a, b) => a[0] - b[0])
        .slice(0, 6)
        .map(([, r]) => ({
          symbol: r.ticker,
          name: r.company,
          local: true,
          tag: r._pname,
          record: r,
        }));
    },
    [allWatchlist]
  );

  // Debounced autocomplete
  const handleInputChange = (val: string) => {
    setQuery(val);
    const q = val.trim();
    const mySeq = ++searchSeqRef.current;
    if (!q) {
      setSuggestions([]);
      setSuggestOpen(false);
      setActiveIdx(-1);
      return;
    }
    const loc = matchWatchlist(q);
    setSuggestions(loc);
    setSuggestOpen(loc.length > 0);
    setActiveIdx(-1);

    if (q.length < 2) return;
    window.setTimeout(async () => {
      if (mySeq !== searchSeqRef.current) return;
      let remoteItems: SymbolSearchItem[] = [];
      try {
        remoteItems = await searchYahooSymbols(q);
      } catch {
        return;
      }
      if (mySeq !== searchSeqRef.current) return;
      const localNow = matchWatchlist(q);
      const have = new Set(localNow.map((x) => x.symbol));
      const merged: SearchOption[] = [
        ...localNow,
        ...remoteItems
          .filter((x) => !(x.us && have.has(x.symbol)))
          .map((x) => ({
            symbol: x.symbol,
            name: x.name,
            local: false,
            exchange: x.exchange,
            country: x.country,
            us: x.us,
            yahoo: x.yahoo,
          })),
      ].slice(0, 10);
      setSuggestions(merged);
      setSuggestOpen(merged.length > 0);
    }, 250);
  };

  // Show Twelve Data chart (live fallback)
  const showTwelveData = useCallback(
    async (tk: string, exch: string | null, myRun: number, why: string | null): Promise<boolean> => {
      const because = why ? ` Yahoo Finance wasn't used: ${why}.` : '';
      if (!getTdKey()) {
        setActiveChart(null);
        setStatusMsg({
          text: `No data for ${tk} yet.${because} Add a free Twelve Data API key below (stays in this browser) to chart it now.`,
          kind: 'warn',
        });
        setKeyBoxOpen(true);
        return false;
      }
      setStatusMsg({
        text: `Loading ${tk}${exch ? ` (${exch})` : ''} from Twelve Data…`,
        kind: 'info',
      });
      try {
        const [{ meta, series }, fund, prof] = await Promise.all([
          fetchTwelveDataPrices(tk, exch, false),
          fetchTwelveDataFundamentals(tk, exch).catch(() => null),
          fetchTwelveDataProfile(tk, exch).catch(() => null),
        ]);
        const pt = buildPriceTrend(series, {
          symbol: meta.symbol || tk,
          currency: meta.currency,
          exchange: exch || meta.exchange,
        });
        if (!pt) {
          throw new Error(`Not enough price history for ${tk} (needs at least 30 weeks).`);
        }
        if (myRun !== runRef.current) return false;
        setStatusMsg(why ? { text: `Showing Twelve Data.${because}`, kind: 'warn' } : null);
        setActiveChart({
          sourceKind: 'twelvedata',
          symbol: meta.symbol || tk,
          title: [meta.symbol || tk, meta.exchange].filter(Boolean).join(' · '),
          currency: meta.currency,
          exchange: exch || meta.exchange,
          priceTrend: pt,
          fundamentals: fund || { rows: [], message: 'EPS, dividends and cash flow could not be loaded.' },
          business: prof || { message: 'Company profile could not be loaded.' },
          companyName: prof?.name || meta.symbol || tk,
          tdTicker: tk,
          tdExchange: exch,
          noteText: `Live from Twelve Data: ${series.length} weekly closes (${series[0][0]} → ${series[series.length - 1][0]}). Computed in the browser from weekly closes.`,
          onLoadDividends:
            fund && fund.pays_dividends === false
              ? undefined
              : async () => {
                  const tr = await fetchTwelveDataPrices(tk, exch, true);
                  const built = buildPriceTrend(tr.series);
                  return built
                    ? { weekly: built.weekly, ma200: built.ma200, fits: built.fits }
                    : null;
                },
        });
        return true;
      } catch (err) {
        if (myRun !== runRef.current) return false;
        setActiveChart(null);
        const msg = err instanceof Error ? err.message : 'Twelve Data error.';
        setStatusMsg({ text: `${msg}${because}`, kind: 'warn' });
        if (/API key/i.test(msg)) setKeyBoxOpen(true);
        return false;
      }
    },
    []
  );

  // Mount a Yahoo LookupData record
  const mountYahooRecord = useCallback((rec: LookupData, sym: string, tk: string, exch: string | null) => {
    if (!rec.price_trend) return;
    const age = ageDays(rec.generated_at);
    const isOld = age > STALE_DAYS;
    setActiveChart({
      sourceKind: 'yahoo',
      symbol: rec.symbol,
      title: `${rec.symbol}${rec.company ? ` · ${rec.company}` : ''}`,
      currency: rec.currency,
      exchange: rec.exchange,
      priceTrend: rec.price_trend,
      fundamentals: rec.fundamentals || null,
      business: rec.business || null,
      companyName: rec.company || rec.symbol,
      yahooGeneratedAt: rec.generated_at,
      yahooAgeDays: Math.floor(age),
      yahooSym: sym,
      tdTicker: tk,
      tdExchange: exch,
    });
    if (isOld) {
      setStatusMsg({
        text: `This Yahoo Finance data is ${Math.floor(age)} days old. Use "Refresh from Yahoo" below the graph for current prices.`,
        kind: 'info',
      });
    } else {
      setStatusMsg(null);
    }
  }, []);

  // Poll GitHub lookup workflow after committing a lookup request
  const pollGitHubLookup = useCallback(
    async (
      session: UnlockedGhSession,
      lookupPath: string,
      sym: string,
      tk: string,
      exch: string | null,
      myRun: number,
      prevGeneratedAt: string | null,
      interim: boolean
    ) => {
      const started = Date.now();
      const actUrl = ghActionsUrl(session);

      const fallback = (why: string) => {
        if (myRun !== runRef.current) return;
        if (interim) {
          setStatusMsg({
            text: `Showing Twelve Data: Yahoo Finance wasn't used (${why}).`,
            kind: 'warn',
          });
        } else {
          showTwelveData(tk, exch, myRun, why);
        }
      };

      const updateTick = () => {
        const secs = Math.round((Date.now() - started) / 1000);
        setStatusMsg({
          text:
            `Fetching Yahoo Finance data for ${sym} on GitHub (usually 1–2 minutes` +
            `${secs >= 10 ? `, ${secs}s elapsed` : ''}).` +
            (interim ? ' Twelve Data is shown meanwhile.' : ''),
          kind: 'info',
          actionsUrl: actUrl,
        });
      };

      updateTick();

      while (myRun === runRef.current) {
        await new Promise((r) => window.setTimeout(r, POLL_MS));
        if (myRun !== runRef.current) return;
        updateTick();
        try {
          const text = await ghReadLarge(session, lookupPath);
          const rec = JSON.parse(text) as LookupData;
          if (rec.generated_at && rec.generated_at !== prevGeneratedAt) {
            if (rec.error) {
              fallback(`Yahoo Finance has no data for ${sym}`);
              return;
            }
            mountYahooRecord(rec, sym, tk, exch);
            return;
          }
        } catch (err) {
          const status = (err as { status?: number })?.status;
          if (status && status !== 404) {
            fallback(`GitHub error: ${err instanceof Error ? err.message : String(status)}`);
            return;
          }
        }

        if (Date.now() - started > WAIT_MS) {
          fallback(`no result from GitHub after ${WAIT_MS / 60000} minutes`);
          return;
        }
      }
    },
    [mountYahooRecord, showTwelveData]
  );

  // Start Yahoo GitHub fetch (either using in-memory unlocked session or asking site password)
  const triggerYahooGitHubFetch = useCallback(
    async (
      sym: string,
      tk: string,
      exch: string | null,
      myRun: number,
      prevGeneratedAt: string | null,
      interim: boolean
    ) => {
      const cfg = await loadGhConfig();
      if (myRun !== runRef.current) return;
      if (!cfg) {
        const why =
          "saving to GitHub isn't set up yet (configure it once under Add stock on a portfolio page)";
        if (interim) {
          setStatusMsg({
            text: `Showing Twelve Data: Yahoo Finance wasn't used (${why}).`,
            kind: 'warn',
          });
        } else {
          showTwelveData(tk, exch, myRun, why);
        }
        return;
      }

      // Open password prompt modal so user confirms requesting lookup from GitHub
      setPwErr(null);
      setPwInput('');
      setPwPrompt({ sym, tk, exch, prevGeneratedAt, interim, myRun });
    },
    [showTwelveData]
  );

  // Main source waterfall: 1) Watchlist -> 2) data/lookup/<SYMBOL>.json -> 3) GitHub Yahoo / Twelve Data
  const showTicker = useCallback(
    async (rawTk: string, exch: string | null = null, ysym?: string | null) => {
      const tk = rawTk.trim().toUpperCase();
      if (!tk) return;
      const myRun = ++runRef.current;
      lastRequestedRef.current = { tk, exch, ysym };
      setQuery(tk);
      setSuggestOpen(false);
      setPwPrompt(null);
      setPageTitle(`${tk} · Regression Channel`);

      // 1) Watchlist precomputed data
      const wl = !exch ? allWatchlist.find((r) => r.ticker.toUpperCase() === tk) : null;
      if (wl && wl.price_trend) {
        setStatusMsg(null);
        setActiveChart({
          sourceKind: 'watchlist',
          symbol: wl.ticker,
          title: `${wl.ticker} · ${wl.company}`,
          currency: wl.currency,
          exchange: wl.exchange,
          priceTrend: wl.price_trend,
          fundamentals: wl.fundamentals || null,
          business: wl.kind === 'option' ? null : wl.business || null,
          companyName: wl.company,
          watchlistPid: wl._pid,
          watchlistPname: wl._pname,
        });
        return;
      }

      // 2) Saved Yahoo lookup JSON
      const sym = ysym !== undefined ? ysym : exch ? null : guessYahooSymbol(tk);
      if (!sym) {
        await showTwelveData(tk, exch, myRun, 'this listing has no Yahoo Finance equivalent');
        return;
      }

      setActiveChart(null);
      setStatusMsg({
        text: `Loading ${tk}${exch ? ` (${exch})` : ''}…`,
        kind: 'info',
      });

      let saved: LookupData | null = null;
      try {
        saved = await loadLookup(sym);
      } catch {
        saved = null;
      }
      if (myRun !== runRef.current) return;

      if (saved && !saved.error && saved.price_trend) {
        mountYahooRecord(saved, sym, tk, exch);
        return;
      }
      if (saved && saved.error && ageDays(saved.generated_at) <= STALE_DAYS) {
        await showTwelveData(tk, exch, myRun, `Yahoo Finance has no data for ${sym}`);
        return;
      }

      // 3) Not fetched yet: if Twelve Data key exists, show it immediately, then offer/request Yahoo lookup
      const interim = Boolean(getTdKey()) && (await showTwelveData(tk, exch, myRun, null));
      if (myRun !== runRef.current) return;
      await triggerYahooGitHubFetch(
        sym,
        tk,
        exch,
        myRun,
        saved ? saved.generated_at : null,
        interim
      );
    },
    [allWatchlist, mountYahooRecord, setPageTitle, showTwelveData, triggerYahooGitHubFetch]
  );

  // Sync URL param `/channel/:ticker` or `?t=` on mount / route change
  const urlTicker = (paramTicker || searchParams.get('t') || '').trim().toUpperCase();
  const initialLoadedRef = useRef<string | null>(null);

  useEffect(() => {
    setPageTitle(urlTicker ? `${urlTicker} · Regression Channel` : 'Regression Channel · Bourse');
    if (!urlTicker) return;
    // Wait briefly if manifest exists and watchlist is still loading so watchlist tickers hit step 1 first
    const pfs = manifest?.portfolios || [];
    const allLoaded = pfs.every((p) => Boolean(portfoliosCache[p.id.toLowerCase()]));
    if (pfs.length > 0 && !allLoaded) return;
    if (initialLoadedRef.current === urlTicker) return;
    initialLoadedRef.current = urlTicker;
    showTicker(urlTicker, searchParams.get('x'), searchParams.get('y') || undefined);
  }, [urlTicker, manifest, portfoliosCache, searchParams, setPageTitle, showTicker]);

  const pickOption = (opt: SearchOption) => {
    setSuggestOpen(false);
    setActiveIdx(-1);
    if (opt.local) {
      initialLoadedRef.current = opt.symbol.toUpperCase();
      navigate(`/channel/${encodeURIComponent(opt.symbol)}`, { replace: true });
      showTicker(opt.symbol, null);
    } else {
      const exch = opt.us ? null : opt.exchange || null;
      const ysym = opt.us ? opt.symbol.replace(/\./g, '-') : opt.yahoo ?? null;
      initialLoadedRef.current = opt.symbol.toUpperCase();
      navigate(`/channel/${encodeURIComponent(opt.symbol)}`, { replace: true });
      showTicker(opt.symbol, exch, ysym);
    }
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (activeIdx >= 0 && suggestions[activeIdx]) {
      pickOption(suggestions[activeIdx]);
      return;
    }
    const exact = suggestions.find(
      (it) => it.symbol.toUpperCase() === q.toUpperCase() && (it.local || it.us)
    );
    if (exact) {
      pickOption(exact);
      return;
    }
    if (suggestions.length > 0) {
      pickOption(suggestions[0]);
      return;
    }
    // Typed fast without waiting for dropdown: check watchlist first, then remote search
    const loc = matchWatchlist(q);
    if (loc.length && loc[0].symbol === q.toUpperCase()) {
      pickOption(loc[0]);
      return;
    }
    let found: SymbolSearchItem[] = [];
    try {
      found = await searchYahooSymbols(q);
    } catch {
      found = [];
    }
    const tickerLike = /^[A-Za-z0-9.\-]{1,10}$/.test(q);
    const sameUs = found.find((it) => it.symbol.toUpperCase() === q.toUpperCase() && it.us);
    if (sameUs || (tickerLike && !found.length)) {
      const up = q.toUpperCase();
      initialLoadedRef.current = up;
      navigate(`/channel/${encodeURIComponent(up)}`, { replace: true });
      showTicker(up, null);
      return;
    }
    if (found.length) {
      const top = found[0];
      pickOption({
        symbol: top.symbol,
        name: top.name,
        local: false,
        exchange: top.exchange,
        country: top.country,
        us: top.us,
        yahoo: top.yahoo,
      });
      return;
    }
    setStatusMsg({ text: `No stock found for "${q}".`, kind: 'warn' });
  };

  const handleSaveTdKey = () => {
    const v = tdKeyInput.trim();
    if (!v) return;
    try {
      localStorage.setItem(TD_KEY_STORAGE, v);
    } catch {
      // ignore
    }
    setTdKeyInput('');
    setTdKeySaved(true);
    if (lastRequestedRef.current && !activeChart) {
      const { tk, exch, ysym } = lastRequestedRef.current;
      showTicker(tk, exch, ysym);
    }
  };

  const handleClearTdKey = () => {
    try {
      localStorage.removeItem(TD_KEY_STORAGE);
    } catch {
      // ignore
    }
    setTdKeySaved(false);
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pwPrompt) return;
    if (!pwInput) {
      setPwErr('Enter the site password.');
      return;
    }
    setPwBusy(true);
    setPwErr(null);
    try {
      const { session, lookupPath } = await commitLookupRequest(pwPrompt.sym, pwInput);
      ghSessionRef.current = session;
      const job = pwPrompt;
      setPwPrompt(null);
      setPwInput('');
      pollGitHubLookup(
        session,
        lookupPath,
        job.sym,
        job.tk,
        job.exch,
        job.myRun,
        job.prevGeneratedAt,
        job.interim
      );
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Failed to submit lookup request.');
    } finally {
      setPwBusy(false);
    }
  };

  const handlePasswordCancel = () => {
    if (!pwPrompt) return;
    const job = pwPrompt;
    setPwPrompt(null);
    setPwInput('');
    if (job.myRun !== runRef.current) return;
    if (job.interim) {
      setStatusMsg({
        text: "Showing Twelve Data: Yahoo Finance wasn't used (no site password given).",
        kind: 'warn',
      });
    } else if (!activeChart) {
      showTwelveData(job.tk, job.exch, job.myRun, 'no site password given');
    }
  };

  const quickExamples = useMemo(() => {
    const picks = allWatchlist.slice(0, 4).map((w) => w.ticker);
    if (!picks.includes('MSFT')) picks.push('MSFT');
    if (!picks.includes('AAOI')) picks.push('AAOI');
    return picks.slice(0, 6);
  }, [allWatchlist]);

  return (
    <div className="space-y-5">
      {/* Search Card */}
      <section className="b-card p-5 space-y-4">
        <div className="space-y-1">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: 'var(--b-accent)' }}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Any-Ticker Regression Channel
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Regression Channel Tool</h1>
          <p className="text-xs leading-relaxed max-w-3xl" style={{ color: 'var(--b-muted)' }}>
            Waterfall order: 1) Watchlist precomputed daily data → 2) Saved Yahoo Finance lookup (
            <code className="font-mono-num">data/lookup/</code>) → 3) Request Yahoo Lookup via
            GitHub (~1–2 min) or live Twelve Data fallback in your browser.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-wrap items-start gap-2.5" autoComplete="off">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--b-muted)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (!suggestOpen || !suggestions.length) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveIdx((i) => (i + 1) % suggestions.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                } else if (e.key === 'Enter' && activeIdx >= 0) {
                  e.preventDefault();
                  pickOption(suggestions[activeIdx]);
                } else if (e.key === 'Escape') {
                  setSuggestOpen(false);
                }
              }}
              placeholder="Ticker or company, e.g. KRKNF, AVGO, MSFT, AAOI…"
              aria-label="Ticker or company"
              spellCheck={false}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              style={{
                background: 'var(--b-surface-alt)',
                borderColor: 'var(--b-border)',
                color: 'var(--b-text)',
              }}
              required
            />

            {suggestOpen && suggestions.length > 0 && (
              <ul
                className="absolute z-30 left-0 right-0 mt-1 rounded-xl border shadow-xl max-h-72 overflow-y-auto p-1"
                style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
                role="listbox"
              >
                {suggestions.map((opt, idx) => (
                  <li
                    key={`${opt.symbol}-${opt.exchange || opt.tag || idx}`}
                    role="option"
                    aria-selected={idx === activeIdx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickOption(opt);
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer transition-colors"
                    style={{
                      background: idx === activeIdx ? 'var(--b-accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="min-w-0">
                      <span className="font-mono-num font-bold mr-2">{opt.symbol}</span>
                      <span className="truncate" style={{ color: 'var(--b-muted)' }}>
                        {opt.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px]">
                      {opt.local ? (
                        <span className="font-semibold" style={{ color: 'var(--b-accent)' }}>
                          {opt.tag || 'Watchlist'}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--b-muted)' }}>
                          {[opt.exchange, opt.us ? '' : opt.country].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ background: 'var(--b-accent)' }}
          >
            Show graph
          </button>
        </form>

        {/* Quick-pick examples */}
        {quickExamples.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span style={{ color: 'var(--b-muted)' }}>Quick try:</span>
            {quickExamples.map((tk) => (
              <button
                key={tk}
                type="button"
                onClick={() => {
                  initialLoadedRef.current = tk;
                  navigate(`/channel/${encodeURIComponent(tk)}`, { replace: true });
                  showTicker(tk, null);
                }}
                className="px-2.5 py-0.5 rounded-full border font-mono-num font-semibold transition-colors hover:opacity-80 cursor-pointer"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-text)',
                }}
              >
                {tk}
              </button>
            ))}
          </div>
        )}

        {/* Twelve Data API Key Collapsible Box */}
        <details
          open={keyBoxOpen}
          onToggle={(e) => setKeyBoxOpen((e.target as HTMLDetailsElement).open)}
          className="pt-2 border-t text-xs"
          style={{ borderTopColor: 'var(--b-border)' }}
        >
          <summary className="cursor-pointer select-none font-medium" style={{ color: 'var(--b-muted)' }}>
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              Twelve Data API key (used when Yahoo isn&apos;t available, or while Yahoo fetches)
              <span
                className="font-mono-num font-semibold"
                style={{ color: tdKeySaved ? 'var(--b-tier4-text)' : 'var(--b-muted)' }}
              >
                · {tdKeySaved ? 'saved in this browser' : 'not set'}
              </span>
            </span>
          </summary>

          <div className="mt-3 space-y-2 max-w-xl">
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={tdKeyInput}
                onChange={(e) => setTdKeyInput(e.target.value)}
                placeholder="Paste your Twelve Data API key"
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border text-xs font-mono-num"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-text)',
                }}
              />
              <button
                type="button"
                onClick={handleSaveTdKey}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ background: 'var(--b-accent)' }}
              >
                Save
              </button>
              {tdKeySaved && (
                <button
                  type="button"
                  onClick={handleClearTdKey}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
                >
                  Remove
                </button>
              )}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--b-muted)' }}>
              Free Basic plan (800 req/day) at{' '}
              <a
                href="https://twelvedata.com/pricing"
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
                style={{ color: 'var(--b-accent)' }}
              >
                twelvedata.com
              </a>
              . Stored only in this browser&apos;s <code>localStorage</code> and never sent to the
              repository.
            </p>
          </div>
        </details>
      </section>

      {/* Status Banner */}
      {statusMsg && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl text-xs font-medium"
          style={
            statusMsg.kind === 'warn'
              ? { background: 'var(--b-tier2-bg)', color: 'var(--b-tier2-text)' }
              : {
                  background: 'var(--b-accent-soft)',
                  color: 'var(--b-text)',
                }
          }
        >
          <span className="inline-flex items-center gap-2">
            {statusMsg.kind === 'warn' && <AlertCircle className="w-4 h-4 shrink-0" />}
            {statusMsg.text}
          </span>
          {statusMsg.actionsUrl && (
            <a
              href={statusMsg.actionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: 'var(--b-accent)' }}
            >
              Follow on GitHub Actions
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {/* Active Chart + Financials + About */}
      {activeChart && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 min-w-0">
              <RegressionChannelChart
                priceTrend={activeChart.priceTrend}
                ticker={activeChart.symbol}
                currency={activeChart.currency}
                exchange={activeChart.exchange}
                title={activeChart.title}
                onLoadDividends={activeChart.onLoadDividends}
                note={
                  activeChart.sourceKind === 'watchlist' ? (
                    <span>
                      Watchlist precomputed daily closes.{' '}
                      {activeChart.watchlistPid && (
                        <Link
                          to={`/stock/${encodeURIComponent(activeChart.watchlistPid)}/${encodeURIComponent(activeChart.symbol)}`}
                          className="font-semibold underline"
                          style={{ color: 'var(--b-accent)' }}
                        >
                          Open full stock page ({activeChart.watchlistPname}) →
                        </Link>
                      )}
                    </span>
                  ) : activeChart.sourceKind === 'yahoo' ? (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <span>
                        Yahoo Finance lookup, updated{' '}
                        <strong>
                          {activeChart.yahooGeneratedAt
                            ? formatDay(activeChart.yahooGeneratedAt)
                            : 'n/a'}
                        </strong>
                        {activeChart.yahooAgeDays != null && activeChart.yahooAgeDays > STALE_DAYS
                          ? ` (${activeChart.yahooAgeDays} days ago)`
                          : ''}
                        .
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const sym = activeChart.yahooSym || activeChart.symbol;
                          triggerYahooGitHubFetch(
                            sym,
                            activeChart.tdTicker || activeChart.symbol,
                            activeChart.tdExchange ?? null,
                            ++runRef.current,
                            activeChart.yahooGeneratedAt || null,
                            false
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer"
                        style={{
                          background: 'var(--b-surface-alt)',
                          borderColor: 'var(--b-border)',
                          color: 'var(--b-text)',
                        }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        Refresh from Yahoo
                      </button>
                    </span>
                  ) : (
                    <span>{activeChart.noteText}</span>
                  )
                }
              />
            </div>

            <div className="xl:col-span-5 min-w-0">
              <FundamentalsPanelView
                fundamentals={activeChart.fundamentals}
                priceTrend={activeChart.priceTrend}
                quoteCurrency={activeChart.currency}
              />
            </div>
          </div>

          <AboutCompanyCard
            business={activeChart.business}
            companyName={activeChart.companyName || activeChart.symbol}
          />
        </div>
      )}

      {/* Password Dialog for GitHub Yahoo Lookup Request */}
      {pwPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !pwBusy) handlePasswordCancel();
          }}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePasswordSubmit}
            className="w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4"
            style={{ background: 'var(--b-surface)', borderColor: 'var(--b-border)' }}
            autoComplete="off"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">
                  Get Yahoo Finance data for {pwPrompt.sym}
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--b-muted)' }}>
                  Commits a lookup request to GitHub (~1–2 min). Once fetched, it opens instantly on
                  every device.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePasswordCancel}
                disabled={pwBusy}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--b-muted)' }}
                aria-label="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" htmlFor="lookup-pw-input">
                Site password
              </label>
              <input
                id="lookup-pw-input"
                type="password"
                value={pwInput}
                onChange={(e) => {
                  setPwInput(e.target.value);
                  setPwErr(null);
                }}
                autoComplete="current-password"
                autoFocus
                className="w-full px-3 py-2 rounded-xl border text-sm"
                style={{
                  background: 'var(--b-surface-alt)',
                  borderColor: 'var(--b-border)',
                  color: 'var(--b-text)',
                }}
                required
              />
              {pwErr && (
                <p className="text-xs mt-1.5 font-medium" style={{ color: 'var(--b-tier1-text)' }}>
                  {pwErr}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePasswordCancel}
                disabled={pwBusy}
                className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--b-border)', color: 'var(--b-muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pwBusy}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                style={{ background: 'var(--b-accent)' }}
              >
                {pwBusy ? 'Requesting…' : 'Get Yahoo data'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default ChannelToolPage;
