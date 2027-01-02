import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Search, Target } from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { LESSONS, VOCAB } from '../lib/vocab';

export default function LessonsIndexPage() {
  const { lang, t, progress } = useThai();
  const [filter, setFilter] = useState('');

  const filtered = LESSONS.filter((l) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      l.titleEn.toLowerCase().includes(q) ||
      l.titleFr.toLowerCase().includes(q) ||
      l.thai.includes(q) ||
      l.descEn.toLowerCase().includes(q) ||
      l.descFr.toLowerCase().includes(q) ||
      l.num.includes(q)
    );
  });

  return (
    <div>
      {/* Header Banner */}
      <section
        className="px-4 sm:px-6 py-10 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2">
            <h1
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight"
              style={{ color: 'var(--t-hero-text)' }}
            >
              {t('Thai Lesson Index', 'Index des Leçons')}
            </h1>
            <p className="font-thai text-lg" style={{ color: 'var(--t-gold)' }}>
              บทเรียน &nbsp;·&nbsp; bòt riian
            </p>
            <p className="text-sm max-w-xl" style={{ color: 'var(--t-hero-sub)' }}>
              {t(
                'Browse all 17 structured lessons with click-to-hear Thai audio, or jump straight into a lesson-filtered quiz.',
                'Parcourez les 17 leçons structurées avec audio thaï au clic, ou lancez directement un quiz ciblé par leçon.'
              )}
            </p>
          </div>
          <Link
            to="/quiz"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md inline-flex items-center gap-2 self-start md:self-auto"
            style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
          >
            <Target className="w-4 h-4" />
            {t('Take the full quiz', 'Lancer le quiz complet')}
          </Link>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border w-full sm:w-80"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            <Search className="w-4 h-4" style={{ color: 'var(--t-muted)' }} />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('Filter 17 lessons…', 'Filtrer les 17 leçons…')}
              className="w-full bg-transparent outline-none text-sm"
              style={{ color: 'var(--t-text)' }}
            />
          </div>
          <div className="text-xs font-medium" style={{ color: 'var(--t-muted)' }}>
            {progress.studiedLessons.length} / {LESSONS.length} {t('completed', 'étudiées')}
          </div>
        </div>

        {/* Lessons Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((lesson) => {
            const studied = progress.studiedLessons.includes(lesson.id);
            const wordCount = VOCAB.filter(
              (v) => v.source.toLowerCase() === lesson.quizSource.toLowerCase()
            ).length;

            return (
              <Link
                key={lesson.id}
                to={`/lessons/${lesson.id}`}
                className="group p-5 rounded-2xl border flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{
                  background: 'var(--t-surface)',
                  borderColor: studied ? 'var(--t-gold)' : 'var(--t-border)',
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{lesson.icon}</span>
                      <span
                        className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-md"
                        style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                      >
                        #{lesson.num}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {studied && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      )}
                      {lesson.hasNativeFr && lesson.hasNativeEn && (
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                          style={{ background: 'var(--t-badge-bg)', color: 'var(--t-badge-text)' }}
                        >
                          EN·FR
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold text-base">
                      {lang === 'fr' ? lesson.titleFr : lesson.titleEn}
                    </h3>
                    <div className="font-thai text-sm font-semibold" style={{ color: 'var(--t-red)' }}>
                      {lesson.thai}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: 'var(--t-muted)' }}>
                    {lang === 'fr' ? lesson.descFr : lesson.descEn}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t text-xs" style={{ borderColor: 'var(--t-border)' }}>
                  <span style={{ color: 'var(--t-muted)' }}>
                    {wordCount > 0 ? `${wordCount} ${t('quiz items', 'mots quiz')}` : t('Grammar & drills', 'Grammaire & exercices')}
                  </span>
                  <span
                    className="font-display italic font-semibold inline-flex items-center gap-1 group-hover:gap-2 transition-all"
                    style={{ color: 'var(--t-gold)' }}
                  >
                    {t('Open', 'Ouvrir')} <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
