export type ColorMode = 'light' | 'dark';

export interface GarpPassConfig {
  salt: string;
  iterations: number;
  hash: string;
}

export interface GarpGhConfig {
  v: number;
  owner: string;
  repo: string;
  branch: string;
  kdf: string;
  iterations: number;
  salt: string;
  iv: string;
  ct: string;
  at: number;
}

export interface UnlockedGhSession {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export interface PortfolioConfigTicker {
  ticker: string;
  status: string;
  notes?: string;
  growth_override?: number | null;
  removed_reason?: string;
  [key: string]: unknown;
}

export interface PortfolioConfigFile {
  id?: string;
  name?: string;
  tickers: PortfolioConfigTicker[];
  [key: string]: unknown;
}

export interface SymbolSearchItem {
  symbol: string;
  name: string;
  exchange?: string;
  mic?: string;
  country?: string;
  us: boolean;
  yahoo: string | null;
}

// ---------- Portfolios & Stocks ----------

export interface PortfolioSummary {
  id: string;
  name: string;
  count: number;
  tiers: Record<string, number>;
  not_scorable: number;
  top: string[];
}

export interface PortfoliosManifest {
  generated_at: string;
  portfolios: PortfolioSummary[];
}

export interface RegressionFit {
  start: string;
  end: string;
  years: number;
  n?: number;
  n_days?: number;
  a: number;
  b: number;
  sigma: number;
  trend_cagr: number;
  sigma_pct: number;
  z: number | null;
  zone: string | null;
  levels: Record<string, number>;
  last_close: number;
}

export type FitWindowKey = 'max' | '10y' | '5y' | '3y';

export interface PriceTrendSeries {
  weekly: [string, number][];
  ma200: [string, number][];
  ma_label?: string;
  fits: Partial<Record<FitWindowKey, RegressionFit>> & Record<string, RegressionFit | undefined>;
}

export interface StockExchange {
  code?: string;
  name?: string;
}

export interface PriceTrend extends PriceTrendSeries {
  history_years: number;
  symbol?: string;
  currency?: string;
  exchange?: StockExchange | string | null;
  with_dividends?: PriceTrendSeries | null;
}

export interface FinancialsRow {
  end: string;
  fy?: string;
  eps?: number | null;
  ocf?: number | null;
  fcf?: number | null;
  fcf_ps?: number | null;
  bvps?: number | null;
  roe?: number | null;
  dps?: number | null;
}

export interface FinancialsTtm {
  eps?: number | null;
  ocf?: number | null;
  fcf?: number | null;
  dps?: number | null;
  end?: string | null;
  fcf_ps?: number | null;
  bvps?: number | null;
  roe?: number | null;
  bvps_end?: string | null;
}

export interface FinancialsPanel {
  currency?: string;
  div_currency?: string;
  source?: string;
  pays_dividends?: boolean;
  share_note?: string | null;
  rows: FinancialsRow[];
  ttm?: FinancialsTtm | null;
  errors?: Record<string, string>;
  message?: string;
}

export interface StockBusiness {
  summary?: string | null;
  website?: string | null;
  employees?: number | null;
  city?: string | null;
  country?: string | null;
  source?: string | null;
  name?: string | null;
  message?: string | null;
}

export interface AnnualRevenueRow {
  end: string;
  fy?: string;
  revenue: number;
  yoy?: number | null;
}

export interface QuarterlyRevenueRow {
  end: string;
  revenue: number;
  yoy?: number | null;
}

export interface YoyEntry {
  fy: string;
  end: string;
  yoy: number;
}

export interface MonthlyRevenueRow {
  month: string;
  revenue: number;
}

export interface StockFlag {
  level: string;
  text: string;
}

export interface SensitivityThresholds {
  tier1_below?: number | null;
  tier2_below?: number | null;
  tier3_below?: number | null;
}

export interface StockEntry {
  ticker: string;
  company: string;
  sector?: string | null;
  industry?: string | null;
  status: string;
  removed_reason?: string | null;
  notes?: string | null;
  currency?: string | null;
  financial_currency?: string | null;
  price?: number | null;
  price_date?: string | null;
  market_cap?: number | null;
  ttm_revenue?: number | null;
  ttm_revenue_prior?: number | null;
  ttm_end?: string | null;
  ttm_revenue_yahoo?: number | null;
  revenue_source?: string | null;
  revenue_concept?: string | null;
  ps?: number | null;
  ps_yahoo?: number | null;
  ps_forward?: number | null;
  pe_trailing?: number | null;
  pe_forward?: number | null;
  pe_note?: string | null;
  net_income_ttm?: number | null;
  operating_income_ttm?: number | null;
  ttm_growth?: number | null;
  growth_label?: string | null;
  growth_source?: string | null;
  est_growth_cy?: number | null;
  est_growth_ny?: number | null;
  cagr3?: number | null;
  cagr5?: number | null;
  garp_q?: number | null;
  tier?: 1 | 2 | 3 | 4 | null;
  tier_name?: string | null;
  tier_verdict?: string | null;
  scorable?: boolean;
  unscorable_reason?: string | null;
  sensitivity?: SensitivityThresholds | null;
  latest_q_yoy?: number | null;
  fx_rate?: number | null;
  price_trend?: PriceTrend | null;
  business?: StockBusiness | null;
  exchange?: StockExchange | string | null;
  fundamentals?: FinancialsPanel | null;
  annual_source?: string | null;
  esef?: unknown;
  monthly_revenue?: MonthlyRevenueRow[] | null;
  yoy_5y?: YoyEntry[] | null;
  annual?: AnnualRevenueRow[] | null;
  quarterly?: QuarterlyRevenueRow[] | null;
  flags?: StockFlag[] | null;
  as_of?: string | null;
  stale?: boolean;
  kind?: string | null;
}

export interface PortfolioData {
  id: string;
  name: string;
  generated_at: string;
  sec_used?: boolean;
  tickers: StockEntry[];
}

export interface LookupData {
  symbol: string;
  company?: string;
  currency?: string;
  exchange?: StockExchange | string | null;
  price_trend?: PriceTrend | null;
  fundamentals?: FinancialsPanel | null;
  business?: StockBusiness | null;
  source?: string;
  generated_at: string;
  error?: string | null;
}

// ---------- Régime Gave (window.GAVE_REGIME) ----------

export interface GaveRegimeSignalReading {
  v: number | null;
  d: number | null;
  avg: number | null;
  trend: string | null;
  lect: string | null;
  ma7?: number | null;
}

export interface GaveRegimeMonth {
  m: string;
  releve?: string | null;
  t2?: number | null;
  t10?: number | null;
  ism?: number | null;
  ez?: number | null;
  cn?: number | null;
  gold?: number | null;
  tlt?: number | null;
  note?: string | null;
  s1?: GaveRegimeSignalReading;
  s2?: GaveRegimeSignalReading;
  s3?: GaveRegimeSignalReading;
  s4?: GaveRegimeSignalReading;
  dispo?: number | null;
  up?: number | null;
  down?: number | null;
  orient?: string | null;
  consec?: number | null;
  verdict?: string | null;
}

export interface GaveRegimeSummarySignal {
  trend: string | null;
  lect: string | null;
}

export interface GaveRegimeGuideSection {
  title: string;
  rows: string[][];
}

export interface GaveRegimeData {
  source?: string;
  generated_at?: string;
  params: {
    pmi: number;
    infl_hi: number;
    infl_lo: number;
    need: number;
    min_avg: number;
    confirm: number;
    [key: string]: number;
  };
  params_table: [string, number | string, string][];
  summary: {
    m: string;
    orient: string;
    consec: number;
    verdict: string;
    signals: GaveRegimeSummarySignal[];
    [key: string]: unknown;
  } | null;
  last: number | null;
  months: GaveRegimeMonth[];
  ratio_hist: { m: string; ratio: number | null; ma7: number | null }[];
  guide?: {
    title?: string;
    subtitle?: string;
    sections?: GaveRegimeGuideSection[];
    [key: string]: unknown;
  };
  stale?: string[];
}

// ---------- MTT Metrics (window.MTT) ----------

export interface MttSeasonalityIndex {
  first_year: number;
  x: number[];
  paths: (number[] | null)[];
  current?: { year: number; path: number[] } | null;
  label: string;
}

export interface MttData {
  asof: string;
  sp500: number;
  generated_at?: string;
  stale?: string[];
  t200: {
    rows: (string | number | null)[][];
    signal: (string | number | null)[][];
    baseline: (string | number | null)[][];
    n: number;
    n12: number;
    days_above_now: number;
    above_now: boolean;
  };
  dec: {
    rows: (number | null)[][];
    stats: (string | number | null)[][];
    all: (string | number | null)[][];
  };
  spx: {
    d0: number;
    dd: number[];
    c: number[];
  };
  monthly: {
    y0: number;
    m0: number;
    ret: number[];
  };
  midterm: {
    before: number;
    after: number;
    years: number[];
    median: number[];
    average: number[];
    upper: number[];
    lower: number[];
    current?: { year: number; path: number[] } | null;
  };
  seasonality: Record<string, MttSeasonalityIndex>;
  breadth: [number, number][];
  fms: {
    start: [number, number];
    months: string[];
    values: (number | null)[];
  };
}

declare global {
  interface Window {
    GARP_PASS?: GarpPassConfig;
    GARP_GH?: GarpGhConfig;
    GAVE_REGIME?: GaveRegimeData;
    MTT?: MttData;
  }
}
