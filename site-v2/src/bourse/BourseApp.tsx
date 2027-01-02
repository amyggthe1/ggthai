import { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BourseProvider, useBourse } from './context/BourseContext';
import PasswordGate from './components/PasswordGate';
import BourseShell from './components/BourseShell';

const PortfoliosHomePage = lazy(() => import('./pages/PortfoliosHomePage'));
const PortfolioDetailPage = lazy(() => import('./pages/PortfolioDetailPage'));
const StockDetailPage = lazy(() => import('./pages/StockDetailPage'));
const ChannelToolPage = lazy(() => import('./pages/ChannelToolPage'));
const GaveMetricsPage = lazy(() => import('./pages/GaveMetricsPage'));
const GaveRegimePage = lazy(() => import('./pages/GaveRegimePage'));
const MttMetricsPage = lazy(() => import('./pages/MttMetricsPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function PageFallback() {
  return (
    <div
      className="py-16 text-center text-sm"
      style={{ color: 'var(--b-muted)' }}
    >
      Loading…
    </div>
  );
}

function BourseGateRouter() {
  const { unlocked, checkingSession } = useBourse();

  if (checkingSession) {
    return (
      <div
        className="min-h-screen"
        style={{ background: 'var(--b-bg)' }}
        aria-busy="true"
      />
    );
  }

  if (!unlocked) {
    return <PasswordGate />;
  }

  return (
    <HashRouter>
      <ScrollToTop />
      <BourseShell>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<PortfoliosHomePage />} />
            <Route path="/portfolio/:id" element={<PortfolioDetailPage />} />
            <Route path="/stock/:portfolioId/:ticker" element={<StockDetailPage />} />
            <Route path="/channel" element={<ChannelToolPage />} />
            <Route path="/channel/:ticker" element={<ChannelToolPage />} />
            <Route path="/gave-metrics" element={<GaveMetricsPage />} />
            <Route path="/gave-regime" element={<GaveRegimePage />} />
            <Route path="/mtt" element={<MttMetricsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BourseShell>
    </HashRouter>
  );
}

export default function BourseApp() {
  return (
    <BourseProvider>
      <BourseGateRouter />
    </BourseProvider>
  );
}
