import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Gamepad2,
  PenTool,
  Search,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { ColorMode, ThaiThemeSpec } from './themes';

interface ThaiPreviewProps {
  theme: ThaiThemeSpec;
  mode: ColorMode;
}

const SAMPLE_LESSONS = [
  {
    num: '17',
    en: 'Telling the Time',
    fr: "Dire l'heure",
    thai: 'เวลา',
    descEn: 'Official 24-hour clock & everyday tii / bàay / thûm periods.',
    descFr: 'Système officiel 24h et périodes courantes tii / bàay / thûm.',
    progress: 82,
  },
  {
    num: '09',
    en: 'At the Market',
    fr: 'Au marché',
    thai: 'ตลาด',
    descEn: 'Fruits, vegetables, bargaining & street food quantities.',
    descFr: 'Fruits, légumes, marchandage et quantités au marché.',
    progress: 100,
  },
  {
    num: '08',
    en: 'Body & Illness',
    fr: 'Corps & santé',
    thai: 'ร่างกาย',
    descEn: 'Anatomy plates, symptoms, and pharmacy phrases.',
    descFr: 'Anatomie, symptômes et phrases à la pharmacie.',
    progress: 64,
  },
  {
    num: '11',
    en: 'Places & Prepositions',
    fr: 'Lieux & prépositions',
    thai: 'สถานที่',
    descEn: 'Venues, inside/outside/next to, and interactive plates.',
    descFr: 'Lieux, positions dans l’espace et planches audio.',
    progress: 45,
  },
];

const SAMPLE_VOCAB = [
  {
    thai: 'ก ไก่',
    rom: 'kɔɔ kài',
    en: 'First consonant — chicken (Mid class)',
    fr: 'Première consonne — poulet (Classe moyenne)',
    mp3: './assets/thai/sample-kokai.mp3',
  },
  {
    thai: 'กี่โมงแล้ว',
    rom: 'kìi moong lɛ́ɛo',
    en: 'What time is it now?',
    fr: 'Quelle heure est-il maintenant ?',
  },
  {
    thai: 'ตลาดสด',
    rom: 'tà-làat sòt',
    en: 'Fresh morning market',
    fr: 'Marché frais du matin',
  },
  {
    thai: 'อร่อยมาก',
    rom: 'à-rɔ̀i mâak',
    en: 'Very delicious',
    fr: 'Très délicieux',
  },
];

const QUIZ_OPTIONS = [
  { id: 'a', en: 'Fresh market', fr: 'Marché frais', correct: true },
  { id: 'b', en: 'Train station', fr: 'Gare ferroviaire', correct: false },
  { id: 'c', en: 'Night pharmacy', fr: 'Pharmacie de nuit', correct: false },
  { id: 'd', en: 'Hotel reception', fr: "Réception d'hôtel", correct: false },
];

