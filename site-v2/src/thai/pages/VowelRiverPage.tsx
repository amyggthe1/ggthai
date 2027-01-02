import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  X,
  XCircle,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import vowelRiverRaw from '../data/vowel-river.json';
import { playThaiAudio, stopThaiAudio } from '../lib/audio';

type RawVowel = [
  string, // id
  number, // stop (0..5)
  string | [string, string, string, string], // pattern or closed form with ก
  string, // sound EN
  string, // sound FR
  'short' | 'long' | 'special', // len
  string, // hint EN
  string, // hint FR
  string[], // words
  string[]? // bad spellings (closed forms)
];

interface VowelRiverJson {
  vowels: RawVowel[];
  pair: Record<string, string>;
  rec: Record<string, string>;
  rulesEn: [string, string][];
  rulesFr: [string, string][];
}

interface WordEntry {
  th: string;
  i: string | null;
  t: string;
  phEn: string;
  meEn: string;
  phFr: string;
  meFr: string;
}

interface VowelEntry {
  id: string;
  stop: number;
  p: [string, string, string, string] | null;
  mk: ((c: string, tone?: string) => string) | null;
  g: string;
  sEn: string;
  sFr: string;
  len: 'short' | 'long' | 'special';
  hintEn: string;
  hintFr: string;
  bad?: string[];
  w: WordEntry[];
}

interface ProgressData {
  v: Record<string, { b: number; n: number; t?: number }>;
  st: Record<number, number>;
}

type QuestionType = 'read' | 'word' | 'write' | 'listen' | 'spell' | 'hear' | 'build';

interface QuestionOpt {
  t: string;
  small?: string;
  th?: boolean;
  id: string;
}

interface RiverQuestion {
  type: QuestionType;
  id: string;
  ask: string;
  big: string;
  snd?: boolean;
  sub: string;
  w?: WordEntry | null;
  opts?: QuestionOpt[];
  ans?: number;
  tiles?: ['L' | 'T' | 'B' | 'R', string][];
}

interface GameRun {
  stop: number | 'r';
  todo: string[];
  total: number;
  done: number;
  first: number;
  tries: number;
  run: number;
  miss: string[];
  again: string[];
  q: RiverQuestion;
  res: { ok: boolean; i?: number; made?: string } | null;
}

const RAW = vowelRiverRaw as unknown as VowelRiverJson;

const VOWELS: VowelEntry[] = RAW.vowels.map(
  ([id, stop, p, sEn, sFr, len, hintEn, hintFr, words, bad]) => {
    const open = Array.isArray(p);
    const mk = open
      ? (c: string, tone = '') => p[0] + c + p[1] + p[2] + tone + p[3]
      : null;
    const g = open ? mk!('ก') : p;
    const w: WordEntry[] = words.map((x) => {
      const [init, tone, pe, me, pf, mf] = x.split('|');
      const full = init.startsWith('=');
      return {
        th: full ? init.slice(1) : mk!(init, tone),
        i: full ? null : init,
        t: tone || '',
        phEn: pe,
        meEn: me,
        phFr: pf,
        meFr: mf,
      };
    });
    return {
      id,
      stop,
      p: open ? p : null,
      mk,
      g,
      sEn,
      sFr,
      len,
      hintEn,
      hintFr,
      bad,
      w,
    };
  }
);

const BY_ID: Record<string, VowelEntry> = Object.fromEntries(VOWELS.map((v) => [v.id, v]));

const PAIR: Record<string, string> = {};
for (const [a, b] of Object.entries(RAW.pair)) {
  PAIR[a] = b;
  PAIR[b] = a;
}

const STOPS_META: { nameEn: string; nameFr: string; descEn: string; descFr: string }[] = [
  {
    nameEn: 'Market pier',
    nameFr: 'L’embarcadère du marché',
    descEn: 'Short and long a, i, u. These six sit after, above or below the consonant.',
    descFr: 'Les a, i, ou, courts et longs. Ces six voyelles se placent après, au-dessus ou en dessous de la consonne.',
  },
  {
    nameEn: 'Temple steps',
    nameFr: 'Les marches du temple',
    descEn: 'The flat-lipped ɯ, plus e and ɛ, which are written before the consonant but said after it.',
    descFr: 'Le [u] aux lèvres étirées, puis e et ɛ, qui s’écrivent avant la consonne mais se prononcent après.',
  },
  {
    nameEn: 'Rice barge canal',
    nameFr: 'Le canal des barges à riz',
    descEn: 'o, ɔ and ə. Several of these wrap around the consonant, front and back.',
    descFr: 'o, ɔ et oe. Plusieurs entourent la consonne, devant et derrière.',
  },
  {
    nameEn: 'Two rivers',
    nameFr: 'Les deux rivières',
    descEn: 'Gliding vowels: start on one sound and slide to a. The long ones are common, the short ones are rare.',
    descFr: 'Les diphtongues : on part d’un son et on glisse vers a. Les longues sont courantes, les courtes sont rares.',
  },
  {
    nameEn: 'Lotus lake',
    nameFr: 'Le lac aux lotus',
    descEn: 'Four special vowels with a consonant sound already built in: am, ai twice, and ao.',
    descFr: 'Quatre semi-voyelles, avec un son final déjà inclus : am, aï deux fois, et ao.',
  },
  {
    nameEn: 'Shape-shifter rapids',
    nameFr: 'Les rapides des métamorphoses',
    descEn: 'What vowels turn into when a consonant closes the syllable. Examples use ก and a final น or ย.',
    descFr: 'Ce que deviennent les voyelles quand une consonne ferme la syllabe. Les exemples utilisent ก et un น ou un ย final.',
  },
  {
    nameEn: 'Open sea',
    nameFr: 'La pleine mer',
    descEn: 'Everything mixed, from all six stops.',
    descFr: 'Tout est mélangé, à partir des six étapes.',
  },
];

