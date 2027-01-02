import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Volume2, Waves } from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import vowelsChartRaw from '../data/vowels-chart.json';
import vowelGameRaw from '../data/vowel-game.json';
import { playThaiAudio } from '../lib/audio';

type ChartVowel = [string, string, 's' | 'l', string];
const CHART_VOWELS = vowelsChartRaw as ChartVowel[];
const VOWEL_MP3_MAP = new Map<string, string>(
  (vowelGameRaw as { f: string; audio: string }[])
    .filter((v) => v.audio)
    .map((v) => [v.f, v.audio])
);

export default function VowelChartPage() {
  const { t } = useThai();
  const [filter, setFilter] = useState<'all' | 's' | 'l'>('all');
  const [playing, setPlaying] = useState<string | null>(null);

  const visible = CHART_VOWELS.filter(([, , len]) => filter === 'all' || len === filter);

  const playVowel = async (form: string, example: string) => {
    setPlaying(form);
    const mp3 = VOWEL_MP3_MAP.get(form);
    await playThaiAudio(example, { mp3Url: mp3 });
    setPlaying((cur) => (cur === form ? null : cur));
  };

  return (
    <div>
      <section
        className="px-4 sm:px-6 py-9 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl sm:text-5xl font-bold" style={{ color: 'var(--t-hero-text)' }}>
              {t('Thai Vowel Chart', 'Tableau des Voyelles Thaïes')}
            </h1>
            <p className="font-thai text-xl" style={{ color: 'var(--t-gold)' }}>
              สระในภาษาไทย &nbsp;·&nbsp; 32 {t('forms', 'formes')}
            </p>
            <p className="text-sm max-w-xl" style={{ color: 'var(--t-hero-sub)' }}>
              {t(
                'Short and long Thai vowels color-coded with romanisation and examples using ก. Click any card to hear it.',
                'Voyelles courtes et longues repérées par couleur, avec phonétique et exemples sur ก. Cliquez sur une carte pour écouter.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/games/vowels"
              className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <Gamepad2 className="w-4 h-4" />
              {t('Vowel Card Game', 'Jeu de Cartes')}
            </Link>
            <Link
              to="/games/vowel-river"
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5"
              style={{ background: 'rgba(255,255,255,0.1)', color: 'var(--t-hero-text)' }}
            >
              <Waves className="w-4 h-4" />
              {t('Vowel River', 'Rivière des Voyelles')}
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl border gap-1" style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}>
            {(
              [
                ['all', t('All 32', 'Toutes (32)')],
                ['s', t('Short vowels', 'Courtes')],
                ['l', t('Long vowels', 'Longues')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                style={
                  filter === val
                    ? { background: 'var(--t-gold)', color: '#141210' }
                    : { color: 'var(--t-muted)' }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--t-muted)' }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              {t('Short', 'Courte')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600" />
              {t('Long', 'Longue')}
            </span>
          </div>
        </div>

        {/* 32 Vowel Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {visible.map(([form, rom, len, example]) => {
            const isShort = len === 's';
            const isPlaying = playing === form;
            return (
              <button
                key={form}
                type="button"
                onClick={() => void playVowel(form, example)}
                className="p-4 rounded-2xl border text-left flex flex-col justify-between gap-2 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md"
                style={{
                  background: 'var(--t-surface)',
                  borderRightColor: isPlaying ? 'var(--t-gold)' : 'var(--t-border)',
                  borderBottomColor: isPlaying ? 'var(--t-gold)' : 'var(--t-border)',
                  borderLeftColor: isPlaying ? 'var(--t-gold)' : 'var(--t-border)',
                  borderTopWidth: '4px',
                  borderTopColor: isShort ? '#c0392b' : '#1a7a6e',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{
                      background: isShort ? 'rgba(192,57,43,0.12)' : 'rgba(26,122,110,0.12)',
                      color: isShort ? 'var(--t-red)' : '#1a7a6e',
                    }}
                  >
                    {isShort ? t('Short', 'Courte') : t('Long', 'Longue')}
                  </span>
                  <Volume2
                    className="w-4 h-4"
                    style={{ color: isPlaying ? 'var(--t-gold)' : 'var(--t-muted)' }}
                  />
                </div>

                <div className="text-center py-2">
                  <div className="font-thai text-3xl font-bold" style={{ color: 'var(--t-red)' }}>
                    {form}
                  </div>
                  <div className="text-sm font-semibold mt-1">{rom}</div>
                </div>

                <div
                  className="pt-2 border-t flex items-center justify-between text-xs"
                  style={{ borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  <span>{t('Ex:', 'Ex :')}</span>
                  <span className="font-thai text-base font-semibold" style={{ color: 'var(--t-text)' }}>
                    {example}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
