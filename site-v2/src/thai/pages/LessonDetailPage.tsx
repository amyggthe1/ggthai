import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Target,
  Volume2,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { findLessonById, LESSONS, type LessonBlock } from '../lib/vocab';
import { playThaiAudio } from '../lib/audio';

export default function LessonDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { lang, t, progress, toggleLessonStudied } = useThai();
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  const lesson = id ? findLessonById(id) : undefined;
  if (!lesson) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">{t('Lesson not found', 'Leçon introuvable')}</h1>
        <Link
          to="/lessons"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
        >
          <ArrowLeft className="w-4 h-4" /> {t('Back to all lessons', 'Retour aux leçons')}
        </Link>
      </div>
    );
  }

  const idx = LESSONS.findIndex((l) => l.id === lesson.id);
  const prevLesson = idx > 0 ? LESSONS[idx - 1] : null;
  const nextLesson = idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null;
  const studied = progress.studiedLessons.includes(lesson.id);
  const blocks = lang === 'fr' ? lesson.contentFr : lesson.contentEn;

  const speak = async (text: string, key: string) => {
    if (!text) return;
    setPlayingKey(key);
    await playThaiAudio(text);
    setPlayingKey((cur) => (cur === key ? null : cur));
  };

  return (
    <div>
      {/* Lesson Hero */}
      <section
        className="px-4 sm:px-6 py-9 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-5xl mx-auto space-y-4">
          <Link
            to="/lessons"
            className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
            style={{ color: 'var(--t-hero-sub)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('All 17 lessons', 'Toutes les 17 leçons')}
          </Link>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{lesson.icon}</span>
                <span
                  className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                  style={{ background: 'rgba(226,178,59,0.2)', color: 'var(--t-gold)' }}
                >
                  {t('Lesson', 'Leçon')} {lesson.num}
                </span>
              </div>
              <h1
                className="font-display text-3xl sm:text-5xl font-bold tracking-tight"
                style={{ color: 'var(--t-hero-text)' }}
              >
                {lang === 'fr' ? lesson.titleFr : lesson.titleEn}
              </h1>
              <p className="font-thai text-xl" style={{ color: 'var(--t-gold)' }}>
                {lesson.thai}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => toggleLessonStudied(lesson.id)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                style={
                  studied
                    ? { background: '#166534', borderColor: '#22c55e', color: '#fff' }
                    : { background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.2)', color: 'var(--t-hero-text)' }
                }
              >
                {studied ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                {studied ? t('Studied', 'Étudiée') : t('Mark as studied', 'Marquer comme étudiée')}
              </button>

              <Link
                to={`/quiz?source=${encodeURIComponent(lesson.quizSource)}`}
                className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
              >
                <Target className="w-4 h-4" />
                {t('Quiz this lesson', 'Quiz de cette leçon')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bilingual note when lesson is single-language original */}
      {((lang === 'fr' && !lesson.hasNativeFr) || (lang === 'en' && !lesson.hasNativeEn)) && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5">
          <div
            className="px-4 py-2.5 rounded-xl border text-xs"
            style={{
              background: 'var(--t-badge-bg)',
              borderColor: 'var(--t-gold)',
              color: 'var(--t-badge-text)',
            }}
          >
            {lang === 'fr'
              ? 'Les notes détaillées de cette fiche sont issues du cours original en anglais (tous les mots thaïs disposent de l’audio interactif).'
              : 'Detailed notes for this lesson come from the original French/bilingual sheet (all Thai phrases include interactive audio).'}
          </div>
        </div>
      )}

      {/* Lesson Blocks */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {blocks.map((block, bIdx) => (
          <BlockView
            key={`${lesson.id}-${bIdx}`}
            block={block}
            blockIdx={bIdx}
            playingKey={playingKey}
            onSpeak={speak}
          />
        ))}

        {/* Bottom Navigation */}
        <div
          className="pt-8 mt-8 border-t flex flex-wrap items-center justify-between gap-4"
          style={{ borderColor: 'var(--t-border)' }}
        >
          {prevLesson ? (
            <Link
              to={`/lessons/${prevLesson.id}`}
              className="px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 hover:border-amber-500/60"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>
                #{prevLesson.num} {lang === 'fr' ? prevLesson.titleFr : prevLesson.titleEn}
              </span>
            </Link>
          ) : (
            <div />
          )}

          {nextLesson && (
            <Link
              to={`/lessons/${nextLesson.id}`}
              className="px-4 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 hover:border-amber-500/60"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <span>
                #{nextLesson.num} {lang === 'fr' ? nextLesson.titleFr : nextLesson.titleEn}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function BlockView({
  block,
  blockIdx,
  playingKey,
  onSpeak,
}: {
  block: LessonBlock;
  blockIdx: number;
  playingKey: string | null;
  onSpeak: (text: string, key: string) => void;
}) {
  if (block.type === 'heading') {
    return (
      <h2
        className="font-display italic text-xl sm:text-2xl pt-4 pb-2 border-b-2"
        style={{ color: 'var(--t-slate)', borderColor: 'var(--t-gold)' }}
      >
        {block.text}
      </h2>
    );
  }

  if (block.type === 'subheading') {
    return (
      <h3 className="font-semibold text-base pt-2" style={{ color: 'var(--t-slate)' }}>
        {block.text}
      </h3>
    );
  }

  if (block.type === 'prose') {
    return (
      <p className="text-sm sm:text-base leading-relaxed max-w-4xl" style={{ color: 'var(--t-text)' }}>
        {block.text}
      </p>
    );
  }

  if (block.type === 'image' && block.src) {
    return (
      <div
        className="p-4 rounded-2xl border flex justify-center"
        style={{ background: '#fff', borderColor: 'var(--t-border)' }}
      >
        <img
          src={block.src}
          alt={block.alt || 'Lesson illustration'}
          className="max-w-full max-h-[520px] object-contain rounded-lg"
        />
      </div>
    );
  }

  if (block.type === 'table' && block.rows) {
    return (
      <div
        className="rounded-2xl border overflow-hidden shadow-xs"
        style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            {block.headers && block.headers.length > 0 && (
              <thead>
                <tr style={{ background: '#243547', color: '#F9E04B' }}>
                  {block.headers.map((h, i) => (
                    <th
                      key={i}
                      className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-3 w-12" aria-label="Audio" />
                </tr>
              </thead>
            )}
            <tbody className="divide-y" style={{ borderColor: 'var(--t-border)' }}>
              {block.rows.map((row, rIdx) => {
                const key = `t-${blockIdx}-${rIdx}`;
                const isPlaying = playingKey === key;
                return (
                  <tr
                    key={rIdx}
                    className="transition-colors hover:bg-amber-500/5"
                    style={{ borderColor: 'var(--t-border)' }}
                  >
                    {row.cells.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-3 align-middle">
                        <div className="flex items-center gap-2">
                          {cell.swatch && (
                            <span
                              className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                              style={{ background: cell.swatch }}
                            />
                          )}
                          <span
                            className={cell.hasThai ? 'font-thai text-base font-semibold' : ''}
                            style={cell.hasThai ? { color: 'var(--t-red)' } : undefined}
                          >
                            {cell.text}
                          </span>
                        </div>
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right">
                      {row.say && (
                        <button
                          type="button"
                          onClick={() => onSpeak(row.say, key)}
                          className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                          style={{
                            background: isPlaying ? 'var(--t-gold)' : 'var(--t-gold-soft)',
                            color: isPlaying ? '#141210' : 'var(--t-gold)',
                          }}
                          title="Play pronunciation"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === 'plateButtons' && block.items) {
    return (
      <div className="flex flex-wrap gap-2">
        {block.items.map((item, i) => {
          const key = `p-${blockIdx}-${i}`;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSpeak(item.say || item.label || '', key)}
              className="px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:border-amber-500/60"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--t-gold)' }} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (block.type === 'callout' || block.type === 'dialogue' || block.type === 'exercise') {
    const accent =
      block.type === 'dialogue'
        ? '#1a7a6e'
        : block.type === 'exercise'
        ? 'var(--t-red)'
        : 'var(--t-gold)';
    return (
      <div
        className="p-5 rounded-2xl border-l-4 border space-y-2.5 shadow-xs"
        style={{
          background: 'var(--t-surface)',
          borderTopColor: 'var(--t-border)',
          borderRightColor: 'var(--t-border)',
          borderBottomColor: 'var(--t-border)',
          borderLeftColor: accent,
        }}
      >
        {block.title && <h4 className="font-semibold text-sm">{block.title}</h4>}
        <div className="space-y-2">
          {block.lines?.map((line, i) => {
            const key = `c-${blockIdx}-${i}`;
            return (
              <div key={i} className="flex items-start justify-between gap-3 text-sm leading-relaxed">
                <span className={line.hasThai ? 'font-thai' : ''}>{line.text}</span>
                {line.hasThai && (
                  <button
                    type="button"
                    onClick={() => onSpeak(line.text, key)}
                    className="w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center cursor-pointer"
                    style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                    title="Play audio"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (block.type === 'list' && block.items) {
    return (
      <ul className="list-disc pl-6 space-y-1.5 text-sm">
        {block.items.map((item, i) => (
          <li key={i} className={item.hasThai ? 'font-thai' : ''}>
            {item.text}
          </li>
        ))}
      </ul>
    );
  }

  return null;
}
