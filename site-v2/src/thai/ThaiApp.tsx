import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThaiProvider } from './context/ThaiContext';
import ThaiShell from './components/ThaiShell';
import HomePage from './pages/HomePage';
import LessonsIndexPage from './pages/LessonsIndexPage';
import LessonDetailPage from './pages/LessonDetailPage';
import VowelChartPage from './pages/VowelChartPage';
import QuizPage from './pages/QuizPage';
import GlyphPage from './pages/GlyphPage';
import AlphabetGamePage from './pages/AlphabetGamePage';
import VowelGamePage from './pages/VowelGamePage';
import VowelRiverPage from './pages/VowelRiverPage';
import FoodStallPage from './pages/FoodStallPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function ThaiApp() {
  return (
    <ThaiProvider>
      <HashRouter>
        <ScrollToTop />
        <ThaiShell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/lessons" element={<LessonsIndexPage />} />
            <Route path="/lessons/:id" element={<LessonDetailPage />} />
            <Route path="/vowels" element={<VowelChartPage />} />
            <Route path="/quiz" element={<QuizPage />} />
            <Route path="/glyph" element={<GlyphPage />} />
            <Route path="/games/alphabet" element={<AlphabetGamePage />} />
            <Route path="/games/vowels" element={<VowelGamePage />} />
            <Route path="/games/vowel-river" element={<VowelRiverPage />} />
            <Route path="/games/food-stall" element={<FoodStallPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ThaiShell>
      </HashRouter>
    </ThaiProvider>
  );
}
