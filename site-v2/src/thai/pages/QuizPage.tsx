import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Flame,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { getQuizSources, SENTENCES, VOCAB, type SentenceItem, type VocabItem } from '../lib/vocab';
import { playThaiAudio } from '../lib/audio';

type QuizMode = 'mixed' | 'mc' | 'mc-th' | 'mc-en' | 'fill' | 'listen' | 'flash';

interface Question {
  mode: Exclude<QuizMode, 'mixed'>;
  vocab?: VocabItem;
  sentence?: SentenceItem;
  options: string[];
  answer: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export default function QuizPage() {
  const { t, recordQuizAnswer } = useThai();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSource = searchParams.get('source') || 'all';

  const sources = useMemo(() => getQuizSources(), []);
  const [source, setSource] = useState<string>(() =>
    sources.some((s) => s.toLowerCase() === initialSource.toLowerCase())
      ? sources.find((s) => s.toLowerCase() === initialSource.toLowerCase())!
      : 'all'
  );
  const [mode, setMode] = useState<QuizMode>('mixed');
  const [question, setQuestion] = useState<Question | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);
  const [streak, setStreak] = useState(0);

  const vocabPool = useMemo(() => {
    if (source === 'all') return VOCAB;
    const f = VOCAB.filter((v) => v.source.toLowerCase() === source.toLowerCase());
    return f.length >= 4 ? f : VOCAB;
  }, [source]);

  const sentencePool = useMemo(() => {
    if (source === 'all') return SENTENCES;
    const f = SENTENCES.filter((s) => s.source.toLowerCase() === source.toLowerCase());
    return f.length > 0 ? f : SENTENCES;
  }, [source]);

  const buildQuestion = useCallback(
    (targetMode: QuizMode): Question => {
      const modesList: Exclude<QuizMode, 'mixed'>[] = ['mc', 'mc-th', 'mc-en', 'fill', 'listen', 'flash'];
      const actual: Exclude<QuizMode, 'mixed'> =
        targetMode === 'mixed'
          ? pickRandom(sentencePool.length > 0 ? modesList.slice(0, 5) : ['mc', 'mc-th', 'mc-en', 'listen'])
          : targetMode;

      if (actual === 'fill' && sentencePool.length > 0) {
        const sent = pickRandom(sentencePool);
        const distractors = shuffle(
          VOCAB.filter((v) => v.thai !== sent.target).map((v) => v.thai)
        ).slice(0, 3);
        return {
          mode: 'fill',
          sentence: sent,
          options: shuffle([sent.target, ...distractors]),
          answer: sent.target,
        };
      }

      const item = pickRandom(vocabPool);
      const others = shuffle(vocabPool.filter((v) => v.thai !== item.thai));
      if (actual === 'mc-en') {
        return {
          mode: 'mc-en',
          vocab: item,
          options: shuffle([item.thai, ...others.slice(0, 3).map((v) => v.thai)]),
          answer: item.thai,
        };
      }

      return {
        mode: actual === 'fill' ? 'mc' : actual,
        vocab: item,
        options: shuffle([item.trans, ...others.slice(0, 3).map((v) => v.trans)]),
        answer: item.trans,
      };
    },
    [vocabPool, sentencePool]
  );

  const nextQuestion = useCallback(
    (m: QuizMode = mode) => {
      const q = buildQuestion(m);
      setQuestion(q);
      setSelected(null);
      setFlipped(false);
    },
    [buildQuestion, mode]
  );

  useEffect(() => {
    nextQuestion(mode);
  }, [source, mode, nextQuestion]);

