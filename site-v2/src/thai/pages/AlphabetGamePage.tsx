import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { CONSONANTS, NUMERALS, type ConsonantData, type NumeralData } from '../lib/vocab';
import { playThaiAudio, stopThaiAudio } from '../lib/audio';

type ScriptItem = (ConsonantData & { kind: 'consonant' }) | (NumeralData & { kind: 'numeral' });
type SetId = 'consonants' | 'mid' | 'high' | 'low' | 'numerals' | 'all';
type GameMode = 'script-to-name' | 'name-to-script' | 'listen';
type Screen = 'start' | 'play' | 'results';

const TOTAL_Q = 20;

const ALL_ITEMS: ScriptItem[] = [
  ...CONSONANTS.map((c) => ({ ...c, kind: 'consonant' as const })),
  ...NUMERALS.map((n) => ({ ...n, kind: 'numeral' as const })),
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function AlphabetGamePage() {
  const { lang, t, recordQuizAnswer } = useThai();
  const [screen, setScreen] = useState<Screen>('start');
  const [setId, setSetId] = useState<SetId>('consonants');
  const [mode, setMode] = useState<GameMode>('script-to-name');
  const [soundOn, setSoundOn] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const [queue, setQueue] = useState<ScriptItem[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [choices, setChoices] = useState<ScriptItem[]>([]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [missed, setMissed] = useState<ScriptItem[]>([]);
  const [gifTick, setGifTick] = useState(0);

  const pool = useMemo(() => {
    switch (setId) {
      case 'consonants':
        return ALL_ITEMS.filter((i) => i.kind === 'consonant');
      case 'mid':
        return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'mid');
      case 'high':
        return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'high');
      case 'low':
        return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'low');
      case 'numerals':
        return ALL_ITEMS.filter((i) => i.kind === 'numeral');
      case 'all':
        return ALL_ITEMS;
    }
  }, [setId]);

  const current = queue[qIndex] ?? null;
  const answered = pickedId !== null;
  const isCorrect = answered && current !== null && pickedId === current.id;

  const itemName = (item: ScriptItem) => (lang === 'fr' ? item.nameFr : item.nameEn);
  const itemMean = (item: ScriptItem) => (lang === 'fr' ? item.meanFr : item.meanEn);
  const itemNote = (item: ScriptItem) => (lang === 'fr' ? item.strokeNoteFr : item.strokeNoteEn);

  const playItemAudio = useCallback(
    async (item: ScriptItem, force = false) => {
      if (!soundOn && !force) return;
      setSpeaking(true);
      await playThaiAudio(item.thai, {
        mp3Url: item.kind === 'consonant' ? item.audio : undefined,
      });
      setSpeaking(false);
    },
    [soundOn]
  );

  const buildChoices = useCallback((target: ScriptItem, sourcePool: ScriptItem[]) => {
    const sameKind = sourcePool.filter((x) => x.id !== target.id && x.kind === target.kind);
    const fallback = ALL_ITEMS.filter((x) => x.id !== target.id && x.kind === target.kind);
    const candidates = sameKind.length >= 3 ? sameKind : fallback;
    const distractors = shuffle(candidates).slice(0, 3);
    return shuffle([target, ...distractors]);
  }, []);

  const startRound = useCallback(
    (nextSetId: SetId = setId, nextMode: GameMode = mode) => {
      stopThaiAudio();
      const targetPool = (() => {
        switch (nextSetId) {
          case 'consonants':
            return ALL_ITEMS.filter((i) => i.kind === 'consonant');
          case 'mid':
            return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'mid');
          case 'high':
            return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'high');
          case 'low':
            return ALL_ITEMS.filter((i) => i.kind === 'consonant' && i.cls === 'low');
          case 'numerals':
            return ALL_ITEMS.filter((i) => i.kind === 'numeral');
          case 'all':
            return ALL_ITEMS;
        }
      })();

      const q: ScriptItem[] = [];
      while (q.length < TOTAL_Q) {
        const batch = shuffle(targetPool);
        if (q.length > 0 && batch.length > 1 && batch[0].id === q[q.length - 1].id) {
          batch.push(batch.shift()!);
        }
        q.push(...batch);
      }
      q.length = TOTAL_Q;

      setQueue(q);
      setQIndex(0);
      setChoices(buildChoices(q[0], targetPool));
      setPickedId(null);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setMissed([]);
      setGifTick((n) => n + 1);
      setScreen('play');

      if (nextMode === 'listen') {
        setTimeout(() => {
          void playItemAudio(q[0], true);
        }, 200);
      }
    },
    [setId, mode, buildChoices, playItemAudio]
  );

  const handlePick = useCallback(
    (choice: ScriptItem) => {
      if (!current || answered) return;
      const ok = choice.id === current.id;
      setPickedId(choice.id);
      setGifTick((n) => n + 1);
      recordQuizAnswer(ok, current.ch);

      if (ok) {
        setScore((s) => s + 1);
        setStreak((st) => {
          const next = st + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
      } else {
        setStreak(0);
        setMissed((prev) => (prev.some((m) => m.id === current.id) ? prev : [...prev, current]));
      }

      if (mode !== 'listen' || !ok) {
        void playItemAudio(current);
      }
    },
    [current, answered, mode, playItemAudio, recordQuizAnswer]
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
    setChoices(buildChoices(nextItem, pool));
    setPickedId(null);
    setGifTick((n) => n + 1);
    if (mode === 'listen') {
      setTimeout(() => {
        void playItemAudio(nextItem, true);
      }, 200);
    }
  }, [answered, qIndex, queue, buildChoices, pool, mode, playItemAudio]);

  // Stop audio on unmount
  useEffect(() => () => stopThaiAudio(), []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (screen === 'start' && e.key === 'Enter') {
        startRound();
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
        if (answered || mode === 'listen') {
          void playItemAudio(current, true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, current, answered, choices, mode, startRound, handlePick, nextQuestion, playItemAudio]);

  const classBadge = (item: ScriptItem) => {
    if (item.kind === 'numeral') {
      return {
        label: t('Thai Numeral', 'Chiffre thaï'),
        style: { background: 'var(--t-badge-bg)', color: 'var(--t-badge-text)' },
      };
    }
    if (item.cls === 'mid') {
      return {
        label: t('Middle class', 'Classe moyenne'),
        style: { background: 'var(--cls-mid-bg)', color: 'var(--cls-mid-fg)' },
      };
    }
    if (item.cls === 'high') {
      return {
        label: t('High class', 'Classe haute'),
        style: { background: 'var(--cls-high-bg)', color: 'var(--cls-high-fg)' },
      };
    }
    return {
      label: t('Low class', 'Classe basse'),
      style: { background: 'var(--cls-low-bg)', color: 'var(--cls-low-fg)' },
    };
  };

  const setOptions: { id: SetId; icon: string; title: string; sub: string }[] = [
    {
      id: 'consonants',
      icon: 'ก ข ค',
      title: t('All 44 Consonants', 'Les 44 Consonnes'),
      sub: t('Full Thai alphabet · high, mid & low classes', 'Alphabet complet · classes haute, moyenne et basse'),
    },
    {
      id: 'mid',
      icon: 'ก จ ด',
      title: t('Middle Class (9)', 'Classe moyenne (9)'),
      sub: t('Start here · ก จ ด ต ฎ ฏ บ ป อ', 'Commencez ici · ก จ ด ต ฎ ฏ บ ป อ'),
    },
    {
      id: 'high',
      icon: 'ข ฉ ถ',
      title: t('High Class (11)', 'Classe haute (11)'),
      sub: t('Aspirated & sibilant letters', 'Consonnes aspirées et sifflantes'),
    },
    {
      id: 'low',
      icon: 'ค ง ช',
      title: t('Low Class (24)', 'Classe basse (24)'),
      sub: t('The largest consonant class', 'La classe la plus nombreuse'),
    },
    {
      id: 'numerals',
      icon: '๑ ๒ ๓',
      title: t('Thai Numerals (10)', 'Chiffres thaïs (10)'),
      sub: t('Digits ๐ (0) through ๙ (9)', 'Chiffres ๐ (0) à ๙ (9)'),
    },
    {
      id: 'all',
      icon: 'ก ๕',
      title: t('Everything (54)', 'Tout mélanger (54)'),
      sub: t('All 44 consonants + 10 Thai numerals', 'Les 44 consonnes + les 10 chiffres thaïs'),
    },
  ];

  const modeOptions: { id: GameMode; label: string }[] = [
    { id: 'script-to-name', label: t('Script → Name', 'Lettre → Nom') },
    { id: 'name-to-script', label: t('Name → Script', 'Nom → Lettre') },
    { id: 'listen', label: t('Listening 🔊', 'Écoute 🔊') },
  ];

  const pct = Math.round((score / TOTAL_Q) * 100);

  return (
    <div>
      {/* Compact Hero */}
      <section
        className="px-4 sm:px-6 py-8 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-gold)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              {t('Interactive Games', 'Jeux interactifs')}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold" style={{ color: 'var(--t-hero-text)' }}>
              {t('Script Recognition Game', 'Jeu des Consonnes & Chiffres')}
            </h1>
            <p className="font-thai text-lg" style={{ color: 'var(--t-gold)' }}>
              เกมพยัญชนะ &nbsp;·&nbsp; {t('44 Consonants & 10 Numerals', '44 Consonnes & 10 Chiffres')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/glyph"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5 hover:bg-white/15 transition-colors"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--t-hero-text)' }}
            >
              <PenTool className="w-3.5 h-3.5" />
              {t('Stroke Studio', 'Studio de tracé')}
            </Link>
            <Link
              to="/games/vowels"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5 hover:bg-white/15 transition-colors"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--t-hero-text)' }}
            >
              {t('Vowel Cards →', 'Cartes Voyelles →')}
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {/* START SCREEN */}
        {screen === 'start' && (
          <div className="space-y-6">
            {/* Mode selector */}
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <h2 className="font-semibold text-sm uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                {t('1. Choose question mode', '1. Choisir le mode de jeu')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {modeOptions.map((m) => {
                  const active = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className="px-4 py-3 rounded-xl border text-sm font-semibold cursor-pointer transition-all"
                      style={
                        active
                          ? { background: 'var(--t-gold)', color: '#141210', borderColor: 'var(--t-gold)' }
                          : { background: 'var(--t-surface-alt)', color: 'var(--t-text)', borderColor: 'var(--t-border)' }
                      }
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Set selector */}
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <h2 className="font-semibold text-sm uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                {t('2. Choose character set', '2. Choisir l’ensemble')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {setOptions.map((opt) => {
                  const selected = setId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSetId(opt.id)}
                      onDoubleClick={() => startRound(opt.id, mode)}
                      className="p-3.5 rounded-xl border text-left flex items-center gap-3.5 cursor-pointer transition-all"
                      style={
                        selected
                          ? { background: 'var(--t-gold-soft)', borderColor: 'var(--t-gold)' }
                          : { background: 'var(--t-surface)', borderColor: 'var(--t-border)' }
                      }
                    >
                      <span
                        className="font-thai text-xl font-semibold w-16 h-12 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'var(--t-surface-alt)', color: 'var(--t-red)' }}
                      >
                        {opt.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm">{opt.title}</div>
                        <div className="text-xs leading-snug mt-0.5" style={{ color: 'var(--t-muted)' }}>
                          {opt.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => startRound(setId, mode)}
              className="w-full py-3.5 px-6 rounded-xl font-semibold text-base shadow-md inline-flex items-center justify-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <span>{t(`Begin ${TOTAL_Q}-Question Round`, `Commencer (${TOTAL_Q} questions)`)}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* PLAY SCREEN */}
        {screen === 'play' && current && (
          <div className="space-y-5">
            {/* Top Bar: Mode switcher + Stats */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex p-1 rounded-xl border gap-1"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                {modeOptions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.id !== mode) {
                        setMode(m.id);
                        startRound(setId, m.id);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                    style={
                      mode === m.id
                        ? { background: 'var(--t-gold)', color: '#141210' }
                        : { color: 'var(--t-muted)' }
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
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
                  {score}/{qIndex + (answered ? 1 : 0)}
                </span>
                <span style={{ color: 'var(--t-muted)' }}>
                  {qIndex + 1}/{TOTAL_Q}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;
                    setSoundOn(next);
                    if (!next) stopThaiAudio();
                  }}
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                  title={soundOn ? t('Sound on', 'Son activé') : t('Sound off', 'Son coupé')}
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopThaiAudio();
                    setScreen('start');
                  }}
                  className="px-2.5 py-1 rounded-lg border cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  {t('Sets', 'Séries')}
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--t-border)' }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${((qIndex + (answered ? 1 : 0)) / TOTAL_Q) * 100}%`, background: 'var(--t-gold)' }}
              />
            </div>

            {/* Prompt Card */}
            <div
              className="relative p-6 sm:p-8 rounded-2xl border text-center flex flex-col items-center justify-center min-h-[220px] shadow-xs"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              {/* Class badge (only shown if consonant class doesn't spoil, or always as helpful hint) */}
              {(() => {
                const badge = classBadge(current);
                return (
                  <span
                    className="absolute top-3.5 left-4 text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                    style={badge.style}
                  >
                    {badge.label}
                  </span>
                );
              })()}

              {mode === 'script-to-name' && (
                <>
                  <div className="font-thai text-8xl sm:text-9xl leading-tight select-none" style={{ color: 'var(--t-text)' }}>
                    {current.ch}
                  </div>
                  <p className="text-sm italic mt-2" style={{ color: 'var(--t-muted)' }}>
                    {current.kind === 'numeral'
                      ? t('Which Thai numeral is this?', 'Quel chiffre thaï est-ce ?')
                      : t('Which consonant is this?', 'Quelle consonne est-ce ?')}
                  </p>
                </>
              )}

              {mode === 'name-to-script' && (
                <>
                  <div className="font-display text-3xl sm:text-4xl font-bold" style={{ color: 'var(--t-text)' }}>
                    {itemName(current)}
                  </div>
                  <div className="text-base mt-1" style={{ color: 'var(--t-red)' }}>
                    “{itemMean(current)}”
                  </div>
                  <button
                    type="button"
                    onClick={() => void playItemAudio(current, true)}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                    style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {speaking ? t('Playing…', 'Lecture…') : t('Hear name', 'Écouter le nom')}
                  </button>
                  <p className="text-sm italic mt-2" style={{ color: 'var(--t-muted)' }}>
                    {t('Pick the matching Thai character', 'Choisissez le caractère thaï correspondant')}
                  </p>
                </>
              )}

              {mode === 'listen' && (
                <>
                  {!answered ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void playItemAudio(current, true)}
                        className="w-24 h-24 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105"
                        style={{
                          background: speaking ? 'var(--t-gold)' : 'var(--t-gold-soft)',
                          color: speaking ? '#141210' : 'var(--t-gold)',
                        }}
                        aria-label={t('Play sound', 'Écouter')}
                      >
                        <Volume2 className="w-10 h-10" />
                      </button>
                      <p className="text-sm italic mt-4" style={{ color: 'var(--t-muted)' }}>
                        {t('Listen and pick the matching Thai character (press S to replay)', 'Écoutez et choisissez le caractère thaï (touche S pour réécouter)')}
                      </p>
                    </>
                  ) : (
                    <div className="font-thai text-8xl leading-tight select-none" style={{ color: 'var(--t-text)' }}>
                      {current.ch}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Feedback + Stroke GIF Hint (shown right after answering, above choices for zero scroll) */}
            {answered && (
              <div
                className="p-4 sm:p-5 rounded-2xl border space-y-4"
                style={{
                  background: 'var(--t-surface)',
                  borderColor: isCorrect ? '#16a34a' : 'var(--t-red)',
                }}
              >
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Stroke GIF hint */}
                  <div
                    className="relative w-28 h-28 rounded-xl border overflow-hidden shrink-0 bg-white flex items-center justify-center"
                    style={{ borderColor: 'var(--t-border)' }}
                  >
                    <img
                      src={`${current.gif}?t=${gifTick}`}
                      alt={`${current.ch} stroke order`}
                      className="w-full h-full object-contain p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setGifTick((n) => n + 1)}
                      className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer hover:bg-black/85"
                      title={t('Replay stroke animation', 'Rejouer le tracé')}
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Answer explanation */}
                  <div className="flex-1 text-center sm:text-left space-y-1.5">
                    <div
                      className="inline-flex items-center gap-1.5 font-semibold text-base"
                      style={{ color: isCorrect ? '#16a34a' : 'var(--t-red)' }}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-5 h-5" />
                          <span>
                            {streak >= 3
                              ? t(`Correct! ${streak} in a row`, `Bravo ! ${streak} d’affilée`)
                              : t('Correct!', 'Bonne réponse !')}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-5 h-5" />
                          <span>{t(`That was ${current.ch}`, `C’était ${current.ch}`)}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <span className="font-thai text-2xl font-bold" style={{ color: 'var(--t-text)' }}>
                        {current.thai}
                      </span>
                      <span className="text-sm font-medium" style={{ color: 'var(--t-muted)' }}>
                        · {itemName(current)} · “{itemMean(current)}”
                      </span>
                      <button
                        type="button"
                        onClick={() => void playItemAudio(current, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer"
                        style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {t('Hear', 'Écouter')}
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed" style={{ color: 'var(--t-muted)' }}>
                      {itemNote(current)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={nextQuestion}
                  className="w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                >
                  <span>
                    {qIndex + 1 >= TOTAL_Q
                      ? t('See results', 'Voir le résultat')
                      : t('Next question', 'Question suivante')}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 4 Choices */}
            <div className="grid grid-cols-2 gap-3">
              {choices.map((ch, idx) => {
                const isTarget = ch.id === current.id;
                const isPicked = pickedId === ch.id;
                let borderColor = 'var(--t-border)';
                let bg = 'var(--t-surface)';
                let opacity = 1;

                if (answered) {
                  if (isTarget) {
                    borderColor = '#16a34a';
                    bg = 'rgba(22, 163, 74, 0.12)';
                  } else if (isPicked) {
                    borderColor = 'var(--t-red)';
                    bg = 'var(--t-red-soft)';
                  } else {
                    opacity = 0.45;
                  }
                }

                const showThaiChoice = mode === 'name-to-script' || mode === 'listen';

                return (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={answered}
                    onClick={() => handlePick(ch)}
                    className="relative p-4 rounded-2xl border text-center cursor-pointer transition-all hover:border-amber-500/70 disabled:cursor-default"
                    style={{ background: bg, borderColor, opacity }}
                  >
                    <span
                      className="hidden sm:inline-block absolute top-2 left-2.5 text-[10px] font-mono"
                      style={{ color: 'var(--t-muted)' }}
                    >
                      {idx + 1}
                    </span>
                    {showThaiChoice ? (
                      <div className="font-thai text-5xl leading-tight py-1">{ch.ch}</div>
                    ) : (
                      <div className="space-y-0.5 py-1">
                        <div className="font-semibold text-base">{itemName(ch)}</div>
                        <div className="text-xs italic" style={{ color: 'var(--t-muted)' }}>
                          {itemMean(ch)}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* RESULTS SCREEN */}
        {screen === 'results' && (
          <div
            className="p-6 sm:p-8 rounded-2xl border text-center space-y-6"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            <div className="font-thai text-6xl" style={{ color: 'var(--t-gold)' }}>
              {pct >= 90 ? 'เก่งมาก' : pct >= 60 ? 'ดีมาก' : 'สู้ๆ'}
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
                {t('Here is how you did this round.', 'Voici votre bilan pour cette manche.')}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-xl border" style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}>
                <div className="text-2xl font-bold tabular-nums">{score}/{TOTAL_Q}</div>
                <div className="text-[11px] uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                  {t('Correct', 'Justes')}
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
              <div className="space-y-2.5 text-left">
                <div className="text-xs font-semibold uppercase tracking-wider text-center" style={{ color: 'var(--t-muted)' }}>
                  {t('Characters to review — tap to hear', 'Caractères à revoir — touchez pour écouter')}
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {missed.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => void playItemAudio(m, true)}
                      className="px-3.5 py-2 rounded-xl border flex flex-col items-center cursor-pointer transition-colors hover:border-amber-500"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <span className="font-thai text-3xl leading-tight">{m.ch}</span>
                      <span className="text-xs font-medium mt-0.5">{itemName(m)}</span>
                      <span className="text-[11px]" style={{ color: 'var(--t-muted)' }}>
                        {itemMean(m)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => startRound(setId, mode)}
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
                {t('Change set / mode', 'Changer de série / mode')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
