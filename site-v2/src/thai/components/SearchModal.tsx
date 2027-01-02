import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Search, Volume2, X } from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { CONSONANTS, findLessonBySource, LESSONS, VOCAB } from '../lib/vocab';
import { playThaiAudio } from '../lib/audio';

export default function SearchModal() {
  const { searchOpen, setSearchOpen, lang, t } = useThai();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        lessons: LESSONS.slice(0, 5),
        consonants: CONSONANTS.slice(0, 6),
        vocab: VOCAB.slice(0, 8),
      };
    }

    const lessons = LESSONS.filter(
      (l) =>
        l.titleEn.toLowerCase().includes(q) ||
        l.titleFr.toLowerCase().includes(q) ||
        l.thai.includes(q) ||
        l.descEn.toLowerCase().includes(q) ||
        l.descFr.toLowerCase().includes(q)
    ).slice(0, 6);

    const consonants = CONSONANTS.filter(
      (c) =>
        c.ch.includes(q) ||
        c.thai.includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.nameFr.toLowerCase().includes(q) ||
        c.meanEn.toLowerCase().includes(q) ||
        c.meanFr.toLowerCase().includes(q)
    ).slice(0, 8);

    const vocab = VOCAB.filter(
      (v) =>
        v.thai.includes(q) ||
        v.phon.toLowerCase().includes(q) ||
        v.trans.toLowerCase().includes(q) ||
        v.source.toLowerCase().includes(q)
    ).slice(0, 24);

    return { lessons, consonants, vocab };
  }, [query]);

  if (!searchOpen) return null;

  const go = (to: string) => {
    setSearchOpen(false);
    navigate(to);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/55 backdrop-blur-xs"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div
          className="flex items-center gap-3 px-4 py-3.5 border-b"
          style={{ borderColor: 'var(--t-border)' }}
        >
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--t-gold)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              'Search Thai script, romanisation, English/French words, or lessons…',
              'Chercher en thaï, phonétique, français/anglais ou leçons…'
            )}
            className="w-full bg-transparent outline-none text-sm"
            style={{ color: 'var(--t-text)' }}
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="p-1 rounded-lg cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5">
          {results.lessons.length > 0 && (
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider mb-2"
                style={{ color: 'var(--t-muted)' }}
              >
                {t('Lessons', 'Leçons')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {results.lessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => go(`/lessons/${lesson.id}`)}
                    className="p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors hover:border-amber-500/60"
                    style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {lesson.icon} #{lesson.num} {lang === 'fr' ? lesson.titleFr : lesson.titleEn}
                      </div>
                      <div className="font-thai text-xs" style={{ color: 'var(--t-red)' }}>
                        {lesson.thai}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.consonants.length > 0 && (
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider mb-2"
                style={{ color: 'var(--t-muted)' }}
              >
                {t('Consonants', 'Consonnes')}
              </div>
              <div className="flex flex-wrap gap-2">
                {results.consonants.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void playThaiAudio(c.thai, { mp3Url: c.audio })}
                    className="px-3 py-1.5 rounded-xl border inline-flex items-center gap-2 text-xs cursor-pointer transition-colors hover:border-amber-500/60"
                    style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                  >
                    <span className="font-thai text-lg font-bold" style={{ color: 'var(--t-red)' }}>
                      {c.ch}
                    </span>
                    <span className="font-medium">{lang === 'fr' ? c.nameFr : c.nameEn}</span>
                    <span style={{ color: 'var(--t-muted)' }}>
                      ({lang === 'fr' ? c.meanFr : c.meanEn})
                    </span>
                    <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--t-gold)' }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div
              className="text-[11px] font-bold uppercase tracking-wider mb-2"
              style={{ color: 'var(--t-muted)' }}
            >
              {t('Vocabulary', 'Vocabulaire')} ({results.vocab.length})
            </div>
            {results.vocab.length === 0 ? (
              <div className="text-sm py-4 text-center" style={{ color: 'var(--t-muted)' }}>
                {t('No matching words found.', 'Aucun mot trouvé.')}
              </div>
            ) : (
              <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--t-border)' }}>
                {results.vocab.map((item, idx) => {
                  const srcLesson = findLessonBySource(item.source);
                  return (
                    <div
                      key={`${item.thai}-${idx}`}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      style={{ borderColor: 'var(--t-border)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-thai text-base font-semibold" style={{ color: 'var(--t-red)' }}>
                            {item.thai}
                          </span>
                          <span className="text-xs italic" style={{ color: 'var(--t-muted)' }}>
                            {item.phon}
                          </span>
                        </div>
                        <div className="text-sm">{item.trans}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {srcLesson && (
                          <button
                            type="button"
                            onClick={() => go(`/lessons/${srcLesson.id}`)}
                            className="hidden sm:inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border cursor-pointer"
                            style={{ borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                          >
                            <BookOpen className="w-3 h-3" />
                            {item.source}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void playThaiAudio(item.thai)}
                          className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                          style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                          title={t('Listen', 'Écouter')}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