const EXTRA_TILES: ['L' | 'T' | 'B' | 'R', string][] = [
  ['L', 'เ'],
  ['L', 'แ'],
  ['L', 'โ'],
  ['L', 'ไ'],
  ['T', 'ิ'],
  ['T', 'ี'],
  ['T', 'ึ'],
  ['T', 'ื'],
  ['T', 'ั'],
  ['B', 'ุ'],
  ['B', 'ู'],
  ['R', 'ะ'],
  ['R', 'า'],
  ['R', 'อ'],
  ['R', 'ย'],
  ['R', 'ว'],
];

const STORAGE_KEY = 'thaiVowels';

function inStop(n: number): VowelEntry[] {
  return n === 6 ? VOWELS : VOWELS.filter((v) => v.stop === n);
}

function recUrl(id: string): string | undefined {
  const base = RAW.rec[id] || RAW.rec[id.replace('_', '')];
  if (!base) return undefined;
  return base.endsWith('.mp3') ? base : `${base}.mp3`;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuf<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadProgress(): ProgressData {
  const out: ProgressData = { v: {}, st: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (parsed && typeof parsed === 'object') {
      if (parsed.v) {
        for (const k of Object.keys(parsed.v)) {
          if (BY_ID[k]) out.v[k] = { ...parsed.v[k] };
        }
      }
      if (parsed.st) {
        for (const k of Object.keys(parsed.st)) {
          out.st[Number(k)] = Number(parsed.st[k]) || 0;
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveProgress(p: ProgressData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export default function VowelRiverPage() {
  const { lang, t, recordQuizAnswer } = useThai();
  const isFr = lang === 'fr';

  const [progress, setProgress] = useState<ProgressData>(() => loadProgress());
  const [view, setView] = useState<'home' | 'learn' | 'play' | 'end'>('home');
  const [activeStop, setActiveStop] = useState<number>(0);
  const [mute, setMute] = useState(false);
  const [run, setRun] = useState<GameRun | null>(null);
  const [slots, setSlots] = useState<{ L: string; T: string; B: string; R: string }>({
    L: '',
    T: '',
    B: '',
    R: '',
  });
  const [detailVowel, setDetailVowel] = useState<VowelEntry | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const soundOf = useCallback((v: VowelEntry) => (isFr ? v.sFr : v.sEn), [isFr]);
  const hintOf = useCallback((v: VowelEntry) => (isFr ? v.hintFr : v.hintEn), [isFr]);
  const wordPh = useCallback((w: WordEntry) => (isFr ? w.phFr : w.phEn), [isFr]);
  const wordMean = useCallback((w: WordEntry) => (isFr ? w.meFr : w.meEn), [isFr]);

  const lenLabel = useCallback(
    (v: VowelEntry) => {
      if (v.len === 'short') return t('short', 'courte');
      if (v.len === 'long') return t('long', 'longue');
      return t('special', 'semi-voyelle');
    },
    [t]
  );

  const vowelTypeLabel = useCallback(
    (v: VowelEntry) => {
      if (v.len === 'special') return t('special vowel', 'semi-voyelle');
      return t(`${v.len} vowel`, `voyelle ${lenLabel(v)}`);
    },
    [t, lenLabel]
  );

  const lv = useCallback((id: string) => progress.v[id]?.b || 0, [progress]);

  const playVowelAudio = useCallback(
    async (v: VowelEntry, force = false) => {
      if (mute && !force) return;
      const mp3 = recUrl(v.id);
      await playThaiAudio(v.g, { mp3Url: mp3, rate: 0.8 });
    },
    [mute]
  );

  const playWordAudio = useCallback(
    async (text: string, force = false) => {
      if (mute && !force) return;
      await playThaiAudio(text, { rate: 0.82 });
    },
    [mute]
  );

  const makeQuestion = useCallback(
    (v: VowelEntry, lastType?: QuestionType): RiverQuestion => {
      const openWords = v.w.filter((w) => w.i !== null);
      const types: QuestionType[] = ['read', 'write'];
      if (v.p) types.push('build', 'build');
      if (v.w.length > 0) types.push('word');
      if (openWords.length > 0) types.push('spell', 'spell');
      if (!mute && openWords.length > 0) types.push('hear');
      if (!mute && recUrl(v.id)) types.push('listen', 'listen');

      const filtered = types.filter((tp) => tp !== lastType);
      const type = pick(filtered.length > 0 ? filtered : types);
      const pool = inStop(v.stop);

      const getOthers = (ok: (x: VowelEntry) => boolean, count = 3): VowelEntry[] => {
        const out: VowelEntry[] = [];
        const used = new Set<string>([soundOf(v)]);
        const add = (x: VowelEntry | undefined) => {
          if (!x || out.length >= count || x.id === v.id || used.has(soundOf(x)) || !ok(x)) return;
          used.add(soundOf(x));
          out.push(x);
        };
        add(BY_ID[PAIR[v.id]]);
        shuf(pool).forEach(add);
        shuf(VOWELS).forEach(add);
        return out;
      };

      const toSndOpt = (x: VowelEntry): QuestionOpt => ({
        t: soundOf(x),
        small: lenLabel(x),
        id: x.id,
      });

      if (type === 'read' || type === 'word') {
        const w = type === 'word' ? pick(v.w) : null;
        const opts = shuf([v, ...getOthers(() => true)].map(toSndOpt));
        return {
          type,
          id: v.id,
          ask: w
            ? t('Which vowel do you say in this word?', 'Quelle voyelle entend-on dans ce mot ?')
            : t('Which vowel sound is this?', 'Quel est le son de cette voyelle ?'),
          big: w ? w.th : v.g,
          sub: w
            ? wordMean(w)
            : v.p
              ? ''
              : t('Look at the vowel, not the final consonant', 'Regardez la voyelle, pas la consonne finale'),
          w,
          opts,
          ans: opts.findIndex((o) => o.id === v.id),
        };
      }

      if (type === 'write') {
        const finalCons = v.id === 'ooey' ? 'ย' : 'น';
        const rawOpts: QuestionOpt[] = v.p
          ? [v, ...getOthers((x) => x.p !== null)].map((x) => ({ t: x.g, th: true, id: x.id }))
          : [v.g, ...(v.bad || [])].map((txt, idx) => ({ t: txt, th: true, id: idx === 0 ? v.id : '' }));
        const opts = shuf(rawOpts);
        return {
          type,
          id: v.id,
          ask: v.p
            ? t('Which one writes this vowel?', 'Laquelle écrit cette voyelle ?')
            : t(
                `How is this written between ก and ${finalCons}?`,
                `Comment ce son s’écrit-il entre ก et ${finalCons} ?`
              ),
          big: soundOf(v),
          snd: true,
          sub: vowelTypeLabel(v),
          opts,
          ans: opts.findIndex((o) => o.id === v.id),
        };
      }

      if (type === 'listen') {
        const opts = shuf(
          [v, ...getOthers((x) => x.p !== null)].map((x) => ({ t: x.g, th: true, id: x.id }))
        );
        return {
          type,
          id: v.id,
          ask: t('Listen. Which vowel do you hear?', 'Écoutez. Quelle voyelle entendez-vous ?'),
          big: '',
          snd: true,
          sub: '',
          opts,
          ans: opts.findIndex((o) => o.id === v.id),
        };
      }

      if (type === 'spell' || type === 'hear') {
        const w = pick(openWords);
        const others = getOthers((x) => x.p !== null);
        if (type === 'spell' && /^ai/.test(v.id)) {
          const twin = BY_ID[v.id === 'ai1' ? 'ai2' : 'ai1'];
          if (twin) others[0] = twin;
        }
        const opts = shuf(
          [v, ...others].map((x) => ({
            t: x.mk!(w.i!, w.t),
            th: true,
            id: x.id,
          }))
        );
        return {
          type,
          id: v.id,
          w,
          ask:
            type === 'spell'
              ? t(`How do you spell “${wordMean(w)}”?`, `Comment écrit-on « ${wordMean(w)} » ?`)
              : t('Listen. Which word do you hear?', 'Écoutez. Quel mot entendez-vous ?'),
          big: type === 'spell' ? wordPh(w) : '',
          snd: true,
          sub: '',
          opts,
          ans: opts.findIndex((o) => o.id === v.id),
        };
      }

      // build
      const pat = v.p!;
      const need: ['L' | 'T' | 'B' | 'R', string][] = [
        ['L', pat[0]],
        ['T', pat[1]],
        ['B', pat[2]],
        ...[...pat[3]].map((c): ['R', string] => ['R', c]),
      ].filter((x): x is ['L' | 'T' | 'B' | 'R', string] => Boolean(x[1]));

      const key = (x: [string, string]) => x.join('|');
      const have = new Set(need.map(key));
      const extras = shuf(EXTRA_TILES).filter((x) => !have.has(key(x)));
      const tiles = shuf([...need, ...extras.slice(0, Math.max(2, 7 - need.length))]);

      return {
        type: 'build',
        id: v.id,
        ask: /^ai/.test(v.id)
          ? t('Build a vowel with this sound around ก', 'Construisez une voyelle qui a ce son autour de ก')
          : t('Build this vowel around ก', 'Construisez cette voyelle autour de ก'),
        big: soundOf(v),
        snd: true,
        sub:
          vowelTypeLabel(v) +
          t(
            '. Tap parts to place them around ก, tap a slot to clear it.',
            '. Touchez un élément pour le placer autour de ก, une case pour la vider.'
          ),
        tiles,
      };
    },
    [mute, soundOf, lenLabel, wordMean, wordPh, vowelTypeLabel, t]
  );

  const playQuestionAudio = useCallback(
    (q: RiverQuestion) => {
      if (q.type === 'listen') {
        setTimeout(() => void playVowelAudio(BY_ID[q.id], true), 200);
      } else if (q.type === 'hear' && q.w) {
        setTimeout(() => void playWordAudio(q.w!.th, true), 200);
      }
    },
    [playVowelAudio, playWordAudio]
  );

  const startSession = useCallback(
    (stop: number | 'r') => {
      stopThaiAudio();
      let ids: string[];
      if (stop === 'r') {
        ids = shuf(VOWELS)
          .sort(
            (a, b) =>
              lv(a.id) - lv(b.id) +
                ((progress.v[b.id] ? 1 : 0) - (progress.v[a.id] ? 1 : 0)) * 1.5 ||
              (progress.v[a.id]?.t || 0) - (progress.v[b.id]?.t || 0)
          )
          .slice(0, 12)
          .map((v) => v.id);
      } else {
        const p = inStop(stop);
        const list = shuf(p).slice(0, 10);
        while (list.length < 10) {
          list.push(...shuf(p).slice(0, 10 - list.length));
        }
        ids = shuf(list).map((v) => v.id);
      }

      const firstQ = makeQuestion(BY_ID[ids[0]]);
      setRun({
        stop,
        todo: ids,
        total: ids.length,
        done: 0,
        first: 0,
        tries: 0,
        run: 0,
        miss: [],
        again: [],
        q: firstQ,
        res: null,
      });
      setSlots({ L: '', T: '', B: '', R: '' });
      setView('play');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      playQuestionAudio(firstQ);
    },
    [lv, progress.v, makeQuestion, playQuestionAudio]
  );

  const submitAnswer = useCallback(
    (ok: boolean, extra: { i?: number; made?: string }) => {
      if (!run || run.res) return;
      const id = run.q.id;
      const retry = run.miss.includes(id) && run.again.includes(id);

      setProgress((prev) => {
        const cur = prev.v[id] || { b: 0, n: 0 };
        const next: ProgressData = {
          ...prev,
          v: {
            ...prev.v,
            [id]: {
              b: ok ? Math.min(5, cur.b + (retry ? 0 : 1)) : Math.max(0, cur.b - 2),
              n: cur.n + 1,
              t: Date.now(),
            },
          },
        };
        saveProgress(next);
        return next;
      });

      recordQuizAnswer(ok, BY_ID[id].g);

      const nextTodo = run.todo.slice(1);
      const nextMiss = !ok && !run.miss.includes(id) ? [...run.miss, id] : run.miss;
      let nextAgain = [...run.again];
      if (ok && retry) {
        nextAgain = nextAgain.filter((x) => x !== id);
      } else if (!ok) {
        if (!retry) nextAgain.push(id);
        nextTodo.splice(Math.min(3, nextTodo.length), 0, id);
      }

      setRun({
        ...run,
        todo: nextTodo,
        tries: run.tries + 1,
        done: ok ? run.done + 1 : run.done,
        run: ok ? run.run + 1 : 0,
        first: ok && !retry ? run.first + 1 : run.first,
        miss: nextMiss,
        again: nextAgain,
        res: { ok, ...extra },
      });

      if (!mute) {
        const v = BY_ID[id];
        const w = run.q.w || v.w[0];
        if (w && run.q.type !== 'listen') {
          void playWordAudio(w.th);
        } else {
          void playVowelAudio(v);
        }
      }
    },
    [run, mute, playWordAudio, playVowelAudio, recordQuizAnswer]
  );

  const checkBuild = useCallback(() => {
    if (!run || run.res || run.q.type !== 'build') return;
    const v = BY_ID[run.q.id];
    const made = slots.L + 'ก' + slots.T + slots.B + slots.R;
    const ok = /^ai/.test(v.id) ? made === 'ไก' || made === 'ใก' : made === v.g;
    submitAnswer(ok, { made });
  }, [run, slots, submitAnswer]);

  const advance = useCallback(() => {
    if (!run) return;
    stopThaiAudio();
    if (run.todo.length === 0) {
      if (run.stop !== 'r') {
        const acc = run.first / run.total;
        const stars = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : acc >= 0.5 ? 1 : 0;
        setProgress((prev) => {
          const next: ProgressData = {
            ...prev,
            st: { ...prev.st, [run.stop]: Math.max(prev.st[run.stop as number] || 0, stars) },
          };
          saveProgress(next);
          return next;
        });
      }
      setView('end');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const nextQ = makeQuestion(BY_ID[run.todo[0]], run.q.type);
    setRun({ ...run, q: nextQ, res: null });
    setSlots({ L: '', T: '', B: '', R: '' });
    playQuestionAudio(nextQ);
  }, [run, makeQuestion, playQuestionAudio]);

  useEffect(() => () => stopThaiAudio(), []);

  const strongCount = useMemo(() => VOWELS.filter((v) => lv(v.id) >= 4).length, [lv]);
  const seenCount = useMemo(() => VOWELS.filter((v) => Boolean(progress.v[v.id])).length, [progress.v]);

  const boatPct =
    view === 'play' && run
      ? 4 + (run.done / Math.max(1, run.total)) * 72
      : view === 'end'
        ? 72
        : 52;

  const starsStr = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

  const rulesList = isFr ? RAW.rulesFr : RAW.rulesEn;

  const chartGroups = useMemo(
    () => [
      {
        title: t('Short vowels', 'Voyelles courtes'),
        items: VOWELS.filter((v) => v.stop < 4 && v.len === 'short'),
      },
      {
        title: t('Long vowels', 'Voyelles longues'),
        items: VOWELS.filter((v) => v.stop < 4 && v.len === 'long'),
      },
      {
        title: t('Special vowels', 'Semi-voyelles'),
        items: VOWELS.filter((v) => v.stop === 4),
      },
      {
        title: t('Forms before a final consonant', 'Formes devant une consonne finale'),
        items: VOWELS.filter((v) => v.stop === 5),
      },
    ],
    [t]
  );

  return (
    <div>
      {/* Illustrated River Header with Siamese Cat Boat */}
      <section
        className="relative overflow-hidden border-b-4"
        style={{
          borderColor: 'var(--t-gold)',
          background: 'linear-gradient(180deg, #241928 0%, #7c3547 52%, #0b5a66 78%, #084854 100%)',
        }}
      >
        <div
          className={`relative max-w-6xl mx-auto px-4 sm:px-6 transition-all ${
            view === 'play' || view === 'end' ? 'h-36 sm:h-44' : 'pt-8 pb-28 sm:pb-32'
          }`}
        >
          {/* Decorative Sun + Temple Silhouettes */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
            viewBox="0 0 1200 320"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
          >
            <circle cx="840" cy="120" r="78" fill="#ffd98a" opacity="0.85" />
            <path
              d="M0 225 Q180 198 380 218 T760 214 T1200 220 L1200 245 L0 245 Z"
              fill="#4a2457"
              opacity="0.7"
            />
            <path
              d="M780 222 L788 150 L800 90 L812 150 L820 222 Z M730 222 L736 175 L744 140 L752 175 L758 222 Z M842 222 L848 175 L856 140 L864 175 L870 222 Z"
              fill="#35163f"
            />
            <rect y="232" width="1200" height="88" fill="#0b5a66" />
            <g fill="#ffd98a" opacity="0.45">
              <rect x="760" y="242" width="150" height="4" rx="2" />
              <rect x="790" y="256" width="100" height="4" rx="2" />
              <rect x="745" y="272" width="170" height="4" rx="2" />
            </g>
            <g fill="none" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="3" strokeLinecap="round">
              <path d="M80 264 q30-8 60 0 t60 0" />
              <path d="M360 286 q30-8 60 0 t60 0" />
              <path d="M960 268 q30-8 60 0 t60 0" />
            </g>
          </svg>

          {/* Animated Cat Boat */}
          <div
            className="absolute bottom-2 transition-all duration-700 ease-out pointer-events-none"
            style={{
              left: `${boatPct}%`,
              width: view === 'play' ? 'clamp(115px, 16vw, 155px)' : 'clamp(155px, 24vw, 220px)',
            }}
          >
            <svg viewBox="0 0 300 130" aria-hidden="true" className="w-full h-auto drop-shadow-md">
              <path d="M4 74l58 14-3 7L0 82z" fill="#6b7280" />
              <rect x="42" y="64" width="26" height="20" rx="4" fill="#e6531f" />
              <rect x="47" y="58" width="14" height="8" rx="2" fill="#373a4a" />
              <path
                d="M34 84c60 12 130 12 180 2 30-6 52-28 66-62l8 3c-6 44-28 76-62 88H66c-16-4-27-16-32-31z"
                fill="#8f4320"
              />
              <path
                d="M34 84c60 12 130 12 180 2 30-6 52-28 66-62l3 1c-12 38-34 62-66 70-52 12-122 10-180-3z"
                fill="#ffc53a"
              />
              <path d="M52 102h182l-8 13H66c-6-2-11-7-14-13z" fill="#5e2811" />
              <g>
                <path
                  d="M104 90c-14-2-24-14-18-28"
                  fill="none"
                  stroke="#5a3a2e"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path d="M100 92c-2-26 8-38 24-38s26 12 24 38z" fill="#f6e6cf" />
                <path d="M106 40l-3-24 16 11h12l15-11-2 24z" fill="#4a2e26" />
                <ellipse cx="125" cy="40" rx="24" ry="20" fill="#f6e6cf" />
                <ellipse cx="126" cy="44" rx="14" ry="13" fill="#5a3a2e" />
                <circle cx="116" cy="37" r="4.6" fill="#38b6ff" />
                <circle cx="136" cy="37" r="4.6" fill="#38b6ff" />
                <circle cx="117" cy="37" r="2" fill="#111" />
                <circle cx="137" cy="37" r="2" fill="#111" />
                <path d="M123 45h6l-3 4z" fill="#f29bb0" />
                <path d="M96 24q30-26 60 0l6 4H90z" fill="#e9c46a" />
              </g>
              <path d="M168 40h4v48h-4zM212 34h4v50h-4z" fill="#f7e2b0" />
              <path d="M156 42q36-24 74-8v8q-38-12-74 8z" fill="#0d7a8a" />
              <circle cx="266" cy="66" r="5" fill="#ff9d1f" />
              <circle cx="275" cy="68" r="5" fill="#ffc53a" />
            </svg>
          </div>

          {/* Header Copy (Home & Learn views) */}
          {view !== 'play' && view !== 'end' && (
            <div className="relative z-10 max-w-xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <Waves className="w-3.5 h-3.5" />
                {t('7 River Stops · 37 Vowel Forms', '7 Escales · 37 Formes de Voyelles')}
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50">
                {t('Thai Vowel River', 'La Rivière des Voyelles')}
              </h1>
              <p className="text-sm sm:text-base text-amber-100/90 max-w-md">
                {t(
                  'Read, build, spell, and hear every Thai vowel, one river stop at a time.',
                  'Lisez, construisez, épelez et écoutez chaque voyelle thaïe, une étape à la fois.'
                )}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => startSession('r')}
                  className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                >
                  <Sparkles className="w-4 h-4" />
                  {t('Quick refresh (12)', 'Révision rapide (12)')}
                </button>
                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border border-white/30 bg-white/10 text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/20"
                >
                  <BookOpen className="w-4 h-4" />
                  {t('4 Vowel Rules', '4 Règles des voyelles')}
                </button>
                <Link
                  to="/games/vowels"
                  className="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border border-white/30 bg-white/10 text-white inline-flex items-center gap-1.5 hover:bg-white/20"
                >
                  🃏 {t('Card Game', 'Jeu de cartes')}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* HOME VIEW */}
        {view === 'home' && (
          <div className="space-y-10">
            {/* 7 River Stops */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display italic text-2xl" style={{ color: 'var(--t-slate)' }}>
                  {t('Choose a stop', 'Choisissez une étape')}
                </h2>
                <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--t-muted)' }}>
                  {seenCount > 0
                    ? t(
                        `${strongCount} of ${VOWELS.length} vowel forms strong · ${seenCount} practised`,
                        `${strongCount} sur ${VOWELS.length} bien acquises · ${seenCount} travaillées`
                      )
                    : t(`${VOWELS.length} vowel forms to practise`, `${VOWELS.length} formes de voyelles à travailler`)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {STOPS_META.map((st, idx) => {
                  const list = inStop(idx);
                  const previewThai =
                    idx === 6
                      ? 'ก ข ค'
                      : [list[0], list[1], list[list.length - 1]]
                          .filter(Boolean)
                          .map((v) => v.g)
                          .join(' ');
                  const previewSounds =
                    idx === 6
                      ? t('All 37 forms mixed', 'Les 37 formes mélangées')
                      : [...new Set(list.map(soundOf))].join(' ');
                  const stars = progress.st[idx] || 0;

                  return (
                    <button
                      key={st.nameEn}
                      type="button"
                      onClick={() => {
                        setActiveStop(idx);
                        setView('learn');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`p-4 rounded-2xl border text-left flex flex-col justify-between gap-2 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md ${
                        idx === 6 ? 'sm:col-span-2 lg:col-span-3' : ''
                      }`}
                      style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-mono uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                            {t(`Stop ${idx + 1}`, `Étape ${idx + 1}`)}
                          </span>
                          <h3 className="font-semibold text-base">
                            {isFr ? st.nameFr : st.nameEn}
                          </h3>
                        </div>
                        <span className="text-base tracking-widest" style={{ color: 'var(--t-gold)' }}>
                          {starsStr(stars)}
                        </span>
                      </div>
                      <div className="font-thai text-2xl font-semibold" style={{ color: 'var(--t-red)' }}>
                        {previewThai}
                      </div>
                      <div className="text-xs font-mono" style={{ color: 'var(--t-muted)' }}>
                        {previewSounds}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 37-Vowel Progress Chart */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display italic text-2xl" style={{ color: 'var(--t-slate)' }}>
                  {t('River Vowel Chart (37 forms)', 'Tableau des 37 formes')}
                </h2>
                <span className="text-xs" style={{ color: 'var(--t-muted)' }}>
                  {t('Tap any vowel for details & audio', 'Touchez une voyelle pour les détails et l’audio')}
                </span>
              </div>

              <div
                className="p-5 rounded-2xl border space-y-6"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                {chartGroups.map((grp) => (
                  <div key={grp.title} className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                      {grp.title}
                    </h3>
                    <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2">
                      {grp.items.map((v) => {
                        const strength = lv(v.id);
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setDetailVowel(v);
                              void playVowelAudio(v, true);
                            }}
                            className="p-2 rounded-xl border flex flex-col items-center gap-0.5 cursor-pointer transition-colors hover:border-amber-500"
                            style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                          >
                            <span className="font-thai text-2xl leading-snug">{v.g}</span>
                            <span className="text-[11px] font-mono" style={{ color: 'var(--t-muted)' }}>
                              {soundOf(v)}
                            </span>
                            <div className="flex gap-0.5 mt-1">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <span
                                  key={n}
                                  className="w-2 h-1 rounded-full"
                                  style={{
                                    background: strength >= n ? 'var(--t-red)' : 'var(--t-border)',
                                  }}
                                />
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* LEARN STOP VIEW */}
        {view === 'learn' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                  {t(`Stop ${activeStop + 1} of 7`, `Étape ${activeStop + 1} sur 7`)}
                </div>
                <h2 className="font-display text-3xl font-bold">
                  {isFr ? STOPS_META[activeStop].nameFr : STOPS_META[activeStop].nameEn}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setView('home')}
                className="px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t('All stops', 'Toutes les étapes')}
              </button>
            </div>

            <p className="text-sm max-w-2xl leading-relaxed" style={{ color: 'var(--t-muted)' }}>
              {isFr ? STOPS_META[activeStop].descFr : STOPS_META[activeStop].descEn}
            </p>

            <button
              type="button"
              onClick={() => startSession(activeStop)}
              className="px-6 py-3 rounded-xl font-semibold text-sm shadow-md inline-flex items-center gap-2 cursor-pointer"
              style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
            >
              <span>{t('Start 10 questions', 'Commencer 10 questions')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {activeStop < 6 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {inStop(activeStop).map((v) => (
                  <article
                    key={v.id}
                    className="p-4 rounded-2xl border space-y-3"
                    style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
                  >
                    <div className="flex items-start gap-4">
                      <button
                        type="button"
                        onClick={() => void playVowelAudio(v, true)}
                        className="font-thai text-4xl font-semibold w-20 h-20 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105"
                        style={{ background: 'var(--t-surface-alt)', color: 'var(--t-red)' }}
                        title={t('Hear the vowel', 'Écouter la voyelle')}
                      >
                        {v.g}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-bold">{soundOf(v)}</span>
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                            style={{ background: 'var(--t-badge-bg)', color: 'var(--t-badge-text)' }}
                          >
                            {lenLabel(v)}
                          </span>
                          <button
                            type="button"
                            onClick={() => void playVowelAudio(v, true)}
                            className="ml-auto p-1.5 rounded-full cursor-pointer"
                            style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                            aria-label={t('Hear vowel', 'Écouter')}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--t-muted)' }}>
                          {hintOf(v)}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t flex flex-wrap gap-2" style={{ borderColor: 'var(--t-border)' }}>
                      {v.w.length > 0 ? (
                        v.w.map((w) => (
                          <button
                            key={w.th}
                            type="button"
                            onClick={() => void playWordAudio(w.th, true)}
                            className="px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer hover:border-amber-500"
                            style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                          >
                            <Volume2 className="w-3 h-3 shrink-0" style={{ color: 'var(--t-gold)' }} />
                            <span className="font-thai text-base font-semibold">{w.th}</span>
                            <span className="font-mono">{wordPh(w)}</span>
                            <span style={{ color: 'var(--t-muted)' }}>· {wordMean(w)}</span>
                          </button>
                        ))
                      ) : (
                        <span className="text-xs italic" style={{ color: 'var(--t-muted)' }}>
                          {t('No everyday word uses it.', 'Aucun mot courant ne l’utilise.')}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PLAY VIEW */}
        {view === 'play' && run && (
          <div className="max-w-2xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <span className="tabular-nums" style={{ color: 'var(--t-muted)' }}>
                {t(`${run.done} of ${run.total}`, `${run.done} sur ${run.total}`)}
                {run.run > 2 && (
                  <span className="ml-2 px-2 py-0.5 rounded-full" style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}>
                    {t(`${run.run} in a row`, `${run.run} d’affilée`)}
                  </span>
                )}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !mute;
                    setMute(next);
                    if (next) stopThaiAudio();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  {mute ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {mute ? t('Sound off', 'Son coupé') : t('Sound on', 'Son activé')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopThaiAudio();
                    setView('home');
                  }}
                  className="px-3 py-1.5 rounded-full border cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)', color: 'var(--t-muted)' }}
                >
                  {t('Leave', 'Quitter')}
                </button>
              </div>
            </div>

            {/* Question Board */}
            <div
              className="p-6 sm:p-8 rounded-2xl border space-y-5 shadow-xs"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <div className="text-center space-y-2">
                <p className="font-semibold text-base sm:text-lg">{run.q.ask}</p>

                {run.q.type === 'hear' || run.q.type === 'listen' ? (
                  <div className="py-4">
                    <button
                      type="button"
                      onClick={() =>
                        run.q.type === 'hear' && run.q.w
                          ? void playWordAudio(run.q.w.th, true)
                          : void playVowelAudio(BY_ID[run.q.id], true)
                      }
                      className="px-6 py-3 rounded-full font-semibold text-sm inline-flex items-center gap-2 shadow-md cursor-pointer"
                      style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    >
                      <Volume2 className="w-5 h-5" />
                      {t('Play again', 'Réécouter')}
                    </button>
                  </div>
                ) : (
                  <div
                    className={
                      run.q.snd
                        ? 'font-mono text-4xl sm:text-6xl font-bold py-2'
                        : 'font-thai text-6xl sm:text-8xl leading-normal py-1'
                    }
                    style={{ color: run.q.snd ? 'var(--t-text)' : 'var(--t-red)' }}
                  >
                    {run.q.big}
                  </div>
                )}

                {run.q.sub && (
                  <p className="text-xs sm:text-sm" style={{ color: 'var(--t-muted)' }}>
                    {run.q.sub}
                  </p>
                )}
              </div>

              {/* Multiple choice options */}
              {run.q.opts && (
                <div className="grid grid-cols-2 gap-3">
                  {run.q.opts.map((opt, idx) => {
                    const answered = run.res !== null;
                    let borderColor = 'var(--t-border)';
                    let bg = 'var(--t-surface-alt)';
                    let opacity = 1;
                    if (answered) {
                      if (idx === run.q.ans) {
                        borderColor = '#16a34a';
                        bg = 'rgba(22, 163, 74, 0.14)';
                      } else if (idx === run.res?.i) {
                        borderColor = 'var(--t-red)';
                        bg = 'var(--t-red-soft)';
                      } else {
                        opacity = 0.45;
                      }
                    }

                    return (
                      <button
                        key={`${opt.t}-${idx}`}
                        type="button"
                        disabled={answered}
                        onClick={() => submitAnswer(idx === run.q.ans, { i: idx })}
                        className={`p-4 rounded-2xl border min-h-[72px] cursor-pointer transition-all hover:border-amber-500 disabled:cursor-default ${
                          opt.th ? 'font-thai text-3xl sm:text-4xl leading-normal' : 'font-mono text-xl sm:text-2xl font-semibold'
                        }`}
                        style={{ background: bg, borderColor, opacity }}
                      >
                        <div>{opt.t}</div>
                        {opt.small && (
                          <div className="font-sans text-xs font-normal mt-0.5" style={{ color: 'var(--t-muted)' }}>
                            {opt.small}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Build mode around ก */}
              {run.q.type === 'build' && run.q.tiles && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 grid-rows-3 gap-2 w-60 mx-auto items-center justify-items-center">
                    <div />
                    <button
                      type="button"
                      disabled={run.res !== null}
                      onClick={() => setSlots((s) => ({ ...s, T: '' }))}
                      className="w-16 h-14 rounded-xl border-2 font-thai text-3xl flex items-center justify-center cursor-pointer"
                      style={{
                        borderStyle: slots.T ? 'solid' : 'dashed',
                        borderColor: slots.T ? 'var(--t-red)' : 'var(--t-border)',
                        color: 'var(--t-red)',
                      }}
                      title={t('Above', 'Au-dessus')}
                    >
                      {slots.T ? `◌${slots.T}` : ''}
                    </button>
                    <div />

                    <button
                      type="button"
                      disabled={run.res !== null}
                      onClick={() => setSlots((s) => ({ ...s, L: '' }))}
                      className="w-16 h-16 rounded-xl border-2 font-thai text-3xl flex items-center justify-center cursor-pointer"
                      style={{
                        borderStyle: slots.L ? 'solid' : 'dashed',
                        borderColor: slots.L ? 'var(--t-red)' : 'var(--t-border)',
                        color: 'var(--t-red)',
                      }}
                      title={t('Before', 'Avant')}
                    >
                      {slots.L}
                    </button>
                    <div className="font-thai text-5xl font-semibold select-none">ก</div>
                    <button
                      type="button"
                      disabled={run.res !== null}
                      onClick={() => setSlots((s) => ({ ...s, R: '' }))}
                      className="w-16 h-16 rounded-xl border-2 font-thai text-3xl flex items-center justify-center cursor-pointer"
                      style={{
                        borderStyle: slots.R ? 'solid' : 'dashed',
                        borderColor: slots.R ? 'var(--t-red)' : 'var(--t-border)',
                        color: 'var(--t-red)',
                      }}
                      title={t('After', 'Après')}
                    >
                      {slots.R}
                    </button>

                    <div />
                    <button
                      type="button"
                      disabled={run.res !== null}
                      onClick={() => setSlots((s) => ({ ...s, B: '' }))}
                      className="w-16 h-14 rounded-xl border-2 font-thai text-3xl flex items-center justify-center cursor-pointer"
                      style={{
                        borderStyle: slots.B ? 'solid' : 'dashed',
                        borderColor: slots.B ? 'var(--t-red)' : 'var(--t-border)',
                        color: 'var(--t-red)',
                      }}
                      title={t('Below', 'En dessous')}
                    >
                      {slots.B ? `◌${slots.B}` : ''}
                    </button>
                    <div />
                  </div>

                  {/* Tile bank */}
                  <div className="flex flex-wrap justify-center gap-2">
                    {run.q.tiles.map(([pos, ch], idx) => (
                      <button
                        key={`${pos}-${ch}-${idx}`}
                        type="button"
                        disabled={run.res !== null}
                        onClick={() =>
                          setSlots((s) => ({
                            ...s,
                            [pos]: pos === 'R' ? (s.R.length < 2 ? s.R + ch : ch) : ch,
                          }))
                        }
                        className="min-w-14 h-13 px-3 rounded-xl border font-thai text-2xl cursor-pointer transition-colors hover:border-amber-500 disabled:opacity-50"
                        style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                      >
                        {pos === 'T' || pos === 'B' || ch === 'ำ' ? `◌${ch}` : ch}
                      </button>
                    ))}
                  </div>

                  {!run.res && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={checkBuild}
                        className="px-8 py-2.5 rounded-full font-semibold text-sm cursor-pointer shadow-sm"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        {t('Check', 'Vérifier')}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Feedback */}
              {run.res && (() => {
                const v = BY_ID[run.q.id];
                const exWord = run.q.w || v.w[0];
                const pickedOpt = !run.res.ok && run.q.opts && run.res.i !== undefined ? run.q.opts[run.res.i] : null;
                const pickedV = pickedOpt?.id ? BY_ID[pickedOpt.id] : null;

                return (
                  <div
                    className="pt-4 border-t space-y-3"
                    style={{ borderColor: 'var(--t-border)' }}
                  >
                    <div
                      className="inline-flex items-center gap-1.5 font-semibold text-base"
                      style={{ color: run.res.ok ? '#16a34a' : 'var(--t-red)' }}
                    >
                      {run.res.ok ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                      <span>
                        {run.res.ok
                          ? run.run >= 5
                            ? t(`${run.run} in a row!`, `${run.run} d’affilée !`)
                            : t('Correct', 'Bonne réponse')
                          : t('Not this time', 'Pas cette fois')}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed" style={{ color: 'var(--t-text)' }}>
                      {!run.res.ok && run.res.made && (
                        <span>
                          {t('You built ', 'Vous avez construit ')}
                          <span className="font-thai text-lg font-semibold">{run.res.made}</span>.{' '}
                        </span>
                      )}
                      {!run.res.ok && pickedV && (
                        <span>
                          {t('You chose ', 'Vous avez choisi ')}
                          <span className="font-thai text-lg font-semibold">{pickedV.g}</span> ({soundOf(pickedV)}).{' '}
                        </span>
                      )}
                      <span className="font-thai text-xl font-semibold" style={{ color: 'var(--t-red)' }}>
                        {v.g}
                      </span>{' '}
                      {t(
                        `has the vowel ${soundOf(v)}: ${hintOf(v)}`,
                        `se prononce avec la voyelle ${soundOf(v)} : ${hintOf(v)}`
                      )}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {exWord ? (
                        <button
                          type="button"
                          onClick={() => void playWordAudio(exWord.th, true)}
                          className="px-3 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                        >
                          <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--t-gold)' }} />
                          <span className="font-thai text-base font-semibold">{exWord.th}</span>
                          <span className="font-mono">{wordPh(exWord)}</span>
                          <span style={{ color: 'var(--t-muted)' }}>· {wordMean(exWord)}</span>
                        </button>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        onClick={advance}
                        className="px-6 py-2.5 rounded-full font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        <span>
                          {run.todo.length > 0 ? t('Next', 'Suivant') : t('Finish', 'Terminer')}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* END VIEW */}
        {view === 'end' && run && (() => {
          const acc = run.first / Math.max(1, run.total);
          const stars = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : acc >= 0.5 ? 1 : 0;
          const hasNextStop = run.stop !== 'r' && (run.stop as number) < 6;

          return (
            <div
              className="max-w-2xl mx-auto p-6 sm:p-8 rounded-2xl border text-center space-y-5"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            >
              <div className="text-5xl tracking-widest" style={{ color: 'var(--t-gold)' }}>
                {starsStr(stars)}
              </div>
              <h2 className="font-display text-3xl font-bold">
                {stars === 3
                  ? t('Smooth sailing!', 'Une traversée parfaite !')
                  : stars > 0
                    ? t('You reached the pier!', 'Vous voilà à quai !')
                    : t('A rough crossing', 'Une traversée agitée')}
              </h2>
              <p className="text-sm" style={{ color: 'var(--t-muted)' }}>
                {t(
                  `${run.first} of ${run.total} right first time.`,
                  `${run.first} sur ${run.total} du premier coup.`
                )}
              </p>

              {run.miss.length > 0 && (
                <div className="space-y-2.5 text-left pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-center" style={{ color: 'var(--t-muted)' }}>
                    {t('Vowels to review — tap to hear', 'Voyelles à revoir — touchez pour écouter')}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {run.miss.map((id) => {
                      const v = BY_ID[id];
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => void playVowelAudio(v, true)}
                          className="px-3.5 py-2 rounded-xl border flex flex-col items-center cursor-pointer hover:border-amber-500"
                          style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                        >
                          <span className="font-thai text-2xl">{v.g}</span>
                          <span className="font-mono text-xs" style={{ color: 'var(--t-muted)' }}>
                            {soundOf(v)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {hasNextStop && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (run.stop as number) + 1;
                      setActiveStop(nextIdx);
                      setView('learn');
                    }}
                    className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                  >
                    {t('Next stop', 'Étape suivante')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startSession(run.stop)}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm border inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                >
                  <RotateCcw className="w-4 h-4" />
                  {t('Sail again', 'Rejouer')}
                </button>
                <button
                  type="button"
                  onClick={() => setView('home')}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm border cursor-pointer"
                  style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
                >
                  {t('All stops', 'Toutes les étapes')}
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* VOWEL DETAIL MODAL */}
      {detailVowel && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailVowel(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-xl"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => void playVowelAudio(detailVowel, true)}
                  className="font-thai text-4xl font-semibold w-16 h-16 rounded-xl flex items-center justify-center cursor-pointer"
                  style={{ background: 'var(--t-surface-alt)', color: 'var(--t-red)' }}
                >
                  {detailVowel.g}
                </button>
                <div>
                  <div className="font-mono text-2xl font-bold">{soundOf(detailVowel)}</div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--t-gold)' }}>
                    {vowelTypeLabel(detailVowel)} · {t(`Strength ${lv(detailVowel.id)}/5`, `Niveau ${lv(detailVowel.id)}/5`)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailVowel(null)}
                className="p-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--t-border)' }}
                aria-label={t('Close', 'Fermer')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm leading-relaxed" style={{ color: 'var(--t-muted)' }}>
              {hintOf(detailVowel)}
            </p>

            {detailVowel.w.length > 0 && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--t-border)' }}>
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                  {t('Example words', 'Mots d’exemple')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {detailVowel.w.map((w) => (
                    <button
                      key={w.th}
                      type="button"
                      onClick={() => void playWordAudio(w.th, true)}
                      className="px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1.5 cursor-pointer hover:border-amber-500"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <Volume2 className="w-3 h-3" style={{ color: 'var(--t-gold)' }} />
                      <span className="font-thai text-base font-semibold">{w.th}</span>
                      <span className="font-mono">{wordPh(w)}</span>
                      <span style={{ color: 'var(--t-muted)' }}>· {wordMean(w)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VOWEL RULES MODAL */}
      {rulesOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRulesOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--t-border)' }}>
              <h2 className="font-display text-2xl font-bold">
                {t('Four rules that explain the rest', 'Quatre règles qui expliquent le reste')}
              </h2>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="p-1.5 rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--t-border)' }}
                aria-label={t('Close', 'Fermer')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              {rulesList.map(([title, body], idx) => (
                <div
                  key={title}
                  className="p-4 rounded-xl border space-y-1"
                  style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                >
                  <div className="font-semibold text-sm" style={{ color: 'var(--t-gold)' }}>
                    {idx + 1}. {title}
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--t-text)' }}>
                    {body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
