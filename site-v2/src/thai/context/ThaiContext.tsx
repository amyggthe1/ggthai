import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'fr';
export type ColorMode = 'light' | 'dark';

export interface UnifiedProgress {
  studiedLessons: string[];
  masteredWords: string[];
  practicedGlyphs: string[];
  quizCorrect: number;
  quizAttempted: number;
  lastActiveDate: string;
  streakDays: number;
}

const DEFAULT_PROGRESS: UnifiedProgress = {
  studiedLessons: [],
  masteredWords: [],
  practicedGlyphs: [],
  quizCorrect: 0,
  quizAttempted: 0,
  lastActiveDate: '',
  streakDays: 0,
};

interface ThaiContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (en: string, fr: string) => string;
  colorMode: ColorMode;
  toggleColorMode: () => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  progress: UnifiedProgress;
  toggleLessonStudied: (lessonId: string) => void;
  recordWordMastered: (thai: string) => void;
  recordGlyphPracticed: (id: string) => void;
  recordQuizAnswer: (correct: boolean, thai?: string) => void;
}

const ThaiContext = createContext<ThaiContextValue | null>(null);

const PROGRESS_KEY = 'thai_v2_progress';
const LANG_KEY = 'thai_v2_lang';
const THEME_KEY = 'thai_v2_theme';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function touchStreak(p: UnifiedProgress): UnifiedProgress {
  const today = todayKey();
  if (p.lastActiveDate === today) return p;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streakDays = p.lastActiveDate === yesterday ? p.streakDays + 1 : 1;
  return { ...p, lastActiveDate: today, streakDays };
}

export function ThaiProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('lang') === 'fr') return 'fr';
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'fr' ? 'fr' : 'en';
  });

  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  });

  const [searchOpen, setSearchOpen] = useState(false);

  const [progress, setProgress] = useState<UnifiedProgress>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROGRESS;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', colorMode === 'dark');
    localStorage.setItem(THEME_KEY, colorMode);
  }, [colorMode]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
  }, [progress]);

  // Global Ctrl+K / Cmd+K shortcut for vocabulary search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setLang = (l: Lang) => setLangState(l);
  const t = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const toggleColorMode = () => setColorMode((m) => (m === 'light' ? 'dark' : 'light'));

  const toggleLessonStudied = (lessonId: string) => {
    setProgress((prev) => {
      const exists = prev.studiedLessons.includes(lessonId);
      const studiedLessons = exists
        ? prev.studiedLessons.filter((id) => id !== lessonId)
        : [...prev.studiedLessons, lessonId];
      return touchStreak({ ...prev, studiedLessons });
    });
  };

  const recordWordMastered = (thai: string) => {
    if (!thai) return;
    setProgress((prev) => {
      if (prev.masteredWords.includes(thai)) return touchStreak(prev);
      return touchStreak({ ...prev, masteredWords: [...prev.masteredWords, thai] });
    });
  };

  const recordGlyphPracticed = (id: string) => {
    if (!id) return;
    setProgress((prev) => {
      if (prev.practicedGlyphs.includes(id)) return touchStreak(prev);
      return touchStreak({ ...prev, practicedGlyphs: [...prev.practicedGlyphs, id] });
    });
  };

  const recordQuizAnswer = (correct: boolean, thai?: string) => {
    setProgress((prev) => {
      const masteredWords =
        correct && thai && !prev.masteredWords.includes(thai)
          ? [...prev.masteredWords, thai]
          : prev.masteredWords;
      return touchStreak({
        ...prev,
        quizAttempted: prev.quizAttempted + 1,
        quizCorrect: prev.quizCorrect + (correct ? 1 : 0),
        masteredWords,
      });
    });
  };

  return (
    <ThaiContext.Provider
      value={{
        lang,
        setLang,
        t,
        colorMode,
        toggleColorMode,
        searchOpen,
        setSearchOpen,
        progress,
        toggleLessonStudied,
        recordWordMastered,
        recordGlyphPracticed,
        recordQuizAnswer,
      }}
    >
      {children}
    </ThaiContext.Provider>
  );
}

export function useThai() {
  const ctx = useContext(ThaiContext);
  if (!ctx) throw new Error('useThai must be used inside ThaiProvider');
  return ctx;
}
