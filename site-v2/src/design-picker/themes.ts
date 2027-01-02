export type ThaiThemeId = 'siam-editorial' | 'lanna-botanical' | 'bangkok-neon';
export type BourseThemeId = 'geneva-bank' | 'obsidian-quant' | 'nordic-ledger';
export type ColorMode = 'light' | 'dark';

export interface ThaiThemeSpec {
  id: ThaiThemeId;
  code: string;
  name: string;
  tagline: string;
  description: string;
  fontDisplay: string;
  fontBody: string;
  swatches: string[];
  radius: string;
  light: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    heroBg: string;
    heroText: string;
    heroSub: string;
    heroBorder: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    accentSoft: string;
    thaiColor: string;
    ctaBg: string;
    ctaText: string;
    navBg: string;
    badgeBg: string;
    badgeText: string;
  };
  dark: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    heroBg: string;
    heroText: string;
    heroSub: string;
    heroBorder: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    accentSoft: string;
    thaiColor: string;
    ctaBg: string;
    ctaText: string;
    navBg: string;
    badgeBg: string;
    badgeText: string;
  };
}

export interface BourseThemeSpec {
  id: BourseThemeId;
  code: string;
  name: string;
  tagline: string;
  description: string;
  defaultMode: ColorMode;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  swatches: string[];
  radius: string;
  light: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    headerBg: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    accentSoft: string;
    chartPrice: string;
    chartTrend: string;
    chartBand1: string;
    chartBand2: string;
    chartMa: string;
    chartGrid: string;
    tier4Bg: string;
    tier4Text: string;
    tier3Bg: string;
    tier3Text: string;
    tier2Bg: string;
    tier2Text: string;
    tier1Bg: string;
    tier1Text: string;
  };
  dark: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    headerBg: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    accentSoft: string;
    chartPrice: string;
    chartTrend: string;
    chartBand1: string;
    chartBand2: string;
    chartMa: string;
    chartGrid: string;
    tier4Bg: string;
    tier4Text: string;
    tier3Bg: string;
    tier3Text: string;
    tier2Bg: string;
    tier2Text: string;
    tier1Bg: string;
    tier1Text: string;
  };
}

