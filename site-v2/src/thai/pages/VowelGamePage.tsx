import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Gamepad2,
  RotateCcw,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
  Waves,
  XCircle,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import vowelGameRaw from '../data/vowel-game.json';
import { playThaiAudio, stopThaiAudio } from '../lib/audio';

interface VowelCardItem {
  f: string;
  say: string;
  en: string;
  fr: string;
  len: 's' | 'l' | '';
  grp: 'simple' | 'diph' | 'special' | 'rare';
  a?: string;
  audio: string;
}

type SetId = 'simple' | 'compound' | 'all';
type GameMode = 'read' | 'find' | 'listen' | 'length';
type Screen = 'start' | 'play' | 'results';

interface ChoiceOption {
  id: string;
  label: string;
  ok: boolean;
  isThai: boolean;
}

const VOWELS = vowelGameRaw as VowelCardItem[];
const TOTAL_Q = 20;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function VowelGamePage() {
  const { lang, t, recordQuizAnswer } = useThai();
  const [screen, setScreen] = useState<Screen>('start');
  const [setId, setSetId] = useState<SetId>('simple');
  const [mode, setMode] = useState<GameMode>('read');
  const [soundOn, setSoundOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const [queue, setQueue] = useState<VowelCardItem[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [choices, setChoices] = useState<ChoiceOption[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [missed, setMissed] = useState<VowelCardItem[]>([]);

  const rom = useCallback((v: VowelCardItem) => (lang === 'fr' ? v.fr : v.en), [lang]);

  const lenWord = useCallback(
    (v: VowelCardItem) =>
      v.len === 's' ? t('Short', 'Courte') : v.len === 'l' ? t('Long', 'Longue') : '',
    [t]
  );

  const grpWord = useCallback(
    (v: VowelCardItem) => {
      switch (v.grp) {
        case 'simple':
          return t('simple vowel', 'voyelle simple');
        case 'diph':
          return t('diphthong', 'diphtongue');
        case 'special':
          return t('special form', 'semi-voyelle');
        case 'rare':
          return t('rare', 'rare');
      }
    },
    [t]
  );

  const poolFor = useCallback((targetSet: SetId, targetMode: GameMode) => {
    let p = VOWELS.filter((v) => {
      if (targetSet === 'simple') return v.grp === 'simple';
      if (targetSet === 'compound') return v.grp === 'diph' || v.grp === 'special';
      return true;
    });
    if (targetMode === 'length') {
      p = p.filter((v) => v.len === 's' || v.len === 'l');
    }
    return p;
  }, []);

  const playVowel = useCallback(
    async (v: VowelCardItem, force = false) => {
      if (!soundOn && !force) return;
      setSpeaking(true);
      await playThaiAudio(v.say, { mp3Url: v.audio || undefined, rate: 0.85 });
      setSpeaking(false);
    },
    [soundOn]
  );

  const buildChoices = useCallback(
    (target: VowelCardItem, targetSet: SetId, targetMode: GameMode): ChoiceOption[] => {
      if (targetMode === 'length') {
        return [
          { id: 'short', label: t('Short', 'Courte'), ok: target.len === 's', isThai: false },
          { id: 'long', label: t('Long', 'Longue'), ok: target.len === 'l', isThai: false },
        ];
      }

      const distractors: VowelCardItem[] = [];
      const taken = new Set<string>([rom(target)]);
      const add = (v: VowelCardItem | undefined) => {
        if (!v || distractors.length >= 3 || v.f === target.f || taken.has(rom(v))) return;
        taken.add(rom(v));
        distractors.push(v);
      };

      // Prioritize short/long twin first
      const idx = VOWELS.findIndex((x) => x.f === target.f);
      if (target.len === 's') add(VOWELS[idx + 1]);
      else if (target.len === 'l') add(VOWELS[idx - 1]);

      shuffle(poolFor(targetSet, 'read')).forEach(add);
      shuffle(VOWELS).forEach(add);

      return shuffle([target, ...distractors]).map((v) => ({
        id: v.f,
        label: targetMode === 'read' ? rom(v) : v.f,
        ok: v.f === target.f,
        isThai: targetMode !== 'read',
      }));
    },
    [poolFor, rom, t]
  );

  const current = queue[qIndex] ?? null;
  const answered = pickedId !== null;
  const isCorrect = answered && choices.some((c) => c.id === pickedId && c.ok);

  const startGame = useCallback(
    (targetSet: SetId = setId, targetMode: GameMode = mode) => {
      stopThaiAudio();
      const p = poolFor(targetSet, targetMode);
      const q: VowelCardItem[] = [];
      while (q.length < TOTAL_Q) {
        const batch = shuffle(p);
        if (q.length > 0 && batch.length > 1 && batch[0].f === q[q.length - 1].f) {
          batch.push(batch.shift()!);
        }
        q.push(...batch);
      }
      q.length = TOTAL_Q;

      setQueue(q);
      setQIndex(0);
      setChoices(buildChoices(q[0], targetSet, targetMode));
      setPickedId(null);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setMissed([]);
      setScreen('play');

      if (targetMode === 'listen') {
        setTimeout(() => {
          void playVowel(q[0], true);
        }, 200);
      }
    },
    [setId, mode, poolFor, buildChoices, playVowel]
  );

  const handlePick = useCallback(
    (opt: ChoiceOption) => {
      if (!current || answered) return;
      setPickedId(opt.id);
      recordQuizAnswer(opt.ok, current.say);

      if (opt.ok) {
        setScore((s) => s + 1);
        setStreak((st) => {
          const next = st + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
      } else {
        setStreak(0);
        setMissed((prev) => (prev.some((m) => m.f === current.f) ? prev : [...prev, current]));
      }

      if (mode !== 'listen' || !opt.ok) {
        void playVowel(current);
      }
    },
    [current, answered, mode, playVowel, recordQuizAnswer]
  );

  const nextQuestion = useCallback(() => {
    if (!answered) return;
    stopThaiAudio();
    const nextIdx = qIndex + 1;
    if (nextIdx >= TOTAL_Q) {
      setScreen('results');
      return;
    }
    const nextItem = queue[nextIdx];
    setQIndex(nextIdx);
    setChoices(buildChoices(nextItem, setId, mode));
    setPickedId(null);
    if (mode === 'listen') {
      setTimeout(() => {
        void playVowel(nextItem, true);
      }, 200);
    }
  }, [answered, qIndex, queue, buildChoices, setId, mode, playVowel]);

  // Update localized labels on existing choices if language toggles mid-question
  useEffect(() => {
    if (screen === 'play' && current) {
      setChoices((prev) =>
        prev.map((c) => {
          if (mode === 'length') {
            return { ...c, label: c.id === 'short' ? t('Short', 'Courte') : t('Long', 'Longue') };
          }
          if (mode === 'read') {
            const v = VOWELS.find((x) => x.f === c.id);
            return v ? { ...c, label: rom(v) } : c;
          }
          return c;
        })
      );
    }
  }, [lang, screen, current, mode, rom, t]);

  useEffect(() => () => stopThaiAudio(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (screen === 'start' && e.key === 'Enter') {
        startGame();
        return;
      }
      if (screen !== 'play' || !current) return;
      if (/^[1-4]$/.test(e.key) && !answered) {
        const idx = Number(e.key) - 1;
        if (choices[idx]) handlePick(choices[idx]);
      } else if ((e.key === 'Enter' || e.key === ' ') && answered) {
        e.preventDefault();
        nextQuestion();
      } else if (e.key.toLowerCase() === 's') {
        if (answered || mode === 'find' || mode === 'listen') {
          void playVowel(current, true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, current, answered, choices, mode, startGame, handlePick, nextQuestion, playVowel]);

  const sets = useMemo(
    () => [
      {
        id: 'simple' as const,
        icon: '◌ะ ◌า',
        name: t('Simple vowels', 'Voyelles simples'),
        sub: t(
          '18 forms · 9 short + 9 long · real voice recordings · start here',
          '18 formes · 9 courtes + 9 longues · enregistrements réels · commencez ici'
        ),
      },
      {
        id: 'compound' as const,
        icon: 'เ◌ีย',
        name: t('Diphthongs & special forms', 'Diphtongues et semi-voyelles'),
        sub: t(
          '10 forms · ia, ɯa, ua · am, ai, ao',
          '10 formes · ia, ua, oua · am, aï, ao'
        ),
      },
      {
        id: 'all' as const,
        icon: 'ฤ ไ◌',
        name: t('All 32 vowels', 'Toutes les voyelles'),
        sub: t(
          '32 forms · including the rare ฤ ฤๅ ฦ ฦๅ',
          '32 formes · y compris les rares ฤ ฤๅ ฦ ฦๅ'
        ),
      },
    ],
    [t]
  );

  const modes: { id: GameMode; label: string }[] = [
    { id: 'read', label: t('Thai → Sound', 'Thaï → Son') },
    { id: 'find', label: t('Sound → Thai', 'Son → Thaï') },
    { id: 'listen', label: t('🔊 → Thai', '🔊 → Thaï') },
    { id: 'length', label: t('Short / Long', 'Courte / longue') },
  ];

  const hintText = useMemo(() => {
    switch (mode) {
      case 'read':
        return t('Which sound is this vowel?', 'Quel est le son de cette voyelle ?');
      case 'find':
        return t('Which vowel makes this sound?', 'Quelle voyelle produit ce son ?');
      case 'listen':
        return t('Listen, then pick the vowel', 'Écoutez, puis choisissez la voyelle');
      case 'length':
        return t('Is this vowel short or long?', 'Cette voyelle est-elle courte ou longue ?');
    }
  }, [mode, t]);

  const pct = Math.round((score / TOTAL_Q) * 100);

  return (
    <div>
      {/* Hero */}
      <section
        className="px-4 sm:px-6 py-8 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-gold)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              {t('Vowel Games', 'Jeux des Voyelles')}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold" style={{ color: 'var(--t-hero-text)' }}>
              {t('Vowel Card Game', 'Voyelles thaïes — Jeu de reconnaissance')}
            </h1>
            <p className="font-thai text-lg" style={{ color: 'var(--t-gold)' }}>
              การ์ดสระ &nbsp;·&nbsp; {t('32 Thai vowel forms', '32 formes de voyelles thaïes')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/games/vowel-river"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <Waves className="w-3.5 h-3.5" />
              {t('River Game', 'Jeu de la rivière')}
            </Link>
            <Link
              to="/vowels"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5 hover:bg-white/15"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--t-hero-text)' }}
            >
              <Type className="w-3.5 h-3.5" />
              {t('32-Vowel Chart', 'Tableau des voyelles')}
            </Link>
            <Link
              to="/games/alphabet"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5 hover:bg-white/15"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--t-hero-text)' }}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              {t('Alphabet Game', 'Jeu de l’alphabet')}
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {/* Card vs River switcher pill */}
        <div
          className="grid grid-cols-2 p-1 rounded-full border mb-6 max-w-md mx-auto text-sm font-semibold"
          style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
        >
          <span
            className="py-2 rounded-full text-center shadow-xs"
            style={{ background: 'var(--t-surface)', color: 'var(--t-text)' }}
          >
            🃏 {t('Card game', 'Jeu de cartes')}
          </span>
          <Link
            to="/games/vowel-river"
            className="py-2 rounded-full text-center transition-colors hover:opacity-100"
            style={{ color: 'var(--t-muted)' }}
          >
            🛶 {t('River game', 'Jeu de la rivière')}
          </Link>
        </div>

        {/* START SCREEN */}
        {screen === 'start' && (
          <div className="space-y-6">
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <h2 className="font-semibold text-sm uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                {t('1. Choose a vowel set', '1. Choisir un ensemble de voyelles')}
              </h2>
              <div className="space-y-2.5">
                {sets.map((s) => {
                  const selected = setId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSetId(s.id)}
                      onDoubleClick={() => startGame(s.id, mode)}
                      className="w-full p-4 rounded-xl border text-left flex items-center gap-4 cursor-pointer transition-all"
                      style={
                        selected
                          ? { background: 'var(--t-gold-soft)', borderColor: 'var(--t-gold)' }
                          : { background: 'var(--t-surface)', borderColor: 'var(--t-border)' }
                      }
                    >
                      <span
                        className="font-thai text-2xl font-semibold w-24 h-12 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'var(--t-surface-alt)', color: 'var(--t-red)' }}
                      >
                        {s.icon}
                      </span>
                      <div>
                        <div className="font-semibold text-base">{s.name}</div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--t-muted)' }}>
                          {s.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <h2 className="font-semibold text-sm uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                {t('2. Choose starting mode', '2. Choisir le mode de départ')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className="px-3 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors"
                    style={
                      mode === m.id
                        ? { background: 'var(--t-gold)', color: '#141210', borderColor: 'var(--t-gold)' }
                        : { background: 'var(--t-surface-alt)', color: 'var(--t-text)', borderColor: 'var(--t-border)' }
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => startGame(setId, mode)}
              className="w-full py-3.5 px-6 rounded-xl font-semibold text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <span>{t('Begin →', 'Commencer →')}</span>
            </button>
          </div>
        )}

        {/* GAME SCREEN */}
        {screen === 'play' && current && (
          <div className="space-y-5">
            {/* Top Stats + Mode Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full"
                  style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                >
                  <Flame className="w-3.5 h-3.5" />
                  {streak}
                </span>
                <span
                  className="px-2.5 py-1 rounded-full border"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
                >
                  {t('Score', 'Score')}: {score}
                </span>
                <span style={{ color: 'var(--t-muted)' }}>
                  {qIndex + 1}/{TOTAL_Q}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    if (!next) stopThaiAudio();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{soundOn ? t('Sound on', 'Son activé') : t('Sound off', 'Son coupé')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopThaiAudio();
                    setScreen('start');
                  }}
                  className="px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  {t('Change set', 'Changer')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id !== mode) {
                      setMode(m.id);
                      startGame(setId, m.id);
                    }
                  }}
                  className="px-2.5 py-2 rounded-full border text-xs font-semibold cursor-pointer transition-colors"
                  style={
                    mode === m.id
                      ? { background: 'var(--t-gold)', color: '#141210', borderColor: 'var(--t-gold)' }
                      : { background: 'var(--t-surface)', color: 'var(--t-muted)', borderColor: 'var(--t-border)' }
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Progress bar */}
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--t-border)' }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${((qIndex + (answered ? 1 : 0)) / TOTAL_Q) * 100}%`, background: 'var(--t-gold)' }}
              />
            </div>

            {/* Main Card */}
            <div
              className="relative p-6 sm:p-8 rounded-2xl border text-center flex flex-col items-center justify-center min-h-[220px] shadow-xs"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <span
                className="absolute top-3.5 left-4 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                style={{ background: 'var(--t-badge-bg)', color: 'var(--t-badge-text)' }}
              >
                {grpWord(current)}
              </span>

              {answered || mode === 'read' || mode === 'length' ? (
                <div className="font-thai text-7xl sm:text-8xl leading-normal select-none">
                  {current.f}
                </div>
              ) : mode === 'find' ? (
                <div className="font-mono text-5xl sm:text-6xl font-semibold py-3">
                  {rom(current)}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void playVowel(current, true)}
                  className="w-24 h-24 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105 my-2"
                  style={{
                    background: speaking ? 'var(--t-gold)' : 'var(--t-gold-soft)',
                    color: speaking ? '#141210' : 'var(--t-gold)',
                  }}
                  aria-label={t('Hear it', 'Écouter')}
                >
                  <Volume2 className="w-10 h-10" />
                </button>
              )}

              {!answered && (
                <p className="text-sm italic mt-2" style={{ color: 'var(--t-muted)' }}>
                  {hintText}
                </p>
              )}

              {(answered || mode === 'find') && (
                <button
                  type="button"
                  onClick={() => void playVowel(current, true)}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    background: speaking ? 'var(--t-gold)' : 'var(--t-surface-alt)',
                    color: speaking ? '#141210' : 'var(--t-text)',
                  }}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{t('Hear it', 'Écouter')}</span>
                </button>
              )}
            </div>

            {/* Choices */}
            <div className="grid grid-cols-2 gap-3">
              {choices.map((opt, idx) => {
                let borderColor = 'var(--t-border)';
                let bg = 'var(--t-surface)';
                let opacity = 1;

                if (answered) {
                  if (opt.ok) {
                    borderColor = '#16a34a';
                    bg = 'rgba(22, 163, 74, 0.12)';
                  } else if (pickedId === opt.id) {
                    borderColor = 'var(--t-red)';
                    bg = 'var(--t-red-soft)';
                  } else {
                    opacity = 0.45;
                  }
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handlePick(opt)}
                    className={`relative p-4 rounded-2xl border min-h-[78px] cursor-pointer transition-all hover:border-amber-500/70 disabled:cursor-default ${
                      opt.isThai ? 'font-thai text-4xl leading-normal' : 'font-mono text-2xl font-semibold'
                    }`}
                    style={{ background: bg, borderColor, opacity }}
                  >
                    <span
                      className="hidden sm:inline-block absolute top-2 left-2.5 text-[10px] font-mono font-normal"
                      style={{ color: 'var(--t-muted)' }}
                    >
                      {idx + 1}
                    </span>
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Feedback + Next */}
            {answered && (
              <div
                className="p-4 rounded-2xl border text-center space-y-3"
                style={{
                  background: isCorrect ? 'rgba(22, 163, 74, 0.10)' : 'var(--t-red-soft)',
                  borderColor: isCorrect ? '#16a34a' : 'var(--t-red)',
                }}
              >
                <div
                  className="inline-flex items-center justify-center gap-2 font-semibold text-base"
                  style={{ color: isCorrect ? '#16a34a' : 'var(--t-red)' }}
                >
                  {isCorrect ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                  <span>
                    {isCorrect ? t('Correct!', 'Bonne réponse !') : t('Not quite —', 'Pas tout à fait —')}{' '}
                    <span className="font-thai text-2xl mx-1">{current.f}</span> = {rom(current)}
                  </span>
                </div>
                <div className="text-xs font-mono" style={{ color: 'var(--t-muted)' }}>
                  {[grpWord(current), lenWord(current)].filter(Boolean).join(' · ')}
                </div>
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                >
                  <span>
                    {qIndex + 1 >= TOTAL_Q ? t('See results', 'Voir le résultat') : t('Next', 'Suivant')}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* RESULTS SCREEN */}
        {screen === 'results' && (
          <div
            className="p-6 sm:p-8 rounded-2xl border text-center space-y-6"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            <div className="font-thai text-6xl" style={{ color: 'var(--t-gold)' }}>
              ◌า
            </div>
            <div>
              <h2 className="font-display text-3xl font-bold">
                {pct >= 90
                  ? t('Excellent!', 'Excellent !')
                  : pct >= 60
                    ? t('Round complete!', 'Manche terminée !')
                    : t('Keep practising!', 'Continuez à vous entraîner !')}
              </h2>
              <p className="text-sm mt-1" style={{ color: 'var(--t-muted)' }}>
                {t('Here is how you did', 'Voici votre résultat')}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-xl border" style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}>
                <div className="text-2xl font-bold tabular-nums">{score}/{TOTAL_Q}</div>
                <div className="text-[11px] uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                  {t('Correct', 'Bonnes réponses')}
                </div>
              </div>
              <div className="p-4 rounded-xl border" style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}>
                <div className="text-2xl font-bold tabular-nums">{pct}%</div>
                <div className="text-[11px] uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                  {t('Accuracy', 'Précision')}
                </div>
              </div>
              <div className="p-4 rounded-xl border" style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}>
                <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--t-gold)' }}>
                  {bestStreak}
                </div>
                <div className="text-[11px] uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                  {t('Best streak', 'Meilleure série')}
                </div>
              </div>
            </div>

            {missed.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                  {t('Vowels to review — tap to hear', 'Voyelles à revoir — touchez pour écouter')}
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {missed.map((v) => (
                    <button
                      key={v.f}
                      type="button"
                      onClick={() => void playVowel(v, true)}
                      className="px-3.5 py-2 rounded-xl border flex flex-col items-center cursor-pointer transition-colors hover:border-amber-500"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <span className="font-thai text-3xl leading-normal">{v.f}</span>
                      <span className="font-mono text-xs" style={{ color: 'var(--t-muted)' }}>
                        {rom(v)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => startGame(setId, mode)}
                className="flex-1 py-3 px-5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
              >
                <RotateCcw className="w-4 h-4" />
                {t('Play again', 'Rejouer')}
              </button>
              <button
                type="button"
                onClick={() => setScreen('start')}
                className="flex-1 py-3 px-5 rounded-xl font-semibold text-sm border cursor-pointer"
                style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
              >
                {t('Change set', 'Changer de série')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
