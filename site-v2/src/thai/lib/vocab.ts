import quizRaw from '../data/quiz.json';
import lessonsRaw from '../data/lessons.json';
import glyphsRaw from '../data/glyphs.json';

export interface VocabItem {
  thai: string;
  phon: string;
  trans: string;
  source: string;
  lang: 'en' | 'fr';
}

export interface SentenceItem {
  thai: string;
  phon: string;
  trans: string;
  target: string;
  source: string;
  lang: 'en' | 'fr';
}

export interface LessonBlock {
  type: 'heading' | 'subheading' | 'prose' | 'table' | 'cards' | 'plateButtons' | 'callout' | 'dialogue' | 'exercise' | 'list' | 'image';
  text?: string;
  hasThai?: boolean;
  title?: string;
  src?: string;
  alt?: string;
  headers?: string[];
  rows?: { cells: { text: string; hasThai: boolean; swatch: string | null }[]; say: string }[];
  cards?: { lines: string[]; say: string }[];
  items?: { label?: string; say?: string; text?: string; hasThai?: boolean }[];
  lines?: { text: string; hasThai: boolean }[];
}

export interface LessonData {
  id: string;
  num: string;
  icon: string;
  quizSource: string;
  enFile: string | null;
  frFile: string | null;
  titleEn: string;
  titleFr: string;
  thai: string;
  descEn: string;
  descFr: string;
  hasNativeEn: boolean;
  hasNativeFr: boolean;
  contentEn: LessonBlock[];
  contentFr: LessonBlock[];
}

export interface ConsonantData {
  id: string;
  ch: string;
  thai: string;
  cls: 'mid' | 'high' | 'low';
  ms: number;
  derived: boolean;
  nameEn: string;
  nameFr: string;
  meanEn: string;
  meanFr: string;
  strokeNoteEn: string;
  strokeNoteFr: string;
  gif: string;
  png: string;
  out: string;
  audio: string;
}

export interface NumeralData {
  id: string;
  ch: string;
  thai: string;
  ms: number;
  nameEn: string;
  nameFr: string;
  meanEn: string;
  meanFr: string;
  strokeNoteEn: string;
  strokeNoteFr: string;
  gif: string;
  png: string;
  out: string;
}

export const LESSONS = lessonsRaw as LessonData[];
export const VOCAB = quizRaw.vocab as VocabItem[];
export const SENTENCES = quizRaw.sentences as SentenceItem[];
export const CONSONANTS = glyphsRaw.consonants as ConsonantData[];
export const NUMERALS = glyphsRaw.numerals as NumeralData[];
export const GLYPH_REF = glyphsRaw.ref as unknown as {
  en: { vowels: [string, string[][]][]; tones: string[][] };
  fr: { vowels: [string, string[][]][]; tones: string[][] };
};

export function findLessonById(id: string): LessonData | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function findLessonBySource(source: string): LessonData | undefined {
  return LESSONS.find(
    (l) => l.quizSource.toLowerCase() === source.toLowerCase()
  );
}

export function getQuizSources(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of VOCAB) {
    if (!seen.has(v.source)) {
      seen.add(v.source);
      out.push(v.source);
    }
  }
  return out;
}