export const THAI_THEMES: ThaiThemeSpec[] = [
  {
    id: 'siam-editorial',
    code: 'T1',
    name: 'Siam Editorial',
    tagline: 'Elevated Heritage (Refined Evolution)',
    description:
      'Preserves your warm parchment, temple gold, lacquer charcoal, and vermilion Thai red — upgraded with sharper editorial typography, tactile cards, and a rich warm-lacquer dark mode.',
    fontDisplay: "'Playfair Display', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
    swatches: ['#171614', '#C89214', '#B83227', '#FBF6EE'],
    radius: '14px',
    light: {
      bg: '#FBF6EE',
      surface: '#FFFFFF',
      surfaceAlt: '#F5ECDC',
      heroBg: 'linear-gradient(135deg, #171614 0%, #26221C 100%)',
      heroText: '#FFFDF8',
      heroSub: '#D6CCBC',
      heroBorder: '#C89214',
      text: '#1C1917',
      muted: '#696057',
      border: '#E7DEC9',
      accent: '#C89214',
      accentSoft: 'rgba(200, 146, 20, 0.13)',
      thaiColor: '#B83227',
      ctaBg: '#B83227',
      ctaText: '#FFFFFF',
      navBg: 'rgba(251, 246, 238, 0.92)',
      badgeBg: '#FDF3D7',
      badgeText: '#8A6106',
    },
    dark: {
      bg: '#141210',
      surface: '#1D1A17',
      surfaceAlt: '#26221D',
      heroBg: 'linear-gradient(135deg, #0D0C0A 0%, #1E1913 100%)',
      heroText: '#FBF6EE',
      heroSub: '#B8AEA0',
      heroBorder: '#D4A012',
      text: '#F3EDE3',
      muted: '#A69C8E',
      border: '#312B24',
      accent: '#E2B23B',
      accentSoft: 'rgba(226, 178, 59, 0.15)',
      thaiColor: '#F07167',
      ctaBg: '#D4A012',
      ctaText: '#141210',
      navBg: 'rgba(20, 18, 16, 0.92)',
      badgeBg: 'rgba(226, 178, 59, 0.16)',
      badgeText: '#F2C962',
    },
  },
  {
    id: 'lanna-botanical',
    code: 'T2',
    name: 'Lanna Botanical',
    tagline: 'Calm Modern Studio',
    description:
      'Airy Chiang Mai craft aesthetic with warm ivory paper, celadon jade accents, and soft terracotta highlights. Engineered for distraction-free reading and long study sessions.',
    fontDisplay: "'Fraunces', Georgia, serif",
    fontBody: "'Inter', system-ui, sans-serif",
    swatches: ['#1F6F5B', '#C65D3B', '#F7F7F3', '#24302C'],
    radius: '18px',
    light: {
      bg: '#F7F7F3',
      surface: '#FFFFFF',
      surfaceAlt: '#EEF2EE',
      heroBg: 'linear-gradient(135deg, #164E40 0%, #1F6F5B 65%, #277E68 100%)',
      heroText: '#FAFDFB',
      heroSub: '#CCE5DC',
      heroBorder: '#D4A373',
      text: '#1C2623',
      muted: '#5E6E68',
      border: '#E0E5DF',
      accent: '#1F6F5B',
      accentSoft: 'rgba(31, 111, 91, 0.11)',
      thaiColor: '#C65D3B',
      ctaBg: '#1F6F5B',
      ctaText: '#FFFFFF',
      navBg: 'rgba(247, 247, 243, 0.92)',
      badgeBg: '#E4F1EC',
      badgeText: '#155747',
    },
    dark: {
      bg: '#0F1614',
      surface: '#16201D',
      surfaceAlt: '#1D2B27',
      heroBg: 'linear-gradient(135deg, #0D2922 0%, #164236 100%)',
      heroText: '#F2F7F5',
      heroSub: '#A7C7BC',
      heroBorder: '#4FB396',
      text: '#ECF3F0',
      muted: '#94ABA3',
      border: '#243631',
      accent: '#4FB396',
      accentSoft: 'rgba(79, 179, 150, 0.14)',
      thaiColor: '#F29472',
      ctaBg: '#4FB396',
      ctaText: '#0D1916',
      navBg: 'rgba(15, 22, 20, 0.92)',
      badgeBg: 'rgba(79, 179, 150, 0.16)',
      badgeText: '#7AD3B9',
    },
  },
  {
    id: 'bangkok-neon',
    code: 'T3',
    name: 'Bangkok Studio',
    tagline: 'Vibrant Interactive App',
    description:
      'Snappy, modern language-app energy: crisp porcelain surfaces, royal Thai indigo, saffron gold, and lotus coral. Makes the 4 games, quizzes, and streaks feel tactile and alive.',
    fontDisplay: "'Space Grotesk', system-ui, sans-serif",
    fontBody: "'DM Sans', system-ui, sans-serif",
    swatches: ['#28306E', '#E11D48', '#F59E0B', '#FAFAFC'],
    radius: '16px',
    light: {
      bg: '#F6F7FB',
      surface: '#FFFFFF',
      surfaceAlt: '#EEF0FA',
      heroBg: 'linear-gradient(135deg, #1E2356 0%, #2D388A 60%, #4338CA 100%)',
      heroText: '#FFFFFF',
      heroSub: '#C7D2FE',
      heroBorder: '#F59E0B',
      text: '#14172E',
      muted: '#5D6383',
      border: '#E2E6F3',
      accent: '#3730A3',
      accentSoft: 'rgba(55, 48, 163, 0.10)',
      thaiColor: '#E11D48',
      ctaBg: '#E11D48',
      ctaText: '#FFFFFF',
      navBg: 'rgba(246, 247, 251, 0.92)',
      badgeBg: '#FEF3C7',
      badgeText: '#B45309',
    },
    dark: {
      bg: '#0C0E1D',
      surface: '#14172D',
      surfaceAlt: '#1D2140',
      heroBg: 'linear-gradient(135deg, #121536 0%, #252B6B 65%, #3B2878 100%)',
      heroText: '#F8FAFC',
      heroSub: '#B8C4F5',
      heroBorder: '#FBBF24',
      text: '#EEF1FF',
      muted: '#9AA2C9',
      border: '#272C52',
      accent: '#818CF8',
      accentSoft: 'rgba(129, 140, 248, 0.16)',
      thaiColor: '#FB7185',
      ctaBg: '#F43F5E',
      ctaText: '#FFFFFF',
      navBg: 'rgba(12, 14, 29, 0.92)',
      badgeBg: 'rgba(251, 191, 36, 0.16)',
      badgeText: '#FCD34D',
    },
  },
];

