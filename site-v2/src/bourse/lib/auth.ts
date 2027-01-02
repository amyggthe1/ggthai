import type { GarpPassConfig } from './types';

const UNLOCK_KEY = 'garp-unlock';
const PASSWORD_SCRIPT_URL = './bourse-data/password.js';

let passLoadPromise: Promise<GarpPassConfig | null> | null = null;

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function unhex(s: string): Uint8Array<ArrayBuffer> {
  const pairs = s.match(/../g);
  const buf = new ArrayBuffer(pairs ? pairs.length : 0);
  const out = new Uint8Array(buf);
  if (pairs) {
    for (let i = 0; i < pairs.length; i++) {
      out[i] = parseInt(pairs[i], 16);
    }
  }
  return out;
}

function readStoredHash(): string | null {
  try {
    const ls = localStorage.getItem(UNLOCK_KEY);
    if (ls) return ls;
  } catch {
    // ignore storage errors
  }
  try {
    return sessionStorage.getItem(UNLOCK_KEY);
  } catch {
    return null;
  }
}

function writeStoredHash(hash: string): void {
  try {
    localStorage.setItem(UNLOCK_KEY, hash);
  } catch {
    // ignore
  }
  try {
    sessionStorage.setItem(UNLOCK_KEY, hash);
  } catch {
    // ignore
  }
}

function clearStoredHash(): void {
  try {
    localStorage.removeItem(UNLOCK_KEY);
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(UNLOCK_KEY);
  } catch {
    // ignore
  }
}

/**
 * Dynamically injects `./bourse-data/password.js` (which sets `window.GARP_PASS`).
 * Safe to call repeatedly; caches the inflight promise.
 */
export function loadPasswordConfig(): Promise<GarpPassConfig | null> {
  if (window.GARP_PASS) {
    return Promise.resolve(window.GARP_PASS);
  }
  if (!passLoadPromise) {
    passLoadPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = PASSWORD_SCRIPT_URL;
      s.async = true;
      s.onload = () => resolve(window.GARP_PASS ?? null);
      s.onerror = () => {
        passLoadPromise = null;
        resolve(null);
      };
      document.head.appendChild(s);
    });
  }
  return passLoadPromise;
}

/**
 * Exact Web Crypto PBKDF2-SHA256 derivation matching Bourse/assets/gate.js.
 */
export async function derivePasswordHash(pw: string, cfg?: GarpPassConfig): Promise<string> {
  const activeCfg = cfg ?? (await loadPasswordConfig());
  if (!activeCfg) {
    throw new Error('No site password is set (password.js).');
  }
  if (!(window.crypto && crypto.subtle)) {
    throw new Error('Web Crypto API is unavailable in this browser.');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pw),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: unhex(activeCfg.salt),
      iterations: activeCfg.iterations,
    },
    key,
    256
  );
  return hex(bits);
}

/**
 * Verifies a plaintext password against `window.GARP_PASS` and persists the derived hash on match.
 */
export async function verifyPassword(pw: string): Promise<boolean> {
  const cfg = await loadPasswordConfig();
  if (!cfg) {
    throw new Error('No password set.');
  }
  const h = await derivePasswordHash(pw, cfg);
  if (h === cfg.hash) {
    writeStoredHash(h);
    return true;
  }
  return false;
}

/**
 * Synchronous check: returns true only when `window.GARP_PASS` is loaded and the stored hash matches.
 */
export function isUnlocked(): boolean {
  const cfg = window.GARP_PASS;
  if (!cfg) return false;
  const stored = readStoredHash();
  return !!stored && stored === cfg.hash;
}

/**
 * Async session check on app mount: loads `password.js` and verifies any persisted session hash.
 */
export async function unlockWithSession(): Promise<boolean> {
  const cfg = await loadPasswordConfig();
  if (!cfg) return false;
  const stored = readStoredHash();
  return !!stored && stored === cfg.hash;
}

/**
 * Locks the dashboard and forgets the remembered unlock hash on this device.
 */
export function lock(): void {
  clearStoredHash();
}
