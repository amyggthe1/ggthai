import { useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import {
  BOURSE_THEMES,
  THAI_THEMES,
  type BourseThemeId,
  type ColorMode,
  type ThaiThemeId,
} from './design-picker/themes';
import ThaiPreview from './design-picker/ThaiPreview';
import BoursePreview from './design-picker/BoursePreview';

export default function App() {
  const [activeSite, setActiveSite] = useState<'thai' | 'bourse'>('thai');
  const [thaiId, setThaiId] = useState<ThaiThemeId>('siam-editorial');
  const [bourseId, setBourseId] = useState<BourseThemeId>('geneva-bank');
  const [thaiMode, setThaiMode] = useState<ColorMode>('light');
  const [bourseMode, setBourseMode] = useState<ColorMode>('light');

  const thaiTheme = THAI_THEMES.find((t) => t.id === thaiId) ?? THAI_THEMES[0];
  const bourseTheme = BOURSE_THEMES.find((t) => t.id === bourseId) ?? BOURSE_THEMES[0];

  const currentMode = activeSite === 'thai' ? thaiMode : bourseMode;
  const toggleMode = () => {
    if (activeSite === 'thai') {
      setThaiMode((m) => (m === 'light' ? 'dark' : 'light'));
    } else {
      setBourseMode((m) => (m === 'light' ? 'dark' : 'light'));
    }
  };

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-900">
      {/* Studio Picker Header */}
      <div className="sticky top-0 z-50 bg-neutral-950 text-white border-b border-neutral-800 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center">
              <Palette className="w-4 h-4 text-neutral-950" />
            </div>
            <div>
              <h1 className="font-semibold text-sm leading-tight">
                Antigravity Rebuild — Live Design Picker
              </h1>
              <p className="text-[11px] text-neutral-400">
                Click through 3 interactive themes for each site · Test EN/FR, audio, dark mode &amp; charts
              </p>
            </div>
          </div>

          {/* Site Switcher */}
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-neutral-900 p-1 border border-neutral-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveSite('thai')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  activeSite === 'thai'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                🇹🇭 Thai Language ({thaiTheme.code})
              </button>
              <button
                type="button"
                onClick={() => setActiveSite('bourse')}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  activeSite === 'bourse'
                    ? 'bg-white text-neutral-950 shadow-xs'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                📈 Bourse Dashboard ({bourseTheme.code})
              </button>
            </div>

            <button
              type="button"
              onClick={toggleMode}
              className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-600 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              title="Toggle Light / Dark preview"
            >
              {currentMode === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Theme Selector Cards */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-12 space-y-5">
        {activeSite === 'thai' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {THAI_THEMES.map((t) => {
              const selected = t.id === thaiId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThaiId(t.id)}
                  className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer bg-white ${
                    selected
                      ? 'border-neutral-900 shadow-md ring-2 ring-neutral-900/10'
                      : 'border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-neutral-900 text-white">
                        {t.code}
                      </span>
                      <span className="font-bold text-sm">{t.name}</span>
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-amber-700 mt-1">{t.tagline}</div>
                  <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">{t.description}</p>
                  <div className="flex items-center gap-1.5 mt-3">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-5 h-5 rounded-full border border-neutral-300"
                        style={{ background: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {BOURSE_THEMES.map((t) => {
              const selected = t.id === bourseId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setBourseId(t.id);
                    setBourseMode(t.defaultMode);
                  }}
                  className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer bg-white ${
                    selected
                      ? 'border-neutral-900 shadow-md ring-2 ring-neutral-900/10'
                      : 'border-neutral-200 hover:border-neutral-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-neutral-900 text-white">
                        {t.code}
                      </span>
                      <span className="font-bold text-sm">{t.name}</span>
                    </div>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-medium text-sky-700 mt-1">{t.tagline}</div>
                  <p className="text-xs text-neutral-600 mt-1.5 leading-relaxed">{t.description}</p>
                  <div className="flex items-center gap-1.5 mt-3">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-5 h-5 rounded-full border border-neutral-300"
                        style={{ background: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Live Interactive Canvas */}
        <div>
          {activeSite === 'thai' ? (
            <ThaiPreview theme={thaiTheme} mode={thaiMode} />
          ) : (
            <BoursePreview theme={bourseTheme} mode={bourseMode} />
          )}
        </div>

        {/* Summary Footer */}
        <div className="bg-white border border-neutral-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-600">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Current Thai pick:{' '}
              <strong className="text-neutral-900">
                {thaiTheme.code} · {thaiTheme.name}
              </strong>
            </span>
            <span>
              Current Bourse pick:{' '}
              <strong className="text-neutral-900">
                {bourseTheme.code} · {bourseTheme.name}
              </strong>
            </span>
          </div>
          <span className="text-neutral-500">
            Tell Antigravity your winning pair (e.g. “T1 + B2”) or mix &amp; match tweaks!
          </span>
        </div>
      </div>
    </div>
  );
}
