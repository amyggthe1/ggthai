import { derivePasswordHash, loadPasswordConfig } from './auth';
import type {
  GarpGhConfig,
  PortfolioConfigFile,
  SymbolSearchItem,
  UnlockedGhSession,
} from './types';

const LOCAL_ENC = 'garp-gh-encrypted';
const REPO_DIR = 'Bourse/';
const TOKEN_FILE = REPO_DIR + 'assets/github-token.js';
const GH_TOKEN_SCRIPT_URL = './bourse-data/github-token.js';
const KDF_ROUNDS = 600000;

const enc = new TextEncoder();
const dec = new TextDecoder();

let ghLoadPromise: Promise<GarpGhConfig | null> | null = null;

function toB64(u8: Uint8Array): string {
  let s = '';
  u8.forEach((x) => {
    s += String.fromCharCode(x);
  });
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.replace(/\s/g, ''));
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

const b64encode = (str: string) => toB64(enc.encode(str));
const b64decode = (b64: string) => dec.decode(fromB64(b64));

// Remove legacy plaintext token if it ever existed in this browser
try {
  localStorage.removeItem('garp-github');
} catch {
  // ignore
}

async function pbkdf2Bits(
  pw: string,
  salt: Uint8Array<ArrayBuffer>,
  rounds: number
): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
    key,
    256
  );
}

async function deriveAesKey(
  pw: string,
  salt: Uint8Array<ArrayBuffer>,
  rounds: number
): Promise<CryptoKey> {
  const bits = await pbkdf2Bits(pw, salt, rounds);
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function checkSitePassword(pw: string): Promise<boolean> {
  const p = await loadPasswordConfig();
  if (!p) throw new Error('No site password is set (password.js).');
  const h = await derivePasswordHash(pw, p);
  return h === p.hash;
}

/**
 * Picks whichever encrypted token config is newer between `window.GARP_GH` and `localStorage['garp-gh-encrypted']`.
 */
export function getCachedGhConfig(): GarpGhConfig | null {
  let local: GarpGhConfig | null = null;
  try {
    local = JSON.parse(localStorage.getItem(LOCAL_ENC) || 'null');
  } catch {
    local = null;
  }
  const pub = window.GARP_GH || null;
  if (pub && local) return (local.at || 0) > (pub.at || 0) ? local : pub;
  return pub || local;
}

/**
 * Dynamically loads `./bourse-data/github-token.js` once if not loaded, then returns the newest encrypted GitHub config.
 */
export async function loadGhConfig(): Promise<GarpGhConfig | null> {
  if (!window.GARP_GH) {
    if (!ghLoadPromise) {
      ghLoadPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = GH_TOKEN_SCRIPT_URL;
        s.async = true;
        s.onload = () => resolve(getCachedGhConfig());
        s.onerror = () => {
          ghLoadPromise = null;
          resolve(getCachedGhConfig());
        };
        document.head.appendChild(s);
      });
    }
    return ghLoadPromise;
  }
  return getCachedGhConfig();
}

/**
 * Decrypts the saved GitHub PAT in memory using the site password (AES-256-GCM + PBKDF2-SHA256).
 */
export async function decryptToken(password: string): Promise<UnlockedGhSession> {
  const e = await loadGhConfig();
  if (!e) {
    throw new Error(
      "Saving to GitHub isn't set up yet (open Add stock → Set up saving on a portfolio page)."
    );
  }
  if (!(await checkSitePassword(password))) {
    throw new Error('Wrong password.');
  }
  try {
    const key = await deriveAesKey(password, fromB64(e.salt), e.iterations);
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(e.iv) },
      key,
      fromB64(e.ct)
    );
    return {
      owner: e.owner,
      repo: e.repo,
      branch: e.branch || 'main',
      token: dec.decode(pt),
    };
  } catch {
    throw new Error(
      'The saved GitHub token was locked with an older password. Set up saving again with the current password.'
    );
  }
}

export interface GhError extends Error {
  status?: number;
}

