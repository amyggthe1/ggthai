import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eraser,
  Eye,
  EyeOff,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import { CONSONANTS, GLYPH_REF, NUMERALS, type ConsonantData, type NumeralData } from '../lib/vocab';
import { playThaiAudio } from '../lib/audio';

type GlyphTab = 'consonants' | 'numerals' | 'vowels' | 'tones';
type ClassFilter = 'all' | 'mid' | 'high' | 'low';

interface StrokePath {
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

export default function GlyphPage() {
  const { lang, t, progress, recordGlyphPracticed } = useThai();
  const [tab, setTab] = useState<GlyphTab>('consonants');
  const [classFilter, setClassFilter] = useState<ClassFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(CONSONANTS[0].id);
  const [gifTick, setGifTick] = useState(0);
  const [showPoster, setShowPoster] = useState(true);

  // Tracing Canvas State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showOutline, setShowOutline] = useState(true);
  const [showGuides, setShowGuides] = useState(true);
  const [penColor, setPenColor] = useState('#B83227');
  const [penWidth, setPenWidth] = useState(8);
  const [strokes, setStrokes] = useState<StrokePath[]>([]);
  const drawingRef = useRef<StrokePath | null>(null);

  const activeList: (ConsonantData | NumeralData)[] =
    tab === 'numerals'
      ? NUMERALS
      : CONSONANTS.filter((c) => classFilter === 'all' || c.cls === classFilter);

  const selected: ConsonantData | NumeralData =
    (tab === 'numerals'
      ? NUMERALS.find((n) => n.id === selectedId) || NUMERALS[0]
      : CONSONANTS.find((c) => c.id === selectedId) || CONSONANTS[0]);

  const isConsonant = (item: ConsonantData | NumeralData): item is ConsonantData => 'cls' in item;

  // Redraw canvas whenever strokes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of strokes) {
      if (s.points.length === 0) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    }
  }, [strokes]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    const next: StrokePath = { points: [pt], color: penColor, width: penWidth };
    drawingRef.current = next;
    setStrokes((prev) => [...prev, next]);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getPoint(e);
    drawingRef.current.points.push(pt);
    setStrokes((prev) => [...prev.slice(0, -1), { ...drawingRef.current! }]);
  };

  const onPointerUp = () => {
    if (drawingRef.current && drawingRef.current.points.length > 4) {
      recordGlyphPracticed(selected.id);
    }
    drawingRef.current = null;
  };

  const selectGlyph = (item: ConsonantData | NumeralData) => {
    setSelectedId(item.id);
    setStrokes([]);
    setShowPoster(true);
    setGifTick((n) => n + 1);
  };

  const classStyle = (cls: 'mid' | 'high' | 'low') => {
    if (cls === 'mid') return { background: 'var(--cls-mid-bg)', color: 'var(--cls-mid-fg)' };
    if (cls === 'high') return { background: 'var(--cls-high-bg)', color: 'var(--cls-high-fg)' };
    return { background: 'var(--cls-low-bg)', color: 'var(--cls-low-fg)' };
  };

  const classLabel = (cls: 'mid' | 'high' | 'low') => {
    if (cls === 'mid') return t('Mid class', 'Classe moyenne');
    if (cls === 'high') return t('High class', 'Classe haute');
    return t('Low class', 'Classe basse');
  };

  const refData = lang === 'fr' ? GLYPH_REF.fr : GLYPH_REF.en;

  return (
    <div>
      {/* Hero */}
      <section
        className="px-4 sm:px-6 py-8 border-b-4"
        style={{ background: 'var(--t-hero-bg)', borderColor: 'var(--t-gold)' }}
      >
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl sm:text-5xl font-bold" style={{ color: 'var(--t-hero-text)' }}>
              {t('Stroke Practice & Script Studio', 'Entraînement au tracé')}
            </h1>
            <p className="font-thai text-lg" style={{ color: 'var(--t-gold)' }}>
              การเขียนพยัญชนะ &nbsp;·&nbsp; 44 {t('consonants', 'consonnes')} &amp; 10 {t('numerals', 'chiffres')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/games/alphabet"
              className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <Gamepad2 className="w-4 h-4" />
              {t('Alphabet Game', "Jeu de l'alphabet")}
            </Link>
            <Link
              to="/games/vowels"
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-white/20 inline-flex items-center gap-1.5"
              style={{ background: 'rgba(255,255,255,0.1)', color: 'var(--t-hero-text)' }}
            >
              <Gamepad2 className="w-4 h-4" />
              {t('Vowel Game', 'Jeu des voyelles')}
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Main 4 Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap p-1 rounded-xl border gap-1"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            {(
              [
                ['consonants', t('Consonants (44)', 'Consonnes (44)')],
                ['numerals', t('Numerals (๐–๙)', 'Chiffres (๐–๙)')],
                ['vowels', t('Vowels Reference', 'Voyelles')],
                ['tones', t('Tone Marks', 'Tons')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === 'numerals') selectGlyph(NUMERALS[0]);
                  if (id === 'consonants') selectGlyph(CONSONANTS[0]);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                style={
                  tab === id
                    ? { background: 'var(--t-gold)', color: '#141210' }
                    : { color: 'var(--t-muted)' }
                }
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'consonants' && (
            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  ['all', t('All', 'Les 44')],
                  ['mid', t('Mid', 'Consonnes Moyennes')],
                  ['high', t('High', 'Consonnes Hautes')],
                  ['low', t('Low', 'Consonnes Basses')],
                ] as const
              ).map(([c, label]) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setClassFilter(c)}
                  className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                  style={
                    classFilter === c
                      ? { background: 'var(--t-slate)', borderColor: 'var(--t-slate)', color: '#fff' }
                      : { background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Consonants / Numerals Interactive Studio */}
        {(tab === 'consonants' || tab === 'numerals') && (
          <div className="space-y-6">
            {/* Active Stroke Studio Card */}
            <div
              className="p-5 sm:p-6 rounded-2xl border shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              {/* Left: Metadata + Animated Stroke GIF */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-thai text-4xl font-bold" style={{ color: 'var(--t-red)' }}>
                        {selected.ch}
                      </span>
                      <div>
                        <div className="font-thai text-lg font-semibold">{selected.thai}</div>
                        <div className="text-sm font-medium" style={{ color: 'var(--t-muted)' }}>
                          {lang === 'fr' ? selected.nameFr : selected.nameEn} ·{' '}
                          <span>{lang === 'fr' ? selected.meanFr : selected.meanEn}</span>
                        </div>
                      </div>
                    </div>
                    {isConsonant(selected) && (
                      <span
                        className="inline-block mt-2 text-xs font-bold px-2.5 py-0.5 rounded-full"
                        style={classStyle(selected.cls)}
                      >
                        {classLabel(selected.cls)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void playThaiAudio(selected.thai, {
                        mp3Url: isConsonant(selected) ? selected.audio : undefined,
                      })
                    }
                    className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-xs transition-transform active:scale-95"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    title={t('Play recorded pronunciation', 'Prononciation')}
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>

                {/* Stroke Animation Stage */}
                <div className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col items-center justify-center gap-3">
                  <img
                    key={`${selected.id}-${gifTick}-${showPoster}`}
                    src={showPoster ? selected.png : `${selected.gif}?t=${gifTick}`}
                    alt={`${selected.ch} stroke order`}
                    className="w-48 h-48 sm:w-56 sm:h-56 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (showPoster) {
                        setShowPoster(false);
                        setGifTick((n) => n + 1);
                      } else {
                        setShowPoster(true);
                      }
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer bg-neutral-900 text-white hover:bg-neutral-800 transition-colors"
                    aria-pressed={!showPoster}
                  >
                    {showPoster ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{t('Play animation', "Lancer l'animation")}</span>
                        <Pause className="w-3 h-3 opacity-45" />
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>{t('Pause animation', 'Pause')}</span>
                        <Play className="w-3 h-3 opacity-45" />
                      </>
                    )}
                  </button>
                </div>

                {(lang === 'fr' ? selected.strokeNoteFr : selected.strokeNoteEn) && (
                  <p
                    className="text-xs leading-relaxed p-3 rounded-xl border"
                    style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                  >
                    {lang === 'fr' ? selected.strokeNoteFr : selected.strokeNoteEn}
                  </p>
                )}
              </div>

              {/* Right: Live HTML5 Tracing Canvas */}
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                    {t('Interactive Tracing Pad (Mouse or Touch)', 'Canevas de tracé (Souris ou Tactile)')}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowOutline((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        background: showOutline ? 'var(--t-gold-soft)' : 'var(--t-surface-alt)',
                        borderColor: showOutline ? 'var(--t-gold)' : 'var(--t-border)',
                        color: showOutline ? 'var(--t-gold)' : 'var(--t-muted)',
                      }}
                    >
                      {showOutline ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {t('Shadow', 'Modèle')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGuides((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer"
                      style={{
                        background: showGuides ? 'var(--t-gold-soft)' : 'var(--t-surface-alt)',
                        borderColor: showGuides ? 'var(--t-gold)' : 'var(--t-border)',
                        color: showGuides ? 'var(--t-gold)' : 'var(--t-muted)',
                      }}
                    >
                      {t('Guides', 'Lignes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrokes((s) => s.slice(0, -1))}
                      disabled={strokes.length === 0}
                      className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
                      style={{ borderColor: 'var(--t-border)' }}
                      title={t('Undo stroke', 'Annuler')}
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrokes([])}
                      disabled={strokes.length === 0}
                      className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-40"
                      style={{ borderColor: 'var(--t-border)' }}
                      title={t('Clear pad', 'Effacer')}
                    >
                      <Eraser className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Canvas Container */}
                <div className="relative rounded-2xl bg-white border-2 border-dashed border-neutral-300 aspect-square max-h-[380px] w-full mx-auto overflow-hidden touch-none select-none">
                  {showGuides && (
                    <div className="pointer-events-none absolute inset-0">
                      <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-amber-400/50" />
                      <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-amber-400/50" />
                      <div className="absolute inset-x-6 top-[22%] border-t border-neutral-200" />
                      <div className="absolute inset-x-6 bottom-[22%] border-t border-neutral-200" />
                    </div>
                  )}
                  {showOutline && (
                    <img
                      src={selected.out}
                      alt=""
                      className="pointer-events-none absolute inset-0 w-full h-full object-contain p-8 opacity-35"
                    />
                  )}
                  <canvas
                    ref={canvasRef}
                    width={420}
                    height={420}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerLeave={onPointerUp}
                    className="relative z-10 w-full h-full cursor-crosshair"
                  />
                </div>

                {/* Pen Color & Width */}
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span style={{ color: 'var(--t-muted)' }}>{t('Ink:', 'Encre :')}</span>
                    {['#B83227', '#171614', '#1E3A6E', '#1E6B43'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setPenColor(hex)}
                        className="w-6 h-6 rounded-full cursor-pointer border-2"
                        style={{
                          background: hex,
                          borderColor: penColor === hex ? '#C89214' : 'transparent',
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span style={{ color: 'var(--t-muted)' }}>{t('Size:', 'Taille :')}</span>
                    <input
                      type="range"
                      min={4}
                      max={18}
                      value={penWidth}
                      onChange={(e) => setPenWidth(Number(e.target.value))}
                      className="w-24 accent-amber-600"
                    />
                    <button
                      type="button"
                      onClick={() => setStrokes([])}
                      className="ml-2 inline-flex items-center gap-1 font-semibold cursor-pointer"
                      style={{ color: 'var(--t-red)' }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t('Clear', 'Effacer')}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Tile Grid Selector */}
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-11 gap-2">
              {activeList.map((item) => {
                const isSel = item.id === selected.id;
                const practiced = progress.practicedGlyphs.includes(item.id);
                const tileColors = isConsonant(item)
                  ? classStyle(item.cls)
                  : { background: 'var(--t-surface)', color: 'var(--t-text)' };

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectGlyph(item)}
                    className="relative p-2.5 rounded-xl border text-center cursor-pointer transition-all hover:-translate-y-0.5"
                    style={{
                      background: tileColors.background,
                      borderColor: isSel ? 'var(--t-gold)' : 'var(--t-border)',
                      boxShadow: isSel ? '0 0 0 2px var(--t-gold)' : undefined,
                    }}
                  >
                    {practiced && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 absolute top-1 right-1" />
                    )}
                    <div className="font-thai text-2xl font-bold leading-tight" style={{ color: tileColors.color }}>
                      {item.ch}
                    </div>
                    <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--t-muted)' }}>
                      {(lang === 'fr' ? item.nameFr : item.nameEn).split(' ')[0]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Vowels Reference Tab */}
        {tab === 'vowels' && (
          <div className="space-y-6">
            {refData.vowels.map(([groupTitle, rows]) => (
              <div
                key={groupTitle}
                className="rounded-2xl border overflow-hidden"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                <div
                  className="px-4 py-3 font-display italic font-semibold border-b"
                  style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)', color: 'var(--t-slate)' }}
                >
                  {groupTitle}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <tbody className="divide-y" style={{ borderColor: 'var(--t-border)' }}>
                      {rows.map((r, i) => (
                        <tr key={i} style={{ borderColor: 'var(--t-border)' }}>
                          <td className="px-4 py-2.5 font-thai text-xl font-bold" style={{ color: 'var(--t-red)' }}>
                            {r[0]}
                          </td>
                          <td className="px-4 py-2.5 font-thai font-medium">{r[1]}</td>
                          <td className="px-4 py-2.5 italic" style={{ color: 'var(--t-muted)' }}>{r[2]}</td>
                          <td className="px-4 py-2.5 font-semibold">{r[3]}</td>
                          <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--t-muted)' }}>{r[4]}</td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void playThaiAudio(r[1], { mp3Url: r[5] || undefined })}
                              className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                              style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tone Marks Tab */}
        {tab === 'tones' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {refData.tones.map((tone, i) => (
              <div
                key={i}
                className="p-5 rounded-2xl border flex items-center gap-4"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center font-thai text-4xl font-bold shrink-0"
                  style={{ background: 'var(--t-surface-alt)', color: 'var(--t-red)' }}
                >
                  {tone[0]}
                </div>
                <div className="space-y-0.5">
                  <div className="font-thai text-base font-bold">{tone[1]}</div>
                  <div className="text-xs italic" style={{ color: 'var(--t-muted)' }}>{tone[2]}</div>
                  <div className="text-sm font-medium mt-1">{tone[3]}</div>
                  {tone[4] && (
                    <div className="text-xs" style={{ color: 'var(--t-muted)' }}>{tone[4]}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