  const handleSourceChange = (val: string) => {
    setSource(val);
    if (val === 'all') {
      searchParams.delete('source');
    } else {
      searchParams.set('source', val);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const handleAnswer = (opt: string) => {
    if (!question || selected !== null) return;
    setSelected(opt);
    const correct = opt === question.answer;
    setTotal((n) => n + 1);
    if (correct) {
      setScore((n) => n + 1);
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
    recordQuizAnswer(correct, question.vocab?.thai || question.sentence?.target);
  };

  const handleFlashResult = (knew: boolean) => {
    if (!question) return;
    setTotal((n) => n + 1);
    if (knew) {
      setScore((n) => n + 1);
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
    recordQuizAnswer(knew, question.vocab?.thai);
    nextQuestion();
  };

  const modeLabels: { id: QuizMode; label: string }[] = [
    { id: 'mixed', label: t('Mixed', 'Mixte') },
    { id: 'mc', label: t('Thai → Meaning', 'Thaï → Sens') },
    { id: 'mc-th', label: t('Script Only', 'Écriture seule') },
    { id: 'mc-en', label: t('Meaning → Thai', 'Sens → Thaï') },
    { id: 'fill', label: t('Fill Sentence', 'Phrase à trou') },
    { id: 'listen', label: t('Listening', 'Écoute') },
    { id: 'flash', label: t('Flashcards', 'Cartes') },
  ];

  const promptAudio = question?.vocab?.thai || question?.sentence?.thai || '';

  return (
    <div>
      {/* Hero */}
      <section
        className="px-4 sm:px-6 py-8 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold" style={{ color: 'var(--t-hero-text)' }}>
              {t('Vocabulary Quiz', 'Quiz de Vocabulaire')}
            </h1>
            <p className="font-thai text-lg mt-1" style={{ color: 'var(--t-gold)' }}>
              แบบทดสอบ &nbsp;·&nbsp; {vocabPool.length} {t('items active', 'mots actifs')}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div
              className="px-3 py-1.5 rounded-xl border tabular-nums font-semibold"
              style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)', color: 'var(--t-hero-text)' }}
            >
              {score} / {total} ({total > 0 ? Math.round((score / total) * 100) : 0}%)
            </div>
            <div
              className="px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1 tabular-nums"
              style={{ background: 'rgba(226,178,59,0.2)', color: 'var(--t-gold)' }}
            >
              <Flame className="w-3.5 h-3.5" /> {streak}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Controls: Lesson Filter + 7 Modes */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="quiz-source" className="text-xs font-semibold" style={{ color: 'var(--t-muted)' }}>
                {t('Lesson pool:', 'Leçon :')}
              </label>
              <select
                id="quiz-source"
                value={source}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="px-3 py-1.5 rounded-xl border text-xs font-medium outline-none"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-text)' }}
              >
                <option value="all">{t('All 17 Lessons', 'Toutes les 17 leçons')}</option>
                {sources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setScore(0);
                setTotal(0);
                setStreak(0);
                nextQuestion();
              }}
              className="px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Reset session', 'Réinitialiser')}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {modeLabels.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors"
                style={
                  mode === m.id
                    ? { background: 'var(--t-gold)', borderColor: 'var(--t-gold)', color: '#141210' }
                    : { background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }
                }
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Question Card */}
        {question && (
          <div
            className="p-6 sm:p-8 rounded-2xl border shadow-sm space-y-6"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--t-muted)' }}>
              <span
                className="px-2.5 py-0.5 rounded-full font-semibold"
                style={{ background: 'var(--t-badge-bg)', color: 'var(--t-badge-text)' }}
              >
                {question.vocab?.source || question.sentence?.source}
              </span>
              <span className="uppercase tracking-wider font-semibold">
                {modeLabels.find((m) => m.id === question.mode)?.label}
              </span>
            </div>

            {/* Prompt Display */}
            <div className="text-center py-3 space-y-3">
              {question.mode === 'listen' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => void playThaiAudio(promptAudio)}
                    className="w-20 h-20 rounded-full mx-auto flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    title={t('Play Thai audio', 'Écouter le thaï')}
                  >
                    <Volume2 className="w-9 h-9" />
                  </button>
                  <p className="text-xs" style={{ color: 'var(--t-muted)' }}>
                    {t('Tap to hear the Thai phrase, then choose its meaning.', 'Appuyez pour écouter puis choisissez la traduction.')}
                  </p>
                  {selected !== null && question.vocab && (
                    <div className="pt-1">
                      <div className="font-thai text-2xl font-bold" style={{ color: 'var(--t-red)' }}>
                        {question.vocab.thai}
                      </div>
                      <div className="text-xs italic" style={{ color: 'var(--t-muted)' }}>
                        {question.vocab.phon}
                      </div>
                    </div>
                  )}
                </div>
              ) : question.mode === 'fill' && question.sentence ? (
                <div className="space-y-2">
                  <div className="font-thai text-2xl sm:text-3xl font-bold leading-relaxed" style={{ color: 'var(--t-red)' }}>
                    {question.sentence.thai.replace(question.sentence.target, ' ______ ')}
                  </div>
                  <div className="text-sm font-medium">{question.sentence.trans}</div>
                  {selected !== null && (
                    <div className="text-xs italic" style={{ color: 'var(--t-muted)' }}>
                      {question.sentence.phon}
                    </div>
                  )}
                </div>
              ) : question.mode === 'mc-en' && question.vocab ? (
                <div className="space-y-2">
                  <div className="font-display text-2xl sm:text-3xl font-bold">
                    {question.vocab.trans}
                  </div>
                  <p className="text-xs" style={{ color: 'var(--t-muted)' }}>
                    {t('Pick the matching Thai script', 'Choisissez le mot thaï correspondant')}
                  </p>
                </div>
              ) : question.vocab ? (
                <div className="space-y-2">
                  <div className="font-thai text-4xl sm:text-5xl font-bold" style={{ color: 'var(--t-red)' }}>
                    {question.vocab.thai}
                  </div>
                  {question.mode !== 'mc-th' && (
                    <div className="text-sm italic" style={{ color: 'var(--t-muted)' }}>
                      {question.vocab.phon}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void playThaiAudio(question.vocab!.thai)}
                    className="mt-1 px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {t('Hear pronunciation', 'Écouter')}
                  </button>
                </div>
              ) : null}
            </div>

            {/* Flashcard Mode vs Multiple Choice */}
            {question.mode === 'flash' && question.vocab ? (
              <div className="space-y-4 text-center">
                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="px-6 py-3 rounded-xl text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
                    style={{ background: 'var(--t-gold)', color: '#141210' }}
                  >
                    <Sparkles className="w-4 h-4" />
                    {t('Reveal answer', 'Voir la réponse')}
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div
                      className="p-4 rounded-xl border"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <div className="text-xl font-bold">{question.vocab.trans}</div>
                      <div className="text-xs italic mt-1" style={{ color: 'var(--t-muted)' }}>
                        {question.vocab.phon}
                      </div>
                    </div>
                    <div className="flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleFlashResult(false)}
                        className="px-5 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer"
                        style={{ borderColor: '#dc2626', color: '#dc2626' }}
                      >
                        {t('Need practice', 'À revoir')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFlashResult(true)}
                        className="px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer bg-emerald-600 text-white"
                      >
                        {t('I knew it!', 'Je savais !')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {question.options.map((opt) => {
                    const isPicked = selected === opt;
                    const isCorrect = opt === question.answer;
                    const showCorrect = selected !== null && isCorrect;
                    const showWrong = isPicked && !isCorrect;
                    const isThaiOpt = question.mode === 'mc-en' || question.mode === 'fill';

                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleAnswer(opt)}
                        disabled={selected !== null}
                        className={`px-4 py-3.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                          selected === null ? 'cursor-pointer hover:border-amber-500/70' : 'cursor-default'
                        }`}
                        style={{
                          background: showCorrect
                            ? 'rgba(22,163,74,0.14)'
                            : showWrong
                            ? 'rgba(220,38,38,0.14)'
                            : 'var(--t-surface-alt)',
                          borderColor: showCorrect
                            ? '#16a34a'
                            : showWrong
                            ? '#dc2626'
                            : 'var(--t-border)',
                        }}
                      >
                        <span className={isThaiOpt ? 'font-thai text-xl font-semibold' : 'text-sm font-medium'}>
                          {opt}
                        </span>
                        {showCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                        {showWrong && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {selected !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => void playThaiAudio(promptAudio)}
                      className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ borderColor: 'var(--t-border)', color: 'var(--t-gold)' }}
                    >
                      <Volume2 className="w-4 h-4" />
                      {t('Replay audio', 'Réécouter')}
                    </button>
                    <button
                      type="button"
                      onClick={() => nextQuestion()}
                      className="px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer shadow-sm"
                      style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    >
                      {t('Next question →', 'Question suivante →')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