export async function ghRequest(
  s: UnlockedGhSession,
  path: string,
  init?: RequestInit
): Promise<unknown> {
  const url =
    'https://api.github.com/repos/' +
    encodeURIComponent(s.owner) +
    '/' +
    encodeURIComponent(s.repo) +
    path;
  const r = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + s.token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.headers || {}),
    },
  });
  let body: { message?: string } | null = null;
  try {
    body = (await r.json()) as { message?: string };
  } catch {
    body = null;
  }
  if (!r.ok) {
    const msg = (body && body.message) || r.statusText;
    const hint =
      r.status === 401
        ? ' The GitHub token is invalid or expired: set up saving again with a new token.'
        : r.status === 403
          ? ' The token lacks write access (Contents: Read and write) to this repository.'
          : r.status === 404
            ? ' Repository or file not found: check owner, repository and branch, and that the token covers this repository.'
            : r.status === 409
              ? ' Someone else changed the file at the same moment: try again.'
              : '';
    const err: GhError = new Error(`GitHub ${r.status}: ${msg}.${hint}`);
    err.status = r.status;
    throw err;
  }
  return body;
}

export async function ghReadFile(
  s: UnlockedGhSession,
  path: string
): Promise<{ sha: string; text: string }> {
  const f = (await ghRequest(
    s,
    '/contents/' + path + '?ref=' + encodeURIComponent(s.branch)
  )) as { sha: string; content: string };
  return { sha: f.sha, text: b64decode(f.content) };
}

/**
 * Files over 1 MB come back without content from /contents: read them as a git blob.
 */
export async function ghReadLarge(s: UnlockedGhSession, path: string): Promise<string> {
  const f = (await ghRequest(
    s,
    '/contents/' + path + '?ref=' + encodeURIComponent(s.branch)
  )) as { sha: string; content?: string };
  if (f.content) return b64decode(f.content);
  const b = (await ghRequest(s, '/git/blobs/' + f.sha)) as { content: string };
  return b64decode(b.content);
}

export async function ghWriteFile(
  s: UnlockedGhSession,
  path: string,
  text: string,
  message: string,
  sha?: string | null
): Promise<unknown> {
  const body: { message: string; content: string; branch: string; sha?: string } = {
    message,
    content: b64encode(text),
    branch: s.branch,
  };
  if (sha) body.sha = sha;
  return ghRequest(s, '/contents/' + path, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function ghActionsUrl(s: Pick<UnlockedGhSession, 'owner' | 'repo'>): string {
  return `https://github.com/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}/actions`;
}

/**
 * Encrypts a GitHub PAT with the site password (AES-256-GCM, 600,000 PBKDF2-SHA256 rounds)
 * and commits it to `Bourse/assets/github-token.js` on GitHub.
 */
export async function encryptAndSaveToken(
  owner: string,
  repo: string,
  branch: string,
  pat: string,
  password: string
): Promise<{ locked: GarpGhConfig; owner: string; repo: string; branch: string }> {
  const cleanOwner = owner.trim();
  const cleanRepo = repo.trim();
  const cleanBranch = branch.trim() || 'main';
  const cleanPat = pat.trim();
  if (!cleanOwner || !cleanRepo || !cleanPat || !password) {
    throw new Error('Fill in owner, repository, token and password.');
  }
  if (!(await checkSitePassword(password))) {
    throw new Error('Wrong site password.');
  }

  const session: UnlockedGhSession = {
    owner: cleanOwner,
    repo: cleanRepo,
    branch: cleanBranch,
    token: cleanPat,
  };

  // Validate token access before encrypting and committing
  let sha: string | null = null;
  try {
    sha = (await ghReadFile(session, TOKEN_FILE)).sha;
  } catch (e) {
    const err = e as GhError;
    if (err.status !== 404) throw e;
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, KDF_ROUNDS);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(cleanPat));
  const locked: GarpGhConfig = {
    v: 1,
    owner: cleanOwner,
    repo: cleanRepo,
    branch: cleanBranch,
    kdf: 'PBKDF2-SHA256',
    iterations: KDF_ROUNDS,
    salt: toB64(salt),
    iv: toB64(iv),
    ct: toB64(new Uint8Array(ct)),
    at: Date.now(),
  };

  const js =
    '/* Encrypted GitHub token for saving watchlist changes from the dashboard (assets/manage.js).\n' +
    '   Locked with the site password: AES-256-GCM, key from PBKDF2-SHA256, ' +
    KDF_ROUNDS +
    ' rounds. */\n' +
    'window.GARP_GH = ' +
    JSON.stringify(locked) +
    ';\n';

  await ghWriteFile(
    session,
    TOKEN_FILE,
    js,
    'Set up saving from the dashboard (encrypted token)',
    sha
  );

  window.GARP_GH = locked;
  try {
    localStorage.setItem(LOCAL_ENC, JSON.stringify(locked));
  } catch {
    // ignore
  }
  return { locked, owner: cleanOwner, repo: cleanRepo, branch: cleanBranch };
}

/**
 * Keeps the legacy portfolio JSON layout: top-level keys on their own lines, one stock per line.
 */
export function formatPortfolioConfig(cfg: PortfolioConfigFile): string {
  const line = (o: Record<string, unknown>) =>
    '{ ' +
    Object.entries(o)
      .map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v))
      .join(', ') +
    ' }';
  const top = Object.entries(cfg)
    .filter(([k]) => k !== 'tickers')
    .map(([k, v]) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v));
  const tickersBlock =
    '  "tickers": [\n' +
    cfg.tickers.map((t) => '    ' + line(t)).join(',\n') +
    '\n  ]';
  return '{\n' + top.concat([tickersBlock]).join(',\n') + '\n}\n';
}