export default function ThaiPreview({ theme, mode }: ThaiPreviewProps) {
  const [lang, setLang] = useState<'en' | 'fr'>('en');
  const [pickedQuiz, setPickedQuiz] = useState<string | null>(null);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);

  const c = theme[mode];

  const playAudio = (idx: number, item: (typeof SAMPLE_VOCAB)[number]) => {
    setPlayingIdx(idx);
    if (item.mp3) {
      const audio = new Audio(item.mp3);
      audio.onended = () => setPlayingIdx(null);
      audio.onerror = () => setPlayingIdx(null);
      void audio.play().catch(() => setPlayingIdx(null));
      return;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(item.thai);
      u.lang = 'th-TH';
      u.rate = 0.9;
      u.onend = () => setPlayingIdx(null);
      u.onerror = () => setPlayingIdx(null);
      window.speechSynthesis.speak(u);
    } else {
      setTimeout(() => setPlayingIdx(null), 600);
    }
  };

  return (
    <div
      style={{
        background: c.bg,
        color: c.text,
        fontFamily: theme.fontBody,
        borderColor: c.border,
      }}
      className="rounded-2xl border shadow-xl overflow-hidden transition-colors duration-300"
    >
      {/* Top Navbar */}
      <header
        style={{ background: c.navBg, borderColor: c.border }}
        className="sticky top-0 z-10 backdrop-blur border-b px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-sm border"
            style={{ background: '#2d2a4a', borderColor: '#47436b' }}
            title="Your custom Thai house icon"
          >
            <img src="./assets/thai/home-icon.png" alt="Home" className="w-6 h-6 object-contain" />
          </div>
          <div className="flex items-center gap-2">
            <img
              src="./assets/thai/elephant-icon.png"
              alt="Thai Elephant"
              className="w-7 h-7 rounded-lg shadow-xs"
            />
            <div>
              <div
                style={{ fontFamily: theme.fontDisplay }}
                className="font-bold text-base leading-tight tracking-tight"
              >
                {lang === 'en' ? 'Thai Language' : 'Langue Thaïe'}
              </div>
              <div className="font-thai text-xs" style={{ color: c.thaiColor }}>
                เรียนภาษาไทย
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div
            className="hidden md:flex items-center gap-2 px-3 py-1.5 text-xs border"
            style={{
              background: c.surface,
              borderColor: c.border,
              borderRadius: '999px',
              color: c.muted,
            }}
          >
            <Search className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Search 598 words…' : 'Chercher 598 mots…'}</span>
          </div>

          <div
            className="flex items-center p-0.5 border text-xs font-semibold"
            style={{
              background: c.surfaceAlt,
              borderColor: c.border,
              borderRadius: '999px',
            }}
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
              style={
                lang === 'en'
                  ? { background: c.accent, color: mode === 'dark' && theme.id === 'siam-editorial' ? '#141210' : '#fff' }
                  : { color: c.muted }
              }
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('fr')}
              className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
              style={
                lang === 'fr'
                  ? { background: c.accent, color: mode === 'dark' && theme.id === 'siam-editorial' ? '#141210' : '#fff' }
                  : { color: c.muted }
              }
            >
              FR
            </button>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section
        style={{
          background: c.heroBg,
          borderBottom: `4px solid ${c.heroBorder}`,
        }}
        className="px-6 sm:px-10 py-9 sm:py-11"
      >
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full"
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: c.heroBorder,
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'en' ? '17 Bilingual Lessons · 44 Consonants · 4 Games' : '17 Leçons Bilingues · 44 Consonnes · 4 Jeux'}
            </span>
            <h1
              style={{ fontFamily: theme.fontDisplay, color: c.heroText }}
              className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight"
            >
              {lang === 'en' ? 'Read, Hear & Write Thai' : 'Lire, Écouter & Écrire le Thaï'}
            </h1>
            <p className="font-thai text-lg" style={{ color: c.heroBorder }}>
              เรียนภาษาไทย · riian phaasǎa thai
            </p>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: c.heroSub }}>
              {lang === 'en'
                ? 'One unified bilingual study space: structured lessons, neural Thai audio, animated stroke tracing, and interactive games.'
                : 'Un espace d’étude bilingue unifié : leçons structurées, audio thaï naturel, tracé animé des lettres et jeux interactifs.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                style={{
                  background: c.ctaBg,
                  color: c.ctaText,
                  borderRadius: theme.radius,
                }}
                className="px-5 py-2.5 text-sm font-semibold shadow-md inline-flex items-center gap-2 cursor-pointer hover:opacity-95 transition-opacity"
              >
                <BookOpen className="w-4 h-4" />
                {lang === 'en' ? 'Browse 17 Lessons' : 'Parcourir 17 Leçons'}
              </button>
              <button
                type="button"
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  color: c.heroText,
                  borderRadius: theme.radius,
                }}
                className="px-5 py-2.5 text-sm font-semibold border border-white/20 inline-flex items-center gap-2 cursor-pointer hover:bg-white/20 transition-colors"
              >
                <PenTool className="w-4 h-4" />
                {lang === 'en' ? 'Stroke Practice' : 'Tracé des Lettres'}
              </button>
            </div>
          </div>

          {/* Unified Progress Card */}
          <div
            className="p-4 backdrop-blur border shrink-0 w-full md:w-64"
            style={{
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'rgba(255,255,255,0.18)',
              borderRadius: theme.radius,
            }}
          >
            <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: c.heroSub }}>
              {lang === 'en' ? 'Study Progress' : 'Progression'}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold tabular-nums" style={{ color: c.heroText }}>
                68%
              </span>
              <span className="text-xs tabular-nums" style={{ color: c.heroBorder }}>
                408 / 598 {lang === 'en' ? 'words' : 'mots'}
              </span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: '68%', background: c.heroBorder }}
              />
            </div>
            <div className="mt-3 flex justify-between text-xs" style={{ color: c.heroSub }}>
              <span>44/44 {lang === 'en' ? 'Consonants' : 'Consonnes'}</span>
              <span>🔥 7d</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Preview Content */}
      <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8 space-y-8">
        {/* Lesson Cards Grid */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2
              style={{ fontFamily: theme.fontDisplay }}
              className="text-xl font-bold tracking-tight"
            >
              {lang === 'en' ? 'Featured Lessons' : 'Leçons en vedette'}
            </h2>
            <span
              className="text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{ background: c.badgeBg, color: c.badgeText }}
            >
              {lang === 'en' ? 'Unified EN + FR Data' : 'Données unifiées FR + EN'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SAMPLE_LESSONS.map((lesson) => (
              <div
                key={lesson.num}
                style={{
                  background: c.surface,
                  borderColor: c.border,
                  borderRadius: theme.radius,
                }}
                className="p-4 border transition-all hover:-translate-y-0.5 shadow-xs flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-md"
                      style={{ background: c.accentSoft, color: c.accent }}
                    >
                      #{lesson.num}
                    </span>
                    <span className="font-thai text-base font-semibold" style={{ color: c.thaiColor }}>
                      {lesson.thai}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-semibold text-sm leading-snug">
                    {lang === 'en' ? lesson.en : lesson.fr}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: c.muted }}>
                    {lang === 'en' ? lesson.descEn : lesson.descFr}
                  </p>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1" style={{ color: c.muted }}>
                    <span>{lang === 'en' ? 'Mastery' : 'Maîtrise'}</span>
                    <span className="tabular-nums font-medium">{lesson.progress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: c.surfaceAlt }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${lesson.progress}%`, background: c.accent }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Row: Vocab Table + Mini Quiz + Stroke Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Vocab Table (with real audio!) */}
          <div
            style={{
              background: c.surface,
              borderColor: c.border,
              borderRadius: theme.radius,
            }}
            className="lg:col-span-7 border overflow-hidden shadow-xs"
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ background: c.surfaceAlt, borderColor: c.border }}
            >
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: c.muted }}>
                {lang === 'en' ? 'Interactive Vocabulary (Click 🔊)' : 'Vocabulaire interactif (Cliquez 🔊)'}
              </span>
              <span className="text-[11px]" style={{ color: c.accent }}>
                {lang === 'en' ? 'Real MP3 + TTS' : 'MP3 réel + TTS'}
              </span>
            </div>
            <div className="divide-y" style={{ borderColor: c.border }}>
              {SAMPLE_VOCAB.map((row, idx) => (
                <div
                  key={row.thai}
                  className="px-4 py-3 flex items-center justify-between gap-3 transition-colors"
                  style={{ borderColor: c.border }}
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="font-thai text-lg font-semibold" style={{ color: c.thaiColor }}>
                        {row.thai}
                      </span>
                      <span className="text-xs italic" style={{ color: c.muted }}>
                        {row.rom}
                      </span>
                    </div>
                    <div className="text-sm mt-0.5">{lang === 'en' ? row.en : row.fr}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => playAudio(idx, row)}
                    style={{
                      background: playingIdx === idx ? c.accent : c.accentSoft,
                      color: playingIdx === idx ? '#fff' : c.accent,
                    }}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
                    title="Play Thai pronunciation"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Mini Quiz + Animated Stroke Card */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Mini Quiz */}
            <div
              style={{
                background: c.surface,
                borderColor: c.border,
                borderRadius: theme.radius,
              }}
              className="p-4 border shadow-xs"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: c.muted }}>
                  {lang === 'en' ? 'Quick Quiz Preview' : 'Aperçu Quiz'}
                </span>
                <Gamepad2 className="w-4 h-4" style={{ color: c.accent }} />
              </div>
              <div className="text-center py-2">
                <div className="font-thai text-3xl font-bold" style={{ color: c.thaiColor }}>
                  ตลาดสด
                </div>
                <div className="text-xs italic mt-0.5" style={{ color: c.muted }}>
                  tà-làat sòt
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {QUIZ_OPTIONS.map((opt) => {
                  const isPicked = pickedQuiz === opt.id;
                  const showCorrect = pickedQuiz !== null && opt.correct;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPickedQuiz(opt.id)}
                      className="px-3 py-2 text-xs font-medium border text-left flex items-center justify-between gap-1 cursor-pointer transition-all"
                      style={{
                        borderRadius: '10px',
                        borderColor: showCorrect
                          ? '#16a34a'
                          : isPicked && !opt.correct
                          ? '#dc2626'
                          : c.border,
                        background: showCorrect
                          ? 'rgba(22,163,74,0.12)'
                          : isPicked && !opt.correct
                          ? 'rgba(220,38,38,0.12)'
                          : c.surfaceAlt,
                      }}
                    >
                      <span>{lang === 'en' ? opt.en : opt.fr}</span>
                      {showCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      {isPicked && !opt.correct && <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stroke Animation Preview */}
            <div
              style={{
                background: c.surface,
                borderColor: c.border,
                borderRadius: theme.radius,
              }}
              className="p-4 border shadow-xs flex items-center gap-4"
            >
              <div className="w-20 h-20 rounded-xl bg-white border border-neutral-200 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src="./assets/thai/sample-kokai.gif"
                  alt="ก ไก่ stroke animation"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <span
                  className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: c.badgeBg, color: c.badgeText }}
                >
                  {lang === 'en' ? 'Mid Class · Verified Stroke' : 'Classe Moyenne · Tracé vérifié'}
                </span>
                <div className="font-thai text-lg font-bold mt-1" style={{ color: c.thaiColor }}>
                  ก · กอ ไก่
                </div>
                <p className="text-xs mt-0.5" style={{ color: c.muted }}>
                  {lang === 'en'
                    ? 'All 44 consonant GIFs + tracing canvas preserved.'
                    : 'Les 44 GIFs animés + canevas de tracé conservés.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
