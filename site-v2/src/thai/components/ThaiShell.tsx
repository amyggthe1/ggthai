import { Link, NavLink, useLocation } from 'react-router-dom';
import { BookOpen, Gamepad2, Moon, PenTool, Search, Sun, Target, Type } from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import SearchModal from './SearchModal';
import type { ReactNode } from 'react';

export default function ThaiShell({ children }: { children: ReactNode }) {
  const { lang, setLang, t, colorMode, toggleColorMode, setSearchOpen } = useThai();
  const location = useLocation();

  const navItems = [
    { to: '/lessons', label: t('Lessons', 'Leçons'), icon: BookOpen },
    { to: '/quiz', label: t('Quiz', 'Quiz'), icon: Target },
    { to: '/glyph', label: t('Strokes', 'Ecriture'), icon: PenTool },
    { to: '/vowels', label: t('Vowels', 'Voyelles'), icon: Type },
    { to: '/games/alphabet', label: t('Games', 'Jeux'), icon: Gamepad2, matchPrefix: '/games' },
  ];

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{ background: 'var(--t-bg)', color: 'var(--t-text)' }}
    >
      {/* Sticky T1 Siam Editorial Navbar */}
      <header
        className="sticky top-0 z-40 backdrop-blur border-b"
        style={{ background: 'var(--t-nav-bg)', borderColor: 'var(--t-border)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand + Custom Thai House Home Button */}
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <span
              className="w-10 h-10 rounded-full flex items-center justify-center shadow-xs border transition-transform group-hover:scale-105"
              style={{ background: '#2d2a4a', borderColor: '#47436b' }}
              title={t('Home — หน้าแรก', 'Accueil — หน้าแรก')}
            >
              <img
                src="./thai/icons/home-icon.png"
                alt="Home"
                className="w-7 h-7 object-contain"
              />
            </span>
            <div className="flex items-center gap-2">
              <img
                src="./thai/icons/icon-192.png"
                alt="Thai Elephant"
                className="w-7 h-7 rounded-lg hidden sm:block"
              />
              <div>
                <div className="font-display font-bold text-base leading-tight tracking-tight">
                  {t('Thai Language', 'Langue Thaïe')}
                </div>
                <div className="font-thai text-xs font-semibold" style={{ color: 'var(--t-red)' }}>
                  เรียนภาษาไทย
                </div>
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isPrefixActive = item.matchPrefix
                ? location.pathname.startsWith(item.matchPrefix)
                : false;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `px-3 py-1.5 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
                      isActive || isPrefixActive ? 'font-semibold' : 'opacity-80 hover:opacity-100'
                    }`
                  }
                  style={({ isActive }) =>
                    isActive || isPrefixActive
                      ? { background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }
                      : { color: 'var(--t-text)' }
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right Controls: Search + EN/FR + Light/Dark */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs cursor-pointer transition-colors hover:border-amber-500/60"
              style={{
                background: 'var(--t-surface)',
                borderColor: 'var(--t-border)',
                color: 'var(--t-muted)',
              }}
              title={t('Search vocabulary (Ctrl+K)', 'Rechercher du vocabulaire (Ctrl+K)')}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{t('Search…', 'Chercher…')}</span>
              <kbd
                className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] rounded border"
                style={{ borderColor: 'var(--t-border)', background: 'var(--t-surface-alt)' }}
              >
                Ctrl K
              </kbd>
            </button>

            <div
              className="flex items-center p-0.5 rounded-full border text-xs font-semibold"
              style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
                style={
                  lang === 'en'
                    ? { background: 'var(--t-gold)', color: '#141210' }
                    : { color: 'var(--t-muted)' }
                }
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('fr')}
                className="px-2.5 py-1 rounded-full transition-all cursor-pointer"
                style={
                  lang === 'fr'
                    ? { background: 'var(--t-gold)', color: '#141210' }
                    : { color: 'var(--t-muted)' }
                }
              >
                FR
              </button>
            </div>

            <button
              type="button"
              onClick={toggleColorMode}
              className="w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer transition-colors hover:border-amber-500/60"
              style={{
                background: 'var(--t-surface)',
                borderColor: 'var(--t-border)',
                color: 'var(--t-text)',
              }}
              aria-label={t('Toggle dark mode', 'Changer le thème')}
            >
              {colorMode === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Bottom-of-Header Nav Bar */}
        <div
          className="md:hidden border-t px-3 py-1.5 flex items-center justify-around gap-1 overflow-x-auto"
          style={{ borderColor: 'var(--t-border)' }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isPrefixActive = item.matchPrefix
              ? location.pathname.startsWith(item.matchPrefix)
              : false;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className="px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0"
                style={({ isActive }) =>
                  isActive || isPrefixActive
                    ? { background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }
                    : { color: 'var(--t-muted)' }
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* T1 Siam Editorial Footer */}
      <footer
        className="mt-14 py-7 px-4 text-center text-xs tracking-wide border-t"
        style={{
          background: '#171614',
          color: '#A69C8E',
          borderColor: 'var(--t-gold)',
        }}
      >
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span style={{ color: '#E2B23B' }} className="font-semibold">
            {t('Thai Language Studio', 'Studio Langue Thaïe')}
          </span>
          <span>·</span>
          <span>{t('17 bilingual lessons', '17 leçons bilingues')}</span>
          <span>·</span>
          <span>{t('44 consonants · 32 vowels · 4 games', '44 consonnes · 32 voyelles · 4 jeux')}</span>
          <span>·</span>
          <a
            href="./bourse.html"
            className="hover:underline transition-colors"
            style={{ color: '#8A8177' }}
            title="Bourse"
          >
            GG
          </a>
        </div>
      </footer>

      <SearchModal />
    </div>
  );
}