/**
 * Decrypts the token, reads `Bourse/config/portfolios/<portfolioId>.json`, applies `mutator(cfg)`,
 * and commits the updated file to GitHub.
 */
export async function commitPortfolioChange<T = unknown>(
  portfolioId: string,
  mutator: (cfg: PortfolioConfigFile) => T,
  password: string,
  message: string
): Promise<{ result: T; session: UnlockedGhSession }> {
  const session = await decryptToken(password);
  const path = `${REPO_DIR}config/portfolios/${portfolioId}.json`;
  const { sha, text } = await ghReadFile(session, path);
  const cfg = JSON.parse(text) as PortfolioConfigFile;
  const result = mutator(cfg);
  await ghWriteFile(session, path, formatPortfolioConfig(cfg), message, sha);
  return { result, session };
}

/**
 * Adds `symbol` to `Bourse/config/lookups.json` on GitHub to trigger the Yahoo Lookup workflow.
 */
export async function commitLookupRequest(
  symbol: string,
  password: string
): Promise<{ session: UnlockedGhSession; lookupPath: string }> {
  const sym = symbol.trim().toUpperCase();
  const session = await decryptToken(password);
  const path = REPO_DIR + 'config/lookups.json';

  for (let attempt = 0; attempt < 3; attempt++) {
    let cfg: { requests?: Record<string, string> } = { requests: {} };
    let sha: string | null = null;
    try {
      const f = await ghReadFile(session, path);
      sha = f.sha;
      cfg = JSON.parse(f.text) as { requests?: Record<string, string> };
    } catch (e) {
      const err = e as GhError;
      if (err.status !== 404) throw e;
    }
    const requests = cfg.requests || {};
    requests[sym] = new Date().toISOString().slice(0, 19) + 'Z';
    const text =
      '{\n  "requests": {\n' +
      Object.keys(requests)
        .sort()
        .map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(requests[k]))
        .join(',\n') +
      '\n  }\n}\n';
    try {
      await ghWriteFile(
        session,
        path,
        text,
        `Look up ${sym} on Yahoo Finance (from the regression channel page)`,
        sha
      );
      const fileName = sym.replace(/[^A-Z0-9.\-]/g, '_') + '.json';
      return { session, lookupPath: `${REPO_DIR}data/lookup/${fileName}` };
    } catch (e) {
      const err = e as GhError;
      if (err.status !== 409 || attempt === 2) throw e;
    }
  }
  throw new Error('Could not save lookup request after retries.');
}

// ---------- Symbol search (exact parity with Bourse/assets/search.js) ----------