export const BOURSE_THEMES: BourseThemeSpec[] = [
  {
    id: 'geneva-bank',
    code: 'B1',
    name: 'Geneva Private Bank',
    tagline: 'Institutional Editorial Finance',
    description:
      'Calm, authoritative European wealth-management aesthetic (Hiboo / Financial Times spirit). Crisp IBM Plex serif & tabular mono numerals, hairline grids, and restrained tier pills.',
    defaultMode: 'light',
    fontDisplay: "'IBM Plex Serif', Georgia, serif",
    fontBody: "'IBM Plex Sans', system-ui, sans-serif",
    fontMono: "'IBM Plex Mono', monospace",
    swatches: ['#14243B', '#0F766E', '#B45309', '#F8F9FA'],
    radius: '10px',
    light: {
      bg: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceAlt: '#F0F2F5',
      headerBg: '#14243B',
      text: '#111827',
      muted: '#5B6472',
      border: '#DFE3EA',
      accent: '#14243B',
      accentSoft: 'rgba(20, 36, 59, 0.08)',
      chartPrice: '#14243B',
      chartTrend: '#0F766E',
      chartBand1: 'rgba(15, 118, 110, 0.55)',
      chartBand2: 'rgba(180, 83, 9, 0.45)',
      chartMa: '#D97706',
      chartGrid: 'rgba(17, 24, 39, 0.07)',
      tier4Bg: '#DCFCE7',
      tier4Text: '#166534',
      tier3Bg: '#E0F2FE',
      tier3Text: '#075985',
      tier2Bg: '#FEF3C7',
      tier2Text: '#92400E',
      tier1Bg: '#FEE2E2',
      tier1Text: '#991B1B',
    },
    dark: {
      bg: '#0C1118',
      surface: '#131A24',
      surfaceAlt: '#1A2330',
      headerBg: '#090D13',
      text: '#E6ECF5',
      muted: '#8A96A8',
      border: '#243042',
      accent: '#5EEAD4',
      accentSoft: 'rgba(94, 234, 212, 0.12)',
      chartPrice: '#E6ECF5',
      chartTrend: '#2DD4BF',
      chartBand1: 'rgba(45, 212, 191, 0.55)',
      chartBand2: 'rgba(251, 191, 36, 0.45)',
      chartMa: '#F59E0B',
      chartGrid: 'rgba(230, 236, 245, 0.08)',
      tier4Bg: 'rgba(22, 163, 74, 0.2)',
      tier4Text: '#86EFAC',
      tier3Bg: 'rgba(14, 165, 233, 0.2)',
      tier3Text: '#7DD3FC',
      tier2Bg: 'rgba(245, 158, 11, 0.2)',
      tier2Text: '#FCD34D',
      tier1Bg: 'rgba(239, 68, 68, 0.2)',
      tier1Text: '#FCA5A5',
    },
  },
  {
    id: 'obsidian-quant',
    code: 'B2',
    name: 'Obsidian Quant',
    tagline: 'Dark-First Precision Terminal',
    description:
      'High-contrast quant workstation inspired by Koyfin & TradingView. Razor-sharp dark surfaces, electric cyan & emerald signals, JetBrains Mono figures, and dense scan-friendly layouts.',
    defaultMode: 'dark',
    fontDisplay: "'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    swatches: ['#090C10', '#38BDF8', '#10B981', '#F59E0B'],
    radius: '8px',
    light: {
      bg: '#F1F5F9',
      surface: '#FFFFFF',
      surfaceAlt: '#E8EEF5',
      headerBg: '#0F172A',
      text: '#0F172A',
      muted: '#475569',
      border: '#CBD5E1',
      accent: '#0284C7',
      accentSoft: 'rgba(2, 132, 199, 0.10)',
      chartPrice: '#0F172A',
      chartTrend: '#0284C7',
      chartBand1: 'rgba(16, 185, 129, 0.65)',
      chartBand2: 'rgba(244, 63, 94, 0.5)',
      chartMa: '#F59E0B',
      chartGrid: 'rgba(15, 23, 42, 0.08)',
      tier4Bg: '#D1FAE5',
      tier4Text: '#065F46',
      tier3Bg: '#E0F2FE',
      tier3Text: '#0369A1',
      tier2Bg: '#FEF3C7',
      tier2Text: '#B45309',
      tier1Bg: '#FFE4E6',
      tier1Text: '#BE123C',
    },
    dark: {
      bg: '#090C10',
      surface: '#10151D',
      surfaceAlt: '#161D28',
      headerBg: '#06080B',
      text: '#F1F5F9',
      muted: '#8B98AB',
      border: '#1F2937',
      accent: '#38BDF8',
      accentSoft: 'rgba(56, 189, 248, 0.14)',
      chartPrice: '#F8FAFC',
      chartTrend: '#38BDF8',
      chartBand1: 'rgba(16, 185, 129, 0.65)',
      chartBand2: 'rgba(251, 113, 133, 0.55)',
      chartMa: '#FBBF24',
      chartGrid: 'rgba(148, 163, 184, 0.09)',
      tier4Bg: 'rgba(16, 185, 129, 0.18)',
      tier4Text: '#34D399',
      tier3Bg: 'rgba(56, 189, 248, 0.18)',
      tier3Text: '#38BDF8',
      tier2Bg: 'rgba(251, 191, 36, 0.18)',
      tier2Text: '#FBBF24',
      tier1Bg: 'rgba(244, 63, 94, 0.18)',
      tier1Text: '#FB7185',
    },
  },
  {
    id: 'nordic-ledger',
    code: 'B3',
    name: 'Nordic Ledger',
    tagline: 'Ultra-Clean Swiss Minimalist',
    description:
      'Pure white floating cards on cool mist, restrained cobalt blue accents, airy spacing, and effortless visual hierarchy across Portfolios, Gave Metrics, Régime Gave, and MTT.',
    defaultMode: 'light',
    fontDisplay: "'Plus Jakarta Sans', system-ui, sans-serif",
    fontBody: "'Plus Jakarta Sans', system-ui, sans-serif",
    fontMono: "'JetBrains Mono', monospace",
    swatches: ['#2563EB', '#111827', '#F3F5F8', '#10B981'],
    radius: '14px',
    light: {
      bg: '#F3F5F8',
      surface: '#FFFFFF',
      surfaceAlt: '#F8FAFC',
      headerBg: '#FFFFFF',
      text: '#111827',
      muted: '#64748B',
      border: '#E5E7EB',
      accent: '#2563EB',
      accentSoft: 'rgba(37, 99, 235, 0.09)',
      chartPrice: '#1E293B',
      chartTrend: '#2563EB',
      chartBand1: 'rgba(37, 99, 235, 0.45)',
      chartBand2: 'rgba(139, 92, 246, 0.40)',
      chartMa: '#F59E0B',
      chartGrid: 'rgba(17, 24, 39, 0.06)',
      tier4Bg: '#ECFDF5',
      tier4Text: '#047857',
      tier3Bg: '#EFF6FF',
      tier3Text: '#1D4ED8',
      tier2Bg: '#FFFBEB',
      tier2Text: '#B45309',
      tier1Bg: '#FEF2F2',
      tier1Text: '#DC2626',
    },
    dark: {
      bg: '#111318',
      surface: '#181B22',
      surfaceAlt: '#1F232C',
      headerBg: '#151820',
      text: '#F3F4F6',
      muted: '#9CA3AF',
      border: '#2A2F3A',
      accent: '#60A5FA',
      accentSoft: 'rgba(96, 165, 250, 0.14)',
      chartPrice: '#F3F4F6',
      chartTrend: '#60A5FA',
      chartBand1: 'rgba(96, 165, 250, 0.5)',
      chartBand2: 'rgba(167, 139, 250, 0.45)',
      chartMa: '#FBBF24',
      chartGrid: 'rgba(243, 244, 246, 0.07)',
      tier4Bg: 'rgba(16, 185, 129, 0.16)',
      tier4Text: '#6EE7B7',
      tier3Bg: 'rgba(96, 165, 250, 0.16)',
      tier3Text: '#93C5FD',
      tier2Bg: 'rgba(251, 191, 36, 0.16)',
      tier2Text: '#FCD34D',
      tier1Bg: 'rgba(248, 113, 113, 0.16)',
      tier1Text: '#FCA5A5',
    },
  },
];
