import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Flame,
  Gamepad2,
  PenTool,
  Search,
  Sparkles,
  Target,
  Type,
  UtensilsCrossed,
  Waves,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { CONSONANTS, LESSONS, VOCAB } from '../lib/vocab';

export default function HomePage() {
  const { lang, t, progress, setSearchOpen } = useThai();

  const lessonPct = Math.round((progress.studiedLessons.length / LESSONS.length) * 100);
  const vocabPct = Math.round((progress.masteredWords.length / Math.max(1, VOCAB.length)) * 100);
  const glyphPct = Math.round((progress.practicedGlyphs.length / CONSONANTS.length) * 100);

  return (
    <div>
      {/* T1 Siam Editorial Hero */}
      <section
        className="px-4 sm:px-6 py-11 sm:py-14 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full"
              style={{ background: 'rgba(255,255,255,0.10)', color: 'var(--t-gold)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t(
                '17 Bilingual Lessons · 44 Consonants · 32 Vowels · 4 Games',
                '17 Leçons Bilingues · 44 Consonnes · 32 Voyelles · 4 Jeux'
              )}
            </span>

            <h1
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]"
              style={{ color: 'var(--t-hero-text)' }}
            >
              {t('Read, Hear & Write Thai', 'Lire, Écouter & Écrire le Thaï')}
            </h1>

            <p className="font-thai text-xl sm:text-2xl" style={{ color: 'var(--t-gold)' }}>
              เรียนภาษาไทย &nbsp;·&nbsp; riian phaasǎa thai
            </p>

            <p
              className="text-sm sm:text-base leading-relaxed max-w-xl"
              style={{ color: 'var(--t-hero-sub)' }}
            >
              {t(
                'All your lesson notes, neural Thai pronunciation audio, 7-mode vocabulary quiz, animated stroke tracing, and interactive games — unified in one place.',
                'Toutes vos fiches de cours, prononciation thaïe naturelle, quiz de vocabulaire à 7 modes, tracé animé des lettres et jeux interactifs — réunis au même endroit.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/lessons"
                className="px-5 py-2.5 rounded-xl text-sm font-semibold shadow-md inline-flex items-center gap-2 transition-transform hover:-translate-y-0.5"
                style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
              >
                <BookOpen className="w-4 h-4" />
                {t('Browse 17 Lessons', 'Parcourir les 17 leçons')}
              </Link>
              <Link
                to="/quiz"
                className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/20 inline-flex items-center gap-2 hover:bg-white/15 transition-colors"
                style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--t-hero-text)' }}
              >
                <Target className="w-4 h-4" />
                {t('Take Vocabulary Quiz', 'Lancer le Quiz')}
              </Link>
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium border border-white/15 inline-flex items-center gap-2 hover:bg-white/15 transition-colors cursor-pointer"
                style={{ color: 'var(--t-hero-sub)' }}
              >
                <Search className="w-4 h-4" />
                {t('Search words', 'Chercher un mot')}
              </button>
            </div>
          </div>

          {/* Unified Study Progress Panel */}
          <div
            className="p-5 rounded-2xl border backdrop-blur w-full lg:w-80 shrink-0 space-y-3.5"
            style={{
              background: 'rgba(255,255,255,0.06)',
              borderColor: 'rgba(255,255,255,0.16)',
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-xs uppercase tracking-wider font-semibold"
                style={{ color: 'var(--t-hero-sub)' }}
              >
                {t('Unified Study Progress', 'Progression globale')}
              </span>
              <span
                className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'rgba(226,178,59,0.2)', color: 'var(--t-gold)' }}
              >
                <Flame className="w-3.5 h-3.5" />
                {progress.streakDays}d
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between mb-1" style={{ color: 'var(--t-hero-text)' }}>
                  <span>{t('Lessons studied', 'Leçons étudiées')}</span>
                  <span className="tabular-nums font-semibold">
                    {progress.studiedLessons.length} / {LESSONS.length}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${lessonPct}%`, background: 'var(--t-gold)' }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1" style={{ color: 'var(--t-hero-text)' }}>
                  <span>{t('Vocabulary mastered', 'Vocabulaire maîtrisé')}</span>
                  <span className="tabular-nums font-semibold">
                    {progress.masteredWords.length} / {VOCAB.length}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${vocabPct}%`, background: '#E07A5F' }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1" style={{ color: 'var(--t-hero-text)' }}>
                  <span>{t('Consonants practiced', 'Consonnes tracées')}</span>
                  <span className="tabular-nums font-semibold">
                    {progress.practicedGlyphs.length} / {CONSONANTS.length}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${glyphPct}%`, background: '#52B788' }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Content Sections */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        {/* Section 1: Start Here */}
        <section>
          <SectionHeading title={t('Start here', 'Commencer ici')} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
            <HubCard
              to="/lessons"
              highlight
              icon={<BookOpen className="w-6 h-6" />}
              title={t('All 17 Lessons', 'Les 17 Leçons')}
              thai="บทเรียน"
              desc={t(
                'Structured vocabulary, grammar notes, dialogues, anatomy plates, and audio for every topic.',
                'Vocabulaire structuré, notes de grammaire, dialogues, planches illustrées et audio pour chaque thème.'
              )}
              cta={t('Browse lessons', 'Parcourir les leçons')}
            />
            <HubCard
              to="/quiz"
              icon={<Target className="w-6 h-6" />}
              title={t('Vocabulary Quiz', 'Quiz de Vocabulaire')}
              thai="แบบทดสอบ"
              desc={t(
                `${VOCAB.length} words & sentences across 7 interactive modes, filterable by lesson.`,
                `${VOCAB.length} mots et phrases sur 7 modes interactifs, filtrables par leçon.`
              )}
              cta={t('Take the quiz', 'Faire le quiz')}
            />
            <HubCard
              to="/vowels"
              icon={<Type className="w-6 h-6" />}
              title={t('32-Vowel Chart', 'Tableau des 32 Voyelles')}
              thai="สระในภาษาไทย"
              desc={t(
                'Short vs. long vowels side-by-side with ก examples, romanisation, and click-to-hear audio.',
                'Voyelles courtes et longues côte à côte avec exemples en ก, phonétique et audio au clic.'
              )}
              cta={t('Open chart', 'Ouvrir le tableau')}
            />
          </div>
        </section>

        {/* Section 2: Script & Handwriting */}
        <section>
          <SectionHeading title={t('Script & Handwriting', 'Écriture & Calligraphie')} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
            <HubCard
              to="/glyph"
              icon={<PenTool className="w-6 h-6" />}
              title={t('Stroke Practice & Tracing', 'Ecriture & Entraînement')}
              thai="การเขียนพยัญชนะ"
              desc={t(
                'Animated stroke order for all 44 consonants & 10 Thai numerals, live tracing canvas, real voice recordings, plus vowel & tone reference tabs.',
                'Ordre des traits animé pour les 44 consonnes et 10 chiffres thaïs, canevas de tracé, enregistrements vocaux réels, plus onglets voyelles et tons.'
              )}
              cta={t('Open stroke studio', 'Ouvrir le studio de tracé')}
            />
            <HubCard
              to="/games/alphabet"
              icon={<Gamepad2 className="w-6 h-6" />}
              title={t('Script Recognition Game', 'Jeu des Consonnes & Chiffres')}
              thai="เกมพยัญชนะ"
              desc={t(
                'Drill all 44 consonants and 10 Thai numerals across 3 fast-paced question modes with audio and stroke hints.',
                'Entraînez-vous sur les 44 consonnes et 10 chiffres thaïs avec 3 modes de questions, audio et aides de tracé.'
              )}
              cta={t('Play game', 'Jouer')}
            />
          </div>
        </section>

        {/* Section 3: Learn While Having Fun */}
        <section>
          <SectionHeading
            title={
              lang === 'fr'
                ? "Apprendre en s'amusant · Jeux interactifs"
                : 'Learn while having fun · Interactive Games'
            }
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
            <HubCard
              to="/games/vowels"
              icon={<Sparkles className="w-6 h-6" />}
              title={t('Vowel Card Game', 'Jeu des Voyelles (Cartes)')}
              thai="การ์ดสระ"
              desc={t(
                'Three sets (18 simple, 10 diphthongs & special, all 32) and four modes including real-audio listening.',
                'Trois ensembles (18 simples, 10 diphtongues, toutes les 32) et quatre modes dont écoute réelle.'
              )}
              cta={t('Play cards', 'Jouer aux cartes')}
            />
            <HubCard
              to="/games/vowel-river"
              icon={<Waves className="w-6 h-6" />}
              title={t('Thai Vowel River', 'La Rivière des Voyelles')}
              thai="เกมสระ"
              desc={t(
                'Steer the cat’s boat across 7 stops and 37 vowel forms: read, spell, build, and listen.',
                'Guidez la pirogue du chat sur 7 escales et 37 voyelles : lisez, épelez, construisez et écoutez.'
              )}
              cta={t('Sail the river', 'Naviguer')}
            />
            <HubCard
              to="/games/food-stall"
              icon={<UtensilsCrossed className="w-6 h-6" />}
              title={t('Thai Food Stall', 'Au Marché (Stand Thaï)')}
              thai="ร้านอาหาร"
              desc={t(
                'Run a Bangkok street stall across 6 districts & 77 words: read Thai orders, type tickets with a Thai keyboard, and earn stall upgrades.',
                'Tenez un stand à Bangkok sur 6 quartiers et 77 mots : lisez les commandes en thaï, tapez les tickets et décorez votre stand.'
              )}
              cta={t('Open stall', 'Ouvrir le stand')}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <h2
      className="font-display italic text-2xl pb-2.5 border-b-2"
      style={{ color: 'var(--t-slate)', borderColor: 'var(--t-gold)' }}
    >
      {title}
    </h2>
  );
}

function HubCard({
  to,
  icon,
  title,
  thai,
  desc,
  cta,
  highlight = false,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  thai: string;
  desc: string;
  cta: string;
  highlight?: boolean;
}) {
  return (
    <Link
      to={to}
      className="group p-5 rounded-2xl border flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5 hover:shadow-lg"
      style={{
        background: highlight
          ? 'linear-gradient(135deg, var(--t-surface) 0%, var(--t-surface-alt) 100%)'
          : 'var(--t-surface)',
        borderColor: highlight ? 'var(--t-gold)' : 'var(--t-border)',
      }}
    >
      <div className="space-y-2">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center"
          style={{
            background: highlight ? 'var(--t-red-soft)' : 'var(--t-gold-soft)',
            color: highlight ? 'var(--t-red)' : 'var(--t-gold)',
          }}
        >
          {icon}
        </div>
        <div className="pt-1">
          <h3 className="font-semibold text-base leading-snug">{title}</h3>
          <div className="font-thai text-sm font-semibold mt-0.5" style={{ color: 'var(--t-red)' }}>
            {thai}
          </div>
        </div>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--t-muted)' }}>
          {desc}
        </p>
      </div>
      <div
        className="font-display italic text-sm font-semibold inline-flex items-center gap-1.5 group-hover:gap-2.5 transition-all"
        style={{ color: highlight ? 'var(--t-red)' : 'var(--t-gold)' }}
      >
        <span>{cta}</span>
        <ArrowRight className="w-4 h-4" />
      </div>
    </Link>
  );
}
