import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  lock as authLock,
  unlockWithSession,
  verifyPassword,
} from '../lib/auth';
import {
  clearDataCache,
  loadPortfolio,
  loadPortfoliosManifest,
} from '../lib/dataLoader';
import type { ColorMode, PortfolioData, PortfoliosManifest } from '../lib/types';

const THEME_STORAGE_KEY = 'garp-theme';

function readInitialColorMode(): ColorMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export interface BourseContextValue {
  unlocked: boolean;
  checkingSession: boolean;
  unlock: (password: string) => Promise<boolean>;
  lock: () => void;
  colorMode: ColorMode;
  toggleColorMode: () => void;
  manifest: PortfoliosManifest | null;
  manifestLoading: boolean;
  manifestError: string | null;
  portfoliosCache: Record<string, PortfolioData>;
  getPortfolio: (id: string, force?: boolean) => Promise<PortfolioData>;
  reloadManifest: () => Promise<PortfoliosManifest | null>;
  setPageTitle: (title: string) => void;
}

const BourseContext = createContext<BourseContextValue | null>(null);

export function BourseProvider({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [colorMode, setColorMode] = useState<ColorMode>(readInitialColorMode);
  const [manifest, setManifest] = useState<PortfoliosManifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [portfoliosCache, setPortfoliosCache] = useState<Record<string, PortfolioData>>({});
  const [pageTitle, setPageTitleState] = useState('Portfolios');

  // Apply light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (colorMode === 'dark') {
      root.classList.add('dark');
      root.dataset.theme = 'dark';
    } else {
      root.classList.remove('dark');
      root.dataset.theme = 'light';
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, colorMode);
    } catch {
      // ignore
    }
  }, [colorMode]);

  // Strict privacy title: always "Password" while locked
  useEffect(() => {
    document.title = unlocked ? pageTitle || 'Portfolios' : 'Password';
  }, [unlocked, pageTitle]);

  // Check remembered session hash on mount (loads ONLY password.js, zero portfolio data)
  useEffect(() => {
    let active = true;
    unlockWithSession()
      .then((ok) => {
        if (active) {
          setUnlocked(ok);
          setCheckingSession(false);
        }
      })
      .catch(() => {
        if (active) {
          setUnlocked(false);
          setCheckingSession(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const reloadManifest = useCallback(async (): Promise<PortfoliosManifest | null> => {
    setManifestLoading(true);
    setManifestError(null);
    try {
      const m = await loadPortfoliosManifest(true);
      setManifest(m);
      return m;
    } catch (e) {
      setManifestError(e instanceof Error ? e.message : 'Failed to load portfolios.');
      return null;
    } finally {
      setManifestLoading(false);
    }
  }, []);

  // Load portfolios manifest STRICTLY after unlock
  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    setManifestLoading(true);
    setManifestError(null);
    loadPortfoliosManifest()
      .then((m) => {
        if (active) setManifest(m);
      })
      .catch((e) => {
        if (active) {
          setManifestError(e instanceof Error ? e.message : 'Failed to load portfolios.');
        }
      })
      .finally(() => {
        if (active) setManifestLoading(false);
      });
    return () => {
      active = false;
    };
  }, [unlocked]);

  const unlock = useCallback(async (password: string): Promise<boolean> => {
    const ok = await verifyPassword(password);
    if (ok) {
      setUnlocked(true);
    }
    return ok;
  }, []);

  const lock = useCallback(() => {
    authLock();
    clearDataCache();
    setUnlocked(false);
    setManifest(null);
    setPortfoliosCache({});
    document.title = 'Password';
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const getPortfolio = useCallback(async (id: string, force = false): Promise<PortfolioData> => {
    const key = id.toLowerCase();
    const data = await loadPortfolio(key, force);
    setPortfoliosCache((prev) => (prev[key] === data ? prev : { ...prev, [key]: data }));
    return data;
  }, []);

  const setPageTitle = useCallback((title: string) => {
    setPageTitleState(title);
  }, []);

  const value = useMemo<BourseContextValue>(
    () => ({
      unlocked,
      checkingSession,
      unlock,
      lock,
      colorMode,
      toggleColorMode,
      manifest,
      manifestLoading,
      manifestError,
      portfoliosCache,
      getPortfolio,
      reloadManifest,
      setPageTitle,
    }),
    [
      unlocked,
      checkingSession,
      unlock,
      lock,
      colorMode,
      toggleColorMode,
      manifest,
      manifestLoading,
      manifestError,
      portfoliosCache,
      getPortfolio,
      reloadManifest,
      setPageTitle,
    ]
  );

  return <BourseContext.Provider value={value}>{children}</BourseContext.Provider>;
}

export function useBourse(): BourseContextValue {
  const ctx = useContext(BourseContext);
  if (!ctx) {
    throw new Error('useBourse must be used inside a BourseProvider');
  }
  return ctx;
}
