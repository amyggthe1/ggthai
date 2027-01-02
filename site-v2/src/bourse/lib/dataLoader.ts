import type {
  GaveRegimeData,
  LookupData,
  MttData,
  PortfolioData,
  PortfoliosManifest,
} from './types';

const BASE_DATA_URL = './bourse-data/data';

let manifestCache: PortfoliosManifest | null = null;
let manifestPromise: Promise<PortfoliosManifest> | null = null;

const portfolioCache = new Map<string, PortfolioData>();
const portfolioPromises = new Map<string, Promise<PortfolioData>>();

const lookupCache = new Map<string, LookupData>();

let gaveRegimePromise: Promise<GaveRegimeData> | null = null;
let mttPromise: Promise<MttData> | null = null;

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

/**
 * Loads `./bourse-data/data/portfolios.json`. Must only be invoked post-unlock.
 */
export async function loadPortfoliosManifest(force = false): Promise<PortfoliosManifest> {
  if (!force && manifestCache) return manifestCache;
  if (!force && manifestPromise) return manifestPromise;

  const p = fetch(`${BASE_DATA_URL}/portfolios.json`, { cache: force ? 'no-store' : 'default' })
    .then(async (r) => {
      if (!r.ok) throw new Error(`Failed to load portfolios manifest (${r.status})`);
      const data = (await r.json()) as PortfoliosManifest;
      manifestCache = data;
      return data;
    })
    .finally(() => {
      manifestPromise = null;
    });

  manifestPromise = p;
  return p;
}

/**
 * Loads `./bourse-data/data/<id>.json` with in-memory caching. Must only be invoked post-unlock.
 */
export async function loadPortfolio(id: string, force = false): Promise<PortfolioData> {
  const key = id.toLowerCase();
  if (!force && portfolioCache.has(key)) {
    return portfolioCache.get(key)!;
  }
  if (!force && portfolioPromises.has(key)) {
    return portfolioPromises.get(key)!;
  }

  const p = fetch(`${BASE_DATA_URL}/${encodeURIComponent(key)}.json`, {
    cache: force ? 'no-store' : 'default',
  })
    .then(async (r) => {
      if (!r.ok) throw new Error(`Failed to load portfolio "${key}" (${r.status})`);
      const data = (await r.json()) as PortfolioData;
      portfolioCache.set(key, data);
      return data;
    })
    .finally(() => {
      portfolioPromises.delete(key);
    });

  portfolioPromises.set(key, p);
  return p;
}

/**
 * Loads a pre-fetched Yahoo lookup from `./bourse-data/data/lookup/<SYMBOL>.json`, or `null` on 404.
 */
export async function loadLookup(symbol: string, force = false): Promise<LookupData | null> {
  const sym = symbol.trim().toUpperCase();
  if (!sym) return null;
  if (!force && lookupCache.has(sym)) {
    return lookupCache.get(sym)!;
  }
  const fileName = sym.replace(/[^A-Z0-9.\-]/g, '_') + '.json';
  const r = await fetch(`${BASE_DATA_URL}/lookup/${encodeURIComponent(fileName)}`, {
    cache: force ? 'no-store' : 'no-cache',
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Failed to load lookup for ${sym} (${r.status})`);
  const data = (await r.json()) as LookupData;
  lookupCache.set(sym, data);
  return data;
}

/**
 * Loads `./bourse-data/data/gave-regime.js` via script injection and returns `window.GAVE_REGIME`.
 */
export async function loadGaveRegime(): Promise<GaveRegimeData> {
  if (window.GAVE_REGIME) return window.GAVE_REGIME;
  if (!gaveRegimePromise) {
    gaveRegimePromise = injectScript(`${BASE_DATA_URL}/gave-regime.js`)
      .then(() => {
        if (!window.GAVE_REGIME) {
          throw new Error('gave-regime.js loaded but window.GAVE_REGIME is missing.');
        }
        return window.GAVE_REGIME;
      })
      .catch((err) => {
        gaveRegimePromise = null;
        throw err;
      });
  }
  return gaveRegimePromise;
}

/**
 * Loads `./bourse-data/data/mtt.js` via script injection and returns `window.MTT`.
 */
export async function loadMtt(): Promise<MttData> {
  if (window.MTT) return window.MTT;
  if (!mttPromise) {
    mttPromise = injectScript(`${BASE_DATA_URL}/mtt.js`)
      .then(() => {
        if (!window.MTT) {
          throw new Error('mtt.js loaded but window.MTT is missing.');
        }
        return window.MTT;
      })
      .catch((err) => {
        mttPromise = null;
        throw err;
      });
  }
  return mttPromise;
}

export function clearDataCache(): void {
  manifestCache = null;
  manifestPromise = null;
  portfolioCache.clear();
  portfolioPromises.clear();
  lookupCache.clear();
}