export const YAHOO_SUFFIX: Record<string, string> = {
  XNGS: '',
  XNAS: '',
  XNYS: '',
  XASE: '',
  ARCX: '',
  BATS: '',
  PINX: '',
  OTCB: '',
  OTCQ: '',
  EXPM: '',
  XTSE: '.TO',
  XTSX: '.V',
  NEOE: '.NE',
  XCNQ: '.CN',
  XPAR: '.PA',
  XAMS: '.AS',
  XBRU: '.BR',
  XLIS: '.LS',
  XMIL: '.MI',
  XMAD: '.MC',
  XDUB: '.IR',
  XLON: '.L',
  XETR: '.DE',
  XFRA: '.F',
  XSTU: '.SG',
  XMUN: '.MU',
  XSWX: '.SW',
  XWBO: '.VI',
  XSTO: '.ST',
  XHEL: '.HE',
  XCSE: '.CO',
  XOSL: '.OL',
  XTAE: '.TA',
  XTKS: '.T',
  XHKG: '.HK',
  XASX: '.AX',
  XKRX: '.KS',
  XKOS: '.KQ',
  XSHG: '.SS',
  XSHE: '.SZ',
  XBOM: '.BO',
  XNSE: '.NS',
  XSES: '.SI',
  XTAI: '.TW',
  XBKK: '.BK',
  XNZE: '.NZ',
  BVMF: '.SA',
  XMEX: '.MX',
};

const HOME_MICS = [
  'XPAR',
  'XAMS',
  'XBRU',
  'XLIS',
  'XMAD',
  'XLON',
  'XETR',
  'XSWX',
  'XTSE',
  'XTSX',
  'XTAE',
  'XTKS',
  'XHKG',
  'XASX',
  'XSTO',
  'XHEL',
  'XCSE',
  'XOSL',
  'XMIL',
  'XKRX',
  'XSHG',
  'XSHE',
  'XNSE',
  'XSES',
  'XTAI',
];

const US_MICS = /^(XNGS|XNAS|XNYS|XASE|ARCX|BATS|PINX|OTCB|OTCQ|EXPM|IEXG)$/;
const KNOWN_SUFFIXES = new Set(Object.values(YAHOO_SUFFIX).filter(Boolean));

export function guessYahooSymbol(ticker: string): string {
  const tk = ticker.trim().toUpperCase();
  const m = tk.match(/(\.[A-Z]{1,2})$/);
  return m && KNOWN_SUFFIXES.has(m[1]) ? tk : tk.replace(/\./g, '-');
}

interface TwelveDataSearchRow {
  symbol: string;
  instrument_name: string;
  exchange: string;
  mic_code: string;
  country: string;
  instrument_type?: string;
}

function rankSearchRow(d: TwelveDataSearchRow): number {
  const mic = d.mic_code;
  if (['XNGS', 'XNAS', 'XNYS', 'XASE', 'ARCX'].includes(mic)) return 0;
  if (/Depositary/i.test(d.instrument_type || '')) {
    return ['PINX', 'OTCB', 'OTCQ', 'EXPM'].includes(mic) ? 2 : 3;
  }
  if (/^\d/.test(d.symbol) && ['XLON', 'XMIL', 'XETR', 'XFRA', 'XSTU', 'XMUN'].includes(mic)) {
    return 3;
  }
  const h = HOME_MICS.indexOf(mic);
  if (h >= 0) return 1 + h / 100;
  return ['PINX', 'OTCB', 'OTCQ', 'EXPM'].includes(mic) ? 2 : 3;
}

/**
 * Searches symbols via Twelve Data's free symbol_search endpoint (no API key required)
 * and maps exchanges to Yahoo Finance ticker suffixes.
 */
export async function searchYahooSymbols(query: string): Promise<SymbolSearchItem[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(
    'https://api.twelvedata.com/symbol_search?symbol=' + encodeURIComponent(q) + '&outputsize=30'
  );
  const j = (await res.json()) as { data?: TwelveDataSearchRow[] };
  const seen = new Set<string>();
  const out: SymbolSearchItem[] = [];

  (j.data || [])
    .filter(
      (d) =>
        /Common Stock|Depositary Receipt/i.test(d.instrument_type || '') && d.mic_code !== 'IEXG'
    )
    .sort((a, b) => rankSearchRow(a) - rankSearchRow(b))
    .forEach((d) => {
      const key = d.symbol + '|' + d.mic_code;
      if (seen.has(key)) return;
      seen.add(key);
      const suf = YAHOO_SUFFIX[d.mic_code];
      out.push({
        symbol: d.symbol,
        name: d.instrument_name,
        exchange: d.exchange,
        mic: d.mic_code,
        country: d.country,
        us: US_MICS.test(d.mic_code || '') || d.country === 'United States',
        yahoo: suf === undefined ? null : d.symbol + suf,
      });
    });

  return out;
}
