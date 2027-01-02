import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Coins,
  Delete,
  HelpCircle,
  Keyboard,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import { useThai } from '../context/ThaiContext';
import foodStallRaw from '../data/food-stall.json';
import { playThaiAudio, stopThaiAudio } from '../lib/audio';

interface RawDistrict {
  n: string;
  t: string;
  l: [string, string, string?, string?][];
  w: [string, string, string, string?][];
}

interface FoodStallJson {
  D: RawDistrict[];
  FRD: [string, string][];
  FRL: Record<string, [string, string?]>;
  FRW: Record<string, [string, string, string?]>;
  FRI: Record<string, [string, string]>;
  ITEMS: [string, string, string, string, number][];
  KB: string[][];
  ROUNDS: [number, number, number, number][];
}

interface WordInfo {
  t: string;
  r: string;
  e: string;
  note?: string;
  d: number;
}

interface LetterInfo {
  c: string;
  s: string;
  tip: string;
  ex?: string;
  d: number;
}

interface StallState {
  m: Record<string, number>;
  l: Record<string, number>;
  s: Record<string, number>;
  p: { a: number; b: number };
  earned: number;
  spent: number;
  items: string[];
  d: number;
  clock: boolean;
  sign: boolean;
  full: boolean;
}

interface ShiftItem {
  t: string;
  x?: string;
  y?: string;
  pat?: 'a' | 'b';
  second?: boolean;
  flip?: boolean;
}

type ShiftStep = 'intro' | 'bigIntro' | 'big' | 'read' | 'type' | 'letter' | 'end';

const RAW = foodStallRaw as unknown as FoodStallJson;
const STORAGE_KEY = 'thai-stall';
const PLAIN_WORDS = new Set('ต้ม ยำ ย่าง หวาน ผัด ทอด ร้อน เย็น เผ็ด เค็ม อร่อย เปรี้ยว'.split(' '));

const KB_PARSED: [string, string, string][][] = RAW.KB.map((row) =>
  row.map((entry) => {
    const [code, pair] = entry.split(' ');
    const chars = [...pair];
    return [code, chars[0], chars[1]];
  })
);
const KB_BY_CODE: Record<string, [string, string, string]> = Object.fromEntries(
  KB_PARSED.flat().map((k) => [k[0], k])
);

const PEOPLE: [string, string, string, number][] = [
  ['#f2b98a', '#2a1a1a', '#2b8fd6', 0],
  ['#c98857', '#181214', '#ffffff', 1],
  ['#f6cfa9', '#7a3b1c', '#23a279', 2],
  ['#a86a41', '#120d0d', '#f08a24', 0],
  ['#f0c39a', '#d9d5d2', '#7a4fc0', 3],
  ['#e0a474', '#1b1216', '#e8432f', 2],
];

function markChar(c: string): string {
  return /^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]$/.test(c) ? `◌${c}` : c;
}

// Canonical Thai spelling check: normalizes เเ→แ, ำ+tone order, and combining mark order
function canon(s: string): string {
  return s
    .replace(/เเ/g, 'แ')
    .replace(/ำ([่-๋])/g, '$1ำ')
    .replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+/g, (r) =>
      [...r]
        .sort((a, b) => (/[่-๋]/.test(a) ? 1 : 0) - (/[่-๋]/.test(b) ? 1 : 0))
        .join('')
    );
}

function splitChars(t: string): string[] {
  return [...canon(t)];
}

function mix<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function todayNum(): number {
  const d = new Date();
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5);
}

const DEFAULT_STALL: StallState = {
  m: {},
  l: {},
  s: {},
  p: { a: 0, b: 0 },
  earned: 0,
  spent: 0,
  items: [],
  d: 0,
  clock: true,
  sign: false,
  full: false,
};

function loadStallState(): StallState {
  const out: StallState = {
    ...DEFAULT_STALL,
    m: {},
    l: {},
    s: {},
    p: { a: 0, b: 0 },
    items: [],
  };
  try {
    const o = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (o && typeof o === 'object') {
      if (o.m) for (const k of Object.keys(o.m)) out.m[k] = Math.max(0, Math.min(3, Number(o.m[k]) || 0));
      if (o.l) for (const k of Object.keys(o.l)) out.l[k] = Math.max(0, Math.min(3, Number(o.l[k]) || 0));
      if (o.s) for (const k of Object.keys(o.s)) out.s[k] = Number(o.s[k]) || 0;
      if (o.p) {
        out.p.a = Number(o.p.a) || 0;
        out.p.b = Number(o.p.b) || 0;
      }
      out.earned = Math.max(0, Number(o.earned) || 0);
      out.spent = Math.max(0, Number(o.spent) || 0);
      if (Array.isArray(o.items)) {
        out.items = o.items.filter((id: string) => RAW.ITEMS.some((it) => it[0] === id));
      }
      if (typeof o.d === 'number' && RAW.D[o.d]) out.d = o.d;
      if (typeof o.clock === 'boolean') out.clock = o.clock;
      if (typeof o.sign === 'boolean') out.sign = o.sign;
      if (typeof o.full === 'boolean') out.full = o.full;
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

function saveStallState(st: StallState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch {
    // ignore
  }
}

export default function FoodStallPage() {
  const { lang, t, recordQuizAnswer } = useThai();
  const isFr = lang === 'fr';

  const [stall, setStall] = useState<StallState>(() => loadStallState());

  // Localized dataset computed cleanly from food-stall.json + FRD/FRL/FRW/FRI
  const { districts, wordsMap, lettersMap, shopItems } = useMemo(() => {
    const dList = RAW.D.map((d, idx) => {
      const [name, theme] = isFr ? RAW.FRD[idx] : [d.n, d.t];
      const letters: LetterInfo[] = d.l.map((l) => {
        const fr = isFr ? RAW.FRL[l[0]] : undefined;
        return {
          c: l[0],
          s: fr ? fr[0] : l[1],
          tip: fr ? fr[1] || '' : l[2] || '',
          ex: l[3],
          d: idx,
        };
      });
      const words: WordInfo[] = d.w.map((w) => {
        const fr = isFr ? RAW.FRW[w[0]] : undefined;
        return {
          t: w[0],
          r: fr ? fr[0] : w[1],
          e: fr ? fr[1] : w[2],
          note: fr ? fr[2] : w[3],
          d: idx,
        };
      });
      return { n: name, t: theme, l: letters, w: words };
    });

    const wMap: Record<string, WordInfo> = {};
    const lMap: Record<string, LetterInfo> = {};
    dList.forEach((d) => {
      d.w.forEach((w) => {
        wMap[w.t] = w;
      });
      d.l.forEach((l) => {
        lMap[l.c] = l;
      });
    });
    Object.values(lMap).forEach((l) => {
      if (!l.ex && !/[๐-๙]/.test(l.c)) {
        const found = Object.values(wMap).find((w) => w.t.includes(l.c));
        if (found) l.ex = found.t;
      }
    });

    const items = RAW.ITEMS.map(([id, thai, romEn, en, price]) => {
      const fr = isFr ? RAW.FRI[id] : undefined;
      return {
        id,
        thai,
        rom: fr ? fr[0] : romEn,
        label: fr ? fr[1] : en,
        price,
      };
    });

    return { districts: dList, wordsMap: wMap, lettersMap: lMap, shopItems: items };
  }, [isFr]);

  const updateStall = useCallback((updater: (prev: StallState) => StallState) => {
    setStall((prev) => {
      const next = updater(prev);
      saveStallState(next);
      return next;
    });
  }, []);

  const cash = stall.earned - stall.spent;
  const fmtBaht = useCallback(
    (n: number) => `${n.toLocaleString(lang)}${isFr && n > 1 ? ' bahts' : ' baht'}`,
    [lang, isFr]
  );

  const isDish = useCallback(
    (word: string) => Boolean(wordsMap[word] && wordsMap[word].d < 5 && !PLAIN_WORDS.has(word)),
    [wordsMap]
  );

  // Active shift state
  const [mode, setMode] = useState<'home' | 'stall' | 'letters'>('home');
  const [queue, setQueue] = useState<ShiftItem[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [step, setStep] = useState<ShiftStep>('intro');
  const [shiftBaht, setShiftBaht] = useState(0);
  const [cleanCount, setCleanCount] = useState(0);
  const [reviewList, setReviewList] = useState<string[]>([]);

  // Per-customer state
  const [wordLevel, setWordLevel] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [slipCount, setSlipCount] = useState(0);
  const [typeTries, setTypeTries] = useState(0);
  const [halfPay, setHalfPay] = useState(false);
  const [typed, setTyped] = useState('');
  const [shiftKey, setShiftKey] = useState(false);
  const [miniKeys, setMiniKeys] = useState<string[]>([]);
  const [mcOptions, setMcOptions] = useState<string[]>([]);
  const [readAskSound, setReadAskSound] = useState(false);
  const [mcPicked, setMcPicked] = useState<string | null>(null);
  const [traySelected, setTraySelected] = useState<string[]>([]);
  const [trayLocked, setTrayLocked] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'good' | 'miss'; text: string } | null>(null);
  const [servedDone, setServedDone] = useState(false);
  const [customerMood, setCustomerMood] = useState<-1 | 0 | 1>(1);
  const [timeLeft, setTimeLeft] = useState(1);

  const timerRef = useRef<number | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setTimeLeft(1);
    if (!stall.clock) return;
    timerRef.current = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 0.0125));
    }, 500);
  }, [stall.clock, stopTimer]);

  useEffect(() => () => {
    stopTimer();
    stopThaiAudio();
  }, [stopTimer]);

  const currentQ = queue[qIdx] ?? null;
  const currentWord = currentQ && mode === 'stall' ? wordsMap[currentQ.t] : null;
  const currentLetter = currentQ && mode === 'letters' ? lettersMap[currentQ.t] : null;

  const fullSentenceParts = useCallback(
    (q: ShiftItem, personIdx: number) => {
      if (!q.x || !q.y) return [];
      const X = wordsMap[q.x];
      const Y = wordsMap[q.y];
      if (!X || !Y) return [];
      const isWoman = PEOPLE[personIdx % PEOPLE.length][3] === 2;
      const polite: [string, string, string] = isWoman
        ? ['ค่ะ', t('khâ', 'kHâ'), t('polite ending (women)', 'formule polie (femmes)')]
        : ['ครับ', t('khráp', 'kHráp'), t('polite ending (men)', 'formule polie (hommes)')];
      return q.pat === 'a'
        ? [
            ['ขอ', t('khɔ̌ɔ', 'kHɔ̌ɔ'), t('may I have', 'je voudrais')],
            [X.t, X.r, X.e],
            ['กับ', 'kàp', t('and', 'et')],
            [Y.t, Y.r, Y.e],
            polite,
          ]
        : [
            ['เอา', 'ao', t("I'll take", 'je prends')],
            [X.t, X.r, X.e],
            ['ไม่เอา', t('mâi ao', 'mâï ao'), t("I don't want", 'je ne veux pas')],
            [Y.t, Y.r, Y.e],
            polite,
          ];
    },
    [wordsMap, t]
  );

  const fullSentenceText = useCallback(
    (q: ShiftItem, personIdx: number) =>
      fullSentenceParts(q, personIdx)
        .map((p, idx) => (q.pat === 'b' && idx === 2 ? ' ' : '') + p[0])
        .join(''),
    [fullSentenceParts]
  );

  const prepareTypeStep = useCallback(
    (wordText: string, lvl: number) => {
      const w = wordsMap[wordText];
      if (!w) return;
      const need = [...new Set(splitChars(w.t))];
      const maxD = Math.max(stall.d, w.d);
      const extraPool = Object.values(lettersMap)
        .filter((l) => l.d <= maxD && [...l.c].length === 1 && !/[๐-๙]/.test(l.c) && !need.includes(l.c))
        .map((l) => l.c);
      const extras = mix(extraPool).slice(0, Math.max(2, 12 - need.length));
      setMiniKeys([...need, ...extras].sort());
      setWordLevel(lvl);
      setTyped('');
      setShiftKey(false);
      setFeedback(null);
      setServedDone(false);
      setTypeTries(0);
      setStep('type');
      startTimer();
    },
    [wordsMap, lettersMap, stall.d, startTimer]
  );

  const prepareReadStep = useCallback(
    (wordText: string, lvl: number) => {
      const w = wordsMap[wordText];
      if (!w) return;
      const askSound = lvl > 1 && Math.random() < 0.5;
      const distPool = Object.values(wordsMap).filter((x) => x.d === w.d && x.t !== w.t);
      const seen = new Set<string>([askSound ? w.r : w.e]);
      const opts = [w.t];
      for (const cand of mix(distPool)) {
        if (opts.length >= 4) break;
        const val = askSound ? cand.r : cand.e;
        if (!seen.has(val)) {
          seen.add(val);
          opts.push(cand.t);
        }
      }
      setReadAskSound(askSound);
      setMcOptions(mix(opts));
      setMcPicked(null);
      setFeedback(null);
      setStep('read');
      startTimer();
    },
    [wordsMap, startTimer]
  );

  const prepareBigStep = useCallback(
    (q: ShiftItem) => {
      if (!q.x || !q.y) return;
      const topD = Math.max(wordsMap[q.x].d, wordsMap[q.y].d);
      const near = Object.keys(wordsMap).filter(
        (w) => isDish(w) && w !== q.x && w !== q.y && wordsMap[w].d <= topD
      );
      const opts = mix([q.x, q.y, ...mix(near).slice(0, 4)]);
      setMcOptions(opts);
      setTraySelected([]);
      setTrayLocked(false);
      setFeedback(null);
      setStep('big');
      startTimer();
    },
    [wordsMap, isDish, startTimer]
  );

  const prepareLetterStep = useCallback(
    (q: ShiftItem) => {
      const l = lettersMap[q.t];
      if (!l) return;
      const isDigit = /[๐-๙]/.test(l.c);
      const pool = Object.values(lettersMap).filter(
        (x) => x.d <= Math.max(1, l.d) && /[๐-๙]/.test(x.c) === isDigit && x.c !== l.c
      );
      const seen = new Set<string>([l.s]);
      const opts = [l.c];
      for (const cand of mix(pool)) {
        if (opts.length >= 4) break;
        if (!seen.has(cand.s)) {
          seen.add(cand.s);
          opts.push(cand.c);
        }
      }
      setMcOptions(mix(opts));
      setMcPicked(null);
      setFeedback(null);
      setStep('letter');
      startTimer();
    },
    [lettersMap, startTimer]
  );

  const enterCustomer = useCallback(
    (kind: 'stall' | 'letters', list: ShiftItem[], idx: number, curStall: StallState) => {
      stopTimer();
      if (idx >= list.length) {
        setStep('end');
        setCustomerMood(1);
        return;
      }
      const q = list[idx];
      setQIdx(idx);
      setMissCount(0);
      setSlipCount(0);
      setHalfPay(false);
      setTyped('');
      setServedDone(false);
      setFeedback(null);
      setCustomerMood(0);

      if (kind === 'letters') {
        prepareLetterStep(q);
        return;
      }

      if (q.pat && q.x && q.y) {
        if (curStall.p[q.pat] > 0) {
          prepareBigStep(q);
        } else {
          setStep('bigIntro');
        }
        return;
      }

      const lvl = curStall.m[q.t] || 0;
      setWordLevel(lvl);
      if (lvl > 0) {
        prepareReadStep(q.t, lvl);
      } else {
        setStep('intro');
      }
    },
    [stopTimer, prepareLetterStep, prepareBigStep, prepareReadStep]
  );

  const startShift = useCallback(
    (kind: 'stall' | 'letters', overrideDistrict?: number) => {
      stopThaiAudio();
      const dIdx = overrideDistrict !== undefined ? overrideDistrict : stall.d;
      const dist = districts[dIdx];
      let qList: ShiftItem[] = [];

      if (kind === 'letters') {
        const ls = mix(dist.l.map((l) => l.c)).sort(
          (a, b) => (stall.l[a] || 0) - (stall.l[b] || 0)
        );
        qList = ls.slice(0, 10).map((c, idx) => ({ t: c, flip: idx % 2 === 1 }));
      } else {
        const over = (w: string) =>
          todayNum() - (stall.s[w] || 0) - [0, 0, 1, 4][stall.m[w] || 0];
        const fresh = dist.w
          .map((w) => w.t)
          .filter((w) => !stall.m[w])
          .slice(0, 3);
        const known = Object.keys(wordsMap).filter((w) => Boolean(stall.m[w]));
        const plan = ['RRRRRRRR', 'aRaRRRRR', 'aRabRbRR', 'abaRcbRc'][fresh.length];
        const rev = mix(known).sort((a, b) => over(b) - over(a));

        for (const ch of plan) {
          const word = ch === 'R' ? rev.shift() : fresh[ch.charCodeAt(0) - 97];
          if (word) qList.push({ t: word });
        }
        // Fallback if user has 0 fresh and 0 known (shouldn't happen)
        if (qList.length === 0) {
          qList = dist.w.slice(0, 6).map((w) => ({ t: w.t }));
        }

        // Last customer orders in a full sentence
        const nowDishes = mix([...new Set(qList.map((q) => q.t))].filter(isDish));
        const allDishes = [
          ...nowDishes,
          ...mix(known.filter((w) => isDish(w) && !nowDishes.includes(w))),
        ];
        if (allDishes.length >= 2) {
          const pat: 'a' | 'b' = stall.p.a > 1 && Math.random() < 0.5 ? 'b' : 'a';
          qList.push({ t: allDishes[0], x: allDishes[0], y: allDishes[1], pat, second: false });
        }
      }

      setMode(kind);
      setQueue(qList);
      setShiftBaht(0);
      setCleanCount(0);
      setReviewList([]);
      enterCustomer(kind, qList, 0, stall);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [stall, districts, wordsMap, isDish, enterCustomer]
  );

  const finishShift = useCallback(
    (earnedThisShift: number) => {
      stopTimer();
      updateStall((prev) => ({ ...prev, earned: prev.earned + earnedThisShift }));
      setStep('end');
      setCustomerMood(1);
    },
    [stopTimer, updateStall]
  );

  const goNextCustomer = useCallback(
    (nextBaht = shiftBaht) => {
      if (qIdx + 1 >= queue.length) {
        finishShift(nextBaht);
      } else {
        enterCustomer(mode === 'letters' ? 'letters' : 'stall', queue, qIdx + 1, stall);
      }
    },
    [qIdx, queue, finishShift, shiftBaht, enterCustomer, mode, stall]
  );

  const handleServed = useCallback(
    (finalTyped: string) => {
      if (!currentQ || !currentWord || servedDone) return;
      stopTimer();
      setServedDone(true);
      setTyped(finalTyped);

      const clean = missCount === 0;
      const more = currentQ.pat === 'a' && !currentQ.second;
      const pay = (halfPay ? 15 : 30) + (stall.clock && clean ? Math.round(timeLeft * 20) : 0);
      const prevM = stall.m[currentWord.t] || 0;
      const nextM = wordLevel
        ? clean
          ? Math.min(3, Math.max(prevM, wordLevel - 1) + 1)
          : Math.max(1, prevM - 1)
        : 1;

      updateStall((prev) => {
        const nextL = { ...prev.l };
        for (const ch of splitChars(currentWord.t)) {
          if (lettersMap[ch] && !nextL[ch]) nextL[ch] = 1;
        }
        return {
          ...prev,
          m: { ...prev.m, [currentWord.t]: nextM },
          s: { ...prev.s, [currentWord.t]: todayNum() },
          l: nextL,
        };
      });

      recordQuizAnswer(clean, currentWord.t);
      void playThaiAudio(currentWord.t);

      const nextShiftBaht = shiftBaht + pay;
      setShiftBaht(nextShiftBaht);
      const nextSlip = clean ? slipCount : slipCount + 1;
      setSlipCount(nextSlip);
      if (!more && (currentQ.pat ? nextSlip === 0 : clean)) {
        setCleanCount((c) => c + 1);
      }
      if (!clean && !reviewList.includes(currentWord.t)) {
        setReviewList((r) => [...r, currentWord.t]);
      }
      setCustomerMood(1);
      setFeedback({
        kind: 'good',
        text: `${t('Served!', 'Servi !')} ${fmtBaht(pay)}${
          nextM === 3 && prevM < 3 ? t(' — word mastered!', ' — mot appris !') : ''
        }.${currentWord.note ? ` ${currentWord.note}` : ''}`,
      });
    },
    [
      currentQ,
      currentWord,
      servedDone,
      stopTimer,
      missCount,
      halfPay,
      stall.clock,
      stall.m,
      timeLeft,
      wordLevel,
      updateStall,
      lettersMap,
      recordQuizAnswer,
      shiftBaht,
      slipCount,
      reviewList,
      t,
      fmtBaht,
    ]
  );

  const editTyped = useCallback(
    (charOrBack: string | -1) => {
      if (step !== 'type' || servedDone || !currentWord) return;
      const nextVal =
        charOrBack === -1
          ? [...typed].slice(0, -1).join('')
          : [...typed].length < 24
            ? typed + charOrBack
            : typed;
      setTyped(nextVal);
      setFeedback(null);
      if (canon(nextVal) === canon(currentWord.t)) {
        handleServed(nextVal);
      }
    },
    [step, servedDone, currentWord, typed, handleServed]
  );

  const matchPrefixCount = useCallback(() => {
    if (!currentWord) return 0;
    const a = splitChars(currentWord.t);
    const b = splitChars(typed);
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i;
  }, [currentWord, typed]);

  const handleServeCheck = useCallback(() => {
    if (servedDone || !currentWord) return;
    if (!typed) {
      setFeedback({ kind: 'miss', text: t('Type the word first.', 'Écrivez d’abord le mot.') });
      return;
    }
    if (canon(typed) === canon(currentWord.t)) {
      handleServed(typed);
      return;
    }
    const nextTries = typeTries + 1;
    setMissCount((m) => m + 1);
    setTypeTries(nextTries);
    setCustomerMood(-1);

    const a = splitChars(currentWord.t);
    const n = matchPrefixCount();
    if (nextTries > 1) {
      setFeedback({
        kind: 'miss',
        text: t(`Here is the word: ${currentWord.t} — copy it.`, `Voici le mot : ${currentWord.t} — recopiez-le.`),
      });
    } else if (n >= a.length) {
      setFeedback({
        kind: 'miss',
        text: t('You have an extra character at the end.', 'Il y a une lettre de trop à la fin.'),
      });
    } else if (n > 0) {
      setFeedback({
        kind: 'miss',
        text: t(
          `The first ${n === 1 ? 'letter is' : `${n} letters are`} right. Check what comes next.`,
          `${n === 1 ? 'La première lettre est juste' : `Les ${n} premières lettres sont justes`}. Vérifiez la suite.`
        ),
      });
    } else {
      setFeedback({
        kind: 'miss',
        text: t('The first letter is different. Try again.', 'La première lettre est différente. Essayez encore.'),
      });
    }
  }, [servedDone, currentWord, typed, handleServed, typeTries, matchPrefixCount, t]);

  const handleHint = useCallback(() => {
    if (servedDone || !currentWord) return;
    const a = splitChars(currentWord.t);
    const n = matchPrefixCount();
    if (n >= a.length) return;
    setMissCount((m) => m + 1);
    setHalfPay(true);
    const nextVal = a.slice(0, n + 1).join('');
    setTyped(nextVal);
    setFeedback(null);
    if (canon(nextVal) === canon(currentWord.t)) {
      handleServed(nextVal);
    }
  }, [servedDone, currentWord, matchPrefixCount, handleServed]);

  // Physical keyboard support during typing & MC
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode === 'home' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (step === 'type' && !servedDone) {
        if (e.key === 'Backspace') {
          e.preventDefault();
          editTyped(-1);
        } else if (e.key === 'Enter') {
          if ((document.activeElement as HTMLElement | null)?.tagName !== 'BUTTON') {
            e.preventDefault();
            handleServeCheck();
          }
        } else if (/^[\u0E01-\u0E5B]$/.test(e.key)) {
          e.preventDefault();
          editTyped(e.key);
        } else if (stall.full && KB_BY_CODE[e.code] && e.key.length === 1) {
          e.preventDefault();
          editTyped(KB_BY_CODE[e.code][e.shiftKey ? 2 : 1]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, step, servedDone, stall.full, editTyped, handleServeCheck]);

  const activeDistrict = districts[stall.d] || districts[0];
  const dueCount = useMemo(() => {
    const td = todayNum();
    return Object.keys(wordsMap).filter(
      (w) => stall.m[w] && td - (stall.s[w] || 0) - [0, 0, 1, 4][stall.m[w] || 0] > 0
    ).length;
  }, [wordsMap, stall.m, stall.s]);

  const levelLabels = isFr
    ? ['nouveau', 'vu', 'presque su', 'appris']
    : ['new', 'seen', 'nearly there', 'learned'];

  const hasItem = (id: string) => stall.items.includes(id);

  // Person in the SVG scene
  const activePerson = PEOPLE[(mode === 'home' ? 0 : qIdx) % PEOPLE.length];
  const thaiFontStyle = stall.sign
    ? { fontFamily: "'Plus Jakarta Sans', 'Noto Sans Thai', system-ui, sans-serif" }
    : undefined;

  return (
    <div>
      {/* Bangkok Street Food Stall Scene Header */}
      <section
        className="relative overflow-hidden border-b-4"
        style={{
          borderColor: 'var(--t-gold)',
          background: 'linear-gradient(180deg, #271522 0%, #5c193a 58%, #3c142a 100%)',
        }}
      >
        {/* Top HUD Bar */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-white">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-amber-300" />
            <span>
              {mode === 'home'
                ? t('Thai Food Stall', 'Au marché · Stand Thaï')
                : step === 'end'
                  ? t('Stall closed', 'Stand fermé')
                  : `${mode === 'letters' ? t('Letter', 'Lettre') : t('Customer', 'Client')} ${qIdx + 1} ${t('of', 'sur')} ${queue.length}`}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/40 text-amber-300 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              {fmtBaht(mode === 'home' || step === 'end' ? cash : shiftBaht)}
            </span>
            {mode !== 'home' && step !== 'end' && (
              <button
                type="button"
                onClick={() => {
                  stopTimer();
                  stopThaiAudio();
                  updateStall((prev) => ({ ...prev, earned: prev.earned + shiftBaht }));
                  setMode('home');
                }}
                className="px-3 py-1 rounded-full border border-white/30 text-white hover:bg-white/15 cursor-pointer"
              >
                {t('Close stall', 'Fermer')}
              </button>
            )}
          </div>
        </div>

        {/* Home Hero Copy */}
        {mode === 'home' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-3 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-amber-50 leading-tight">
                {t('Run a Bangkok Food Stall in Thai', 'Tenez un stand à Bangkok en thaï')}
              </h1>
              <p className="text-sm sm:text-base text-rose-100/90 max-w-xl">
                {t(
                  '6 districts · 77 real menu & market words. Read each order, type the ticket on a Thai keyboard, and spend your baht decorating your stall.',
                  '6 quartiers · 77 mots réels de cuisine et de marché. Lisez chaque commande, tapez le ticket au clavier thaï et décorez votre stand avec vos bahts.'
                )}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => startShift('stall')}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm shadow-md inline-flex items-center gap-2 cursor-pointer"
                  style={{ background: '#ffd02e', color: '#271522' }}
                >
                  <Sparkles className="w-4 h-4" />
                  {t(`Open the stall (${activeDistrict.n})`, `Ouvrir le stand (${activeDistrict.n})`)}
                </button>
                <button
                  type="button"
                  onClick={() => startShift('letters')}
                  className="px-4 py-2.5 rounded-xl font-semibold text-sm border border-white/35 text-white hover:bg-white/15 cursor-pointer"
                >
                  {t('Quiet letter quiz', 'Quiz de lettres, au calme')}
                </button>
              </div>
              {dueCount > 0 && (
                <p className="text-xs font-semibold text-amber-300 pt-1">
                  {dueCount === 1
                    ? t('1 word is ready for review.', '1 mot est à réviser.')
                    : t(`${dueCount} words are ready for review.`, `${dueCount} mots sont à réviser.`)}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Illustrated Stall + Customer SVG + Speech Bubble */}
        <div className="relative max-w-6xl mx-auto">
          {mode !== 'home' && step !== 'end' && (
            <div className="relative z-10 flex justify-center px-4 pt-2">
              <div className="bg-white text-stone-900 rounded-2xl px-6 py-3 shadow-lg text-center max-w-lg w-full sm:w-auto">
                {step === 'intro' && currentWord && (
                  <>
                    <div className="font-thai text-4xl font-bold" style={thaiFontStyle}>
                      {currentWord.t}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      {t('a new word for you', 'un nouveau mot pour vous')}
                    </div>
                  </>
                )}
                {(step === 'bigIntro' || step === 'big') && currentQ && (
                  <div className="font-thai text-2xl sm:text-3xl font-bold leading-snug" style={thaiFontStyle}>
                    {fullSentenceText(currentQ, qIdx)}
                  </div>
                )}
                {step === 'read' && currentWord && (
                  <div className="font-thai text-4xl sm:text-5xl font-bold" style={thaiFontStyle}>
                    {currentWord.t}
                  </div>
                )}
                {step === 'type' && currentWord && (
                  <>
                    {wordLevel === 0 || typeTries > 1 || servedDone ? (
                      <>
                        <div className="font-thai text-4xl font-bold" style={thaiFontStyle}>
                          {currentWord.t}
                        </div>
                        <div className="text-xs text-stone-500">
                          {currentWord.r} · {currentWord.e}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-mono text-stone-500">{currentWord.r}</div>
                        <div className="text-xl font-bold">{currentWord.e}</div>
                      </>
                    )}
                  </>
                )}
                {step === 'letter' && currentLetter && currentQ && (
                  currentQ.flip ? (
                    <div className="text-2xl font-bold">{currentLetter.s}</div>
                  ) : (
                    <div className="font-thai text-5xl font-bold" style={thaiFontStyle}>
                      {markChar(currentLetter.c)}
                    </div>
                  )
                )}

                {stall.clock && (step === 'read' || step === 'type' || step === 'big' || step === 'letter') && !servedDone && !mcPicked && !trayLocked && (
                  <div className="h-1.5 rounded-full bg-rose-100 overflow-hidden mt-2">
                    <div
                      className="h-full bg-rose-600 transition-all duration-300"
                      style={{ width: `${timeLeft * 100}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <svg
            viewBox="220 60 760 355"
            className="w-full h-44 sm:h-56 block"
            preserveAspectRatio="xMidYMax meet"
            aria-label={t('A street food stall in Bangkok', 'Un stand de cuisine de rue à Bangkok')}
          >
            {/* Moon & skyline */}
            <circle cx="880" cy="145" r="56" fill="#ffd02e" opacity="0.9" />
            <g fill="#42122b">
              <rect x="240" y="210" width="90" height="180" />
              <rect x="340" y="250" width="70" height="140" />
              <rect x="700" y="190" width="85" height="200" />
              <rect x="795" y="235" width="95" height="155" />
              <rect x="900" y="200" width="90" height="190" />
            </g>
            {/* Street */}
            <rect x="180" y="382" width="860" height="40" fill="#2e1528" />
            <path d="M180 400 H1040" stroke="#ffd02e" strokeWidth="4" strokeDasharray="36 26" />

            {/* Stall structure */}
            <g>
              <rect x="330" y="196" width="10" height="150" fill="#fff" />
              <rect x="700" y="196" width="10" height="150" fill="#fff" />
              {/* Vendor */}
              <g transform="translate(520 0)">
                <path d="M-44 330v-60q0-26 44-26t44 26v60z" fill="#fff" />
                <rect x="-26" y="262" width="52" height="70" fill="#1f9e8c" />
                <circle cy="222" r="29" fill="#d8935f" />
                <path d="M-30 214q0-28 30-28t30 28q-30-12-60 0z" fill="#1b1114" />
                <path d="M-31 206h62" stroke="#ffd02e" strokeWidth="9" />
                <circle cx="-8" cy="224" r="3.6" fill="#2a1420" />
                <circle cx="12" cy="224" r="3.6" fill="#2a1420" />
                <path d="M-6 234q8 8 16 0" stroke="#2a1420" strokeWidth="3.4" fill="none" strokeLinecap="round" />
              </g>
              {/* Counter */}
              <rect x="316" y="312" width="410" height="76" rx="8" fill="#1f9e8c" />
              <rect x="306" y="300" width="430" height="18" rx="6" fill="#fff" />
              <g fill="#177d6f">
                <rect x="340" y="332" width="110" height="40" rx="5" />
                <rect x="466" y="332" width="110" height="40" rx="5" />
                <rect x="592" y="332" width="110" height="40" rx="5" />
              </g>
              {/* Wok & steam */}
              <path d="M350 272h92l-10 28h-72z" fill="#5a5f6b" />
              <path d="M346 268h100" stroke="#3b3f49" strokeWidth="8" strokeLinecap="round" />
              <g fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" opacity="0.75">
                <path d="M376 256q-10-10 0-20t0-20" />
                <path d="M412 256q-10-10 0-20t0-20" />
              </g>
              {/* Display case */}
              <rect x="598" y="252" width="96" height="48" rx="4" fill="#dff5ff" opacity="0.9" />
              <path d="M612 258v26M636 258v26M660 258v26M682 258v26" stroke="#d9762b" strokeWidth="12" strokeLinecap="round" />
              {/* Awning */}
              {Array.from({ length: 10 }, (_, idx) => (
                <path
                  key={idx}
                  d={`M${296 + idx * 45} 176h45v34q-22 24-45 0z`}
                  fill={idx % 2 ? '#fff' : '#ffd02e'}
                />
              ))}
              <path d="M318 150h406l22 28H296z" fill="#ffd02e" />

              {/* Unlocked shop upgrades */}
              {hasItem('neon') && (
                <g>
                  <rect x="430" y="96" width="190" height="58" rx="12" fill="#35102a" stroke="#ffd02e" strokeWidth="2" />
                  <text x="525" y="137" textAnchor="middle" fontSize="38" fill="#ffd02e" fontWeight="700">
                    อร่อย
                  </text>
                </g>
              )}
              {hasItem('lantern') &&
                [318, 722].map((x) => (
                  <g key={x}>
                    <path d={`M${x} 206v22`} stroke="#35102a" strokeWidth="3" />
                    <ellipse cx={x} cy={248} rx="23" ry="21" fill="#ef3b2d" />
                    <path d={`M${x - 12} 230h24M${x - 12} 266h24M${x} 267v16`} stroke="#ffd02e" strokeWidth="5" />
                  </g>
                ))}
              {hasItem('plant') &&
                [270, 765].map((x) => (
                  <g key={x}>
                    <path d={`M${x - 22} 360h44l-7 32h-30z`} fill="#c2552d" />
                    <g fill="#1c8a4d">
                      <ellipse cx={x} cy={326} rx="12" ry="36" />
                      <ellipse cx={x - 18} cy={338} rx="10" ry="28" transform={`rotate(-30 ${x - 18} 338)`} />
                      <ellipse cx={x + 18} cy={338} rx="10" ry="28" transform={`rotate(30 ${x + 18} 338)`} />
                    </g>
                  </g>
                ))}
              {hasItem('flower') && (
                <g>
                  <path d="M560 278h26l-4 24h-18z" fill="#2b8fd6" />
                  {[
                    [562, 262],
                    [575, 250],
                    [588, 262],
                  ].map(([x, y], idx) => (
                    <g key={idx}>
                      <circle cx={x} cy={y} r="10" fill="#fff" />
                      <circle cx={x} cy={y} r="4.5" fill="#f08a24" />
                    </g>
                  ))}
                </g>
              )}
              {hasItem('cat') && (
                <g transform="translate(655 392)">
                  <path d="M-24 0q-4-42 18-44t22 44z" fill="#f08a24" />
                  <circle cx="-4" cy="-52" r="18" fill="#f08a24" />
                  <path d="M-20-58l2-20 13 11zM12-58l-2-20-13 11z" fill="#f08a24" />
                  <path d="M16-6q24-4 16-32" stroke="#f08a24" strokeWidth="7" fill="none" strokeLinecap="round" />
                  <circle cx="-10" cy="-53" r="2.5" fill="#2a1420" />
                  <circle cx="3" cy="-53" r="2.5" fill="#2a1420" />
                </g>
              )}
            </g>

            {/* Customer */}
            <g transform="translate(860 0)">
              <rect x="-32" y="325" width="26" height="75" rx="9" fill="#35304f" />
              <rect x="6" y="325" width="26" height="75" rx="9" fill="#35304f" />
              <path d="M-46 346V250q0-34 46-34t46 34v96z" fill={activePerson[2]} />
              <path d="M-44 260q-32 24-44 50" stroke={activePerson[0]} strokeWidth="16" strokeLinecap="round" fill="none" />
              <path d="M44 260q16 38 4 70" stroke={activePerson[0]} strokeWidth="16" strokeLinecap="round" fill="none" />
              <rect x="-13" y="200" width="26" height="26" fill={activePerson[0]} />
              <circle cy="170" r="41" fill={activePerson[0]} />
              <path d="M-43 168q-4-52 43-52t43 52q-20-6-28-24-20 22-58 24z" fill={activePerson[1]} />
              <circle cx="-21" cy="172" r="4.8" fill="#2a1420" />
              <circle cx="7" cy="172" r="4.8" fill="#2a1420" />
              <path
                d={
                  customerMood > 0
                    ? 'M-22 188q15 18 30 0z'
                    : customerMood < 0
                      ? 'M-20 198q13-12 26 0'
                      : 'M-18 192q11 6 22 0'
                }
                fill={customerMood > 0 ? '#fff' : 'none'}
                stroke="#2a1420"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
        </div>
      </section>

      {/* MAIN BODY */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* HOME VIEW */}
        {mode === 'home' && (
          <div className="space-y-10">
            {/* 6 Districts */}
            <section className="space-y-4">
              <div>
                <h2 className="font-display italic text-2xl" style={{ color: 'var(--t-slate)' }}>
                  {t('Choose a district (6 districts · 77 words)', 'Choisissez un quartier (6 quartiers · 77 mots)')}
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--t-muted)' }}>
                  {t(
                    'Start with Ari. Each district introduces new letters and real Bangkok food & market words.',
                    'Commencez par Ari. Chaque quartier introduit de nouvelles lettres et de vrais mots de cuisine et de marché.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {districts.map((d, idx) => {
                  const learned = d.w.filter((w) => (stall.m[w.t] || 0) === 3).length;
                  const pct =
                    (d.w.reduce((sum, w) => sum + (stall.m[w.t] || 0), 0) / (d.w.length * 3)) * 100;
                  const selected = stall.d === idx;

                  return (
                    <button
                      key={d.n}
                      type="button"
                      onClick={() => updateStall((prev) => ({ ...prev, d: idx }))}
                      className="p-3 rounded-xl border text-left flex flex-col gap-1 cursor-pointer transition-all"
                      style={
                        selected
                          ? { background: 'var(--t-red)', borderColor: 'var(--t-red)', color: '#ffffff' }
                          : { background: 'var(--t-surface)', borderColor: 'var(--t-border)' }
                      }
                    >
                      <div className="font-semibold text-sm leading-tight">{d.n}</div>
                      <div className="text-[11px] opacity-80 leading-snug">{d.t}</div>
                      <div className="text-[11px] opacity-75 mt-auto pt-1 tabular-nums">
                        {learned}/{d.w.length} {t('learned', 'appris')}
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-black/15">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: selected ? '#ffd02e' : 'var(--t-gold)' }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active district preview */}
              <div
                className="p-5 rounded-2xl border space-y-5"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                    {t(`Letters in ${activeDistrict.n}`, `Lettres : ${activeDistrict.n}`)}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {activeDistrict.l.map((l) => (
                      <div
                        key={l.c}
                        className="px-3 py-2 rounded-xl border text-center min-w-[74px]"
                        style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                      >
                        <div className="font-thai text-2xl leading-snug" style={thaiFontStyle}>
                          {markChar(l.c)}
                        </div>
                        <div className="text-xs font-semibold">{l.s}</div>
                        {l.tip && (
                          <div className="text-[10px] leading-tight mt-0.5 max-w-[110px]" style={{ color: 'var(--t-muted)' }}>
                            {l.tip}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                    {t(`Words in ${activeDistrict.n} (tap to hear)`, `Mots : ${activeDistrict.n} (touchez pour écouter)`)}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {activeDistrict.w.map((w) => {
                      const m = stall.m[w.t] || 0;
                      return (
                        <button
                          key={w.t}
                          type="button"
                          onClick={() => void playThaiAudio(w.t)}
                          className="p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors hover:border-amber-500"
                          style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                        >
                          <div className="min-w-0">
                            <div className="font-thai text-xl font-semibold flex items-center gap-1.5" style={thaiFontStyle}>
                              <span>{w.t}</span>
                              <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--t-gold)' }} />
                            </div>
                            <div className="text-xs font-mono" style={{ color: 'var(--t-text)' }}>
                              {w.r}
                            </div>
                            <div className="text-xs truncate" style={{ color: 'var(--t-muted)' }}>
                              {w.e}
                            </div>
                          </div>
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                            style={
                              m === 3
                                ? { background: 'rgba(22, 163, 74, 0.14)', color: '#16a34a' }
                                : { background: 'var(--t-surface)', color: 'var(--t-muted)' }
                            }
                          >
                            {levelLabels[m]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => startShift('stall')}
                    className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                  >
                    <span>{t('Open the stall here', 'Ouvrir le stand ici')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startShift('letters')}
                    className="px-4 py-2.5 rounded-xl font-semibold text-sm border cursor-pointer"
                    style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                  >
                    {t('Quiet letter quiz', 'Quiz de lettres, au calme')}
                  </button>
                </div>
              </div>
            </section>

            {/* Decorate Your Stall Shop */}
            <section
              className="p-6 rounded-2xl border space-y-4"
              style={{ background: 'var(--t-surface)', borderColor: 'var(--t-gold)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display italic text-2xl flex items-center gap-2" style={{ color: 'var(--t-slate)' }}>
                    <ShoppingBag className="w-5 h-5" style={{ color: 'var(--t-gold)' }} />
                    {t('Decorate your stall', 'Décorez votre stand')}
                  </h2>
                  <p className="text-sm mt-0.5" style={{ color: 'var(--t-muted)' }}>
                    {t(
                      'Spend your earned baht. Each item appears on your Bangkok stall above.',
                      'Dépensez vos bahts gagnés. Chaque objet apparaît sur le stand plus haut.'
                    )}
                  </p>
                </div>
                <span
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold tabular-nums inline-flex items-center gap-1.5"
                  style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                >
                  <Coins className="w-4 h-4" />
                  {fmtBaht(cash)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {shopItems.map((it) => {
                  const owned = hasItem(it.id);
                  const canBuy = !owned && cash >= it.price;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      disabled={!canBuy}
                      onClick={() => {
                        if (!canBuy) return;
                        updateStall((prev) => ({
                          ...prev,
                          spent: prev.spent + it.price,
                          items: [...prev.items, it.id],
                        }));
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="p-4 rounded-xl border text-left flex flex-col gap-1 transition-all cursor-pointer disabled:cursor-default"
                      style={
                        owned
                          ? { background: 'rgba(22, 163, 74, 0.10)', borderColor: '#16a34a' }
                          : canBuy
                            ? { background: 'var(--t-gold-soft)', borderColor: 'var(--t-gold)' }
                            : { background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)', opacity: 0.72 }
                      }
                    >
                      <span className="font-thai text-2xl font-semibold" style={{ color: 'var(--t-red)' }}>
                        {it.thai}
                      </span>
                      <span className="font-semibold text-sm">{it.label}</span>
                      <span className="text-xs font-mono" style={{ color: 'var(--t-muted)' }}>
                        {it.rom}
                      </span>
                      <span
                        className="text-xs font-semibold mt-auto pt-2"
                        style={{ color: owned ? '#16a34a' : canBuy ? 'var(--t-gold)' : 'var(--t-muted)' }}
                      >
                        {owned
                          ? t('On your stall ✓', 'Sur votre stand ✓')
                          : canBuy
                            ? t(`Buy for ${fmtBaht(it.price)}`, `Acheter (${fmtBaht(it.price)})`)
                            : t(
                                `${fmtBaht(it.price)} (${(it.price - cash).toLocaleString(lang)} to go)`,
                                `${fmtBaht(it.price)} (manque ${(it.price - cash).toLocaleString(lang)})`
                              )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Settings */}
            <section className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => updateStall((prev) => ({ ...prev, sign: !prev.sign }))}
                className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                {stall.sign
                  ? t('Letters: street sign style', 'Lettres : style enseigne')
                  : t('Letters: book style, with loops', 'Lettres : style livre, avec boucles')}
              </button>
              <button
                type="button"
                onClick={() => updateStall((prev) => ({ ...prev, clock: !prev.clock }))}
                className="px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
              >
                <Clock className="w-3.5 h-3.5" />
                {stall.clock
                  ? t('Time pressure: on', 'Chronomètre : activé')
                  : t('Time pressure: off', 'Chronomètre : désactivé')}
              </button>
            </section>
          </div>
        )}

        {/* SHIFT PLAY AREA */}
        {mode !== 'home' && (
          <div
            className="max-w-3xl mx-auto p-5 sm:p-7 rounded-2xl border space-y-5 shadow-xs"
            style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
          >
            {/* INTRO STEP */}
            {step === 'intro' && currentWord && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">
                    {t('New word:', 'Nouveau mot :')} {currentWord.r} — {currentWord.e}
                  </h2>
                  <button
                    type="button"
                    onClick={() => void playThaiAudio(currentWord.t)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ background: 'var(--t-gold-soft)', color: 'var(--t-gold)' }}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {t('Hear word', 'Écouter')}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {splitChars(currentWord.t).map((ch, idx) => {
                    const info = lettersMap[ch];
                    const isNew = Boolean(info && !stall.l[ch]);
                    return (
                      <div
                        key={`${ch}-${idx}`}
                        className="px-3.5 py-2 rounded-xl border text-center min-w-[64px]"
                        style={{
                          background: 'var(--t-surface-alt)',
                          borderColor: isNew ? 'var(--t-gold)' : 'var(--t-border)',
                        }}
                      >
                        <div className="font-thai text-3xl leading-snug" style={thaiFontStyle}>
                          {markChar(ch)}
                        </div>
                        <div className="text-xs font-semibold">{info ? info.s : ''}</div>
                        {isNew && (
                          <div className="text-[10px] font-bold" style={{ color: 'var(--t-gold)' }}>
                            {t('new', 'nouveau')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {currentWord.note && (
                  <p className="text-sm italic" style={{ color: 'var(--t-muted)' }}>
                    {currentWord.note}
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => prepareTypeStep(currentWord.t, 0)}
                    className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                  >
                    {t('Type it', 'L’écrire')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWordLevel(2);
                      prepareReadStep(currentWord.t, 2);
                    }}
                    className="px-4 py-2.5 rounded-xl font-semibold text-sm border cursor-pointer"
                    style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                  >
                    {t('I know this one, test me', 'Je le connais, testez-moi')}
                  </button>
                </div>
              </div>
            )}

            {/* BIG SENTENCE INTRO */}
            {step === 'bigIntro' && currentQ && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  {currentQ.pat === 'a'
                    ? t('A full order', 'Une commande complète')
                    : t('A picky customer', 'Un client difficile')}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--t-muted)' }}>
                  {currentQ.pat === 'a'
                    ? t(
                        'Thai writes a sentence with no spaces between words. Here is how this order splits:',
                        'Le thaï écrit une phrase sans espace entre les mots. Voici comment celle-ci se découpe :'
                      )
                    : t(
                        'Watch for ไม่ (mâi, not). It turns the next word into something the customer refuses:',
                        'Attention à ไม่ (mâï, ne… pas) : ce qui suit est ce que le client refuse :'
                      )}
                </p>
                <div className="flex flex-wrap gap-2">
                  {fullSentenceParts(currentQ, qIdx).map(([th, ph, mean], idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2 rounded-xl border text-center"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <div className="font-thai text-2xl font-semibold" style={thaiFontStyle}>
                        {th}
                      </div>
                      <div className="text-xs font-mono font-bold">{ph}</div>
                      <div className="text-[11px]" style={{ color: 'var(--t-muted)' }}>
                        {mean}
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => prepareBigStep(currentQ)}
                  className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                  style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                >
                  {t('Take the order', 'Prendre la commande')}
                </button>
              </div>
            )}

            {/* BIG SENTENCE TRAY */}
            {step === 'big' && currentQ && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  {t('Tap everything this customer wants', 'Touchez tout ce que veut ce client')}
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {mcOptions.map((wKey) => {
                    const want = currentQ.pat === 'a' ? [currentQ.x!, currentQ.y!] : [currentQ.x!];
                    const selected = traySelected.includes(wKey);
                    let borderColor = 'var(--t-border)';
                    let bg = 'var(--t-surface-alt)';
                    if (trayLocked) {
                      if (want.includes(wKey)) {
                        borderColor = '#16a34a';
                        bg = 'rgba(22, 163, 74, 0.14)';
                      } else if (selected) {
                        borderColor = 'var(--t-red)';
                        bg = 'var(--t-red-soft)';
                      }
                    } else if (selected) {
                      borderColor = 'var(--t-gold)';
                      bg = 'var(--t-gold-soft)';
                    }
                    return (
                      <button
                        key={wKey}
                        type="button"
                        disabled={trayLocked}
                        onClick={() =>
                          setTraySelected((prev) =>
                            prev.includes(wKey) ? prev.filter((x) => x !== wKey) : [...prev, wKey]
                          )
                        }
                        className="p-3.5 rounded-xl border font-semibold text-sm cursor-pointer transition-colors disabled:cursor-default"
                        style={{ background: bg, borderColor }}
                      >
                        {wordsMap[wKey]?.e}
                      </button>
                    );
                  })}
                </div>

                {feedback && (
                  <p
                    className="text-sm font-semibold"
                    style={{ color: feedback.kind === 'good' ? '#16a34a' : 'var(--t-red)' }}
                  >
                    {feedback.text}
                  </p>
                )}

                {!trayLocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (traySelected.length === 0) {
                        setFeedback({
                          kind: 'miss',
                          text: t('Tap at least one dish.', 'Touchez au moins un produit.'),
                        });
                        return;
                      }
                      stopTimer();
                      setTrayLocked(true);
                      const want = currentQ.pat === 'a' ? [currentQ.x!, currentQ.y!] : [currentQ.x!];
                      const ok =
                        traySelected.length === want.length &&
                        want.every((w) => traySelected.includes(w));
                      setCustomerMood(ok ? 1 : -1);
                      if (ok) setShiftBaht((b) => b + 40);
                      else setSlipCount((s) => s + 1);
                      updateStall((prev) => ({
                        ...prev,
                        p: { ...prev.p, [currentQ.pat!]: prev.p[currentQ.pat!] + 1 },
                      }));
                      setFeedback({
                        kind: ok ? 'good' : 'miss',
                        text: ok
                          ? t(
                              'Right! +40 baht. The order splits like this:',
                              'Bravo ! +40 bahts. La commande se découpe ainsi :'
                            )
                          : t(
                              'Not quite. The order splits like this:',
                              'Pas tout à fait. La commande se découpe ainsi :'
                            ),
                      });
                    }}
                    className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                    style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                  >
                    {t('Serve the tray', 'Servir le plateau')}
                  </button>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {fullSentenceParts(currentQ, qIdx).map(([th, ph, mean], idx) => (
                        <div
                          key={idx}
                          className="px-3 py-1.5 rounded-xl border text-center"
                          style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                        >
                          <div className="font-thai text-xl font-semibold">{th}</div>
                          <div className="text-[11px] font-mono font-bold">{ph}</div>
                          <div className="text-[11px]" style={{ color: 'var(--t-muted)' }}>
                            {mean}
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMissCount(0);
                        prepareTypeStep(currentQ.t, Math.max(1, stall.m[currentQ.t] || 1));
                      }}
                      className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                      style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    >
                      {t('Write the ticket', 'Écrire le ticket')}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* READ STEP */}
            {step === 'read' && currentWord && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  {readAskSound
                    ? t('How do you say this?', 'Comment cela se prononce-t-il ?')
                    : t('What does this mean?', 'Que veut dire ce mot ?')}
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  {mcOptions.map((wKey) => {
                    const info = wordsMap[wKey];
                    const isRight = wKey === currentWord.t;
                    const isPicked = mcPicked === wKey;
                    let borderColor = 'var(--t-border)';
                    let bg = 'var(--t-surface-alt)';
                    if (mcPicked !== null) {
                      if (isRight) {
                        borderColor = '#16a34a';
                        bg = 'rgba(22, 163, 74, 0.14)';
                      } else if (isPicked) {
                        borderColor = 'var(--t-red)';
                        bg = 'var(--t-red-soft)';
                      }
                    }

                    return (
                      <button
                        key={wKey}
                        type="button"
                        disabled={mcPicked !== null}
                        onClick={() => {
                          stopTimer();
                          setMcPicked(wKey);
                          const ok = wKey === currentWord.t;
                          setCustomerMood(ok ? 1 : -1);
                          if (ok) {
                            setShiftBaht((b) => b + 20);
                            void playThaiAudio(currentWord.t);
                          } else {
                            setMissCount((m) => m + 1);
                          }
                          setFeedback({
                            kind: ok ? 'good' : 'miss',
                            text: `${ok ? t('Right. ', 'Bravo. ') : t('Not this one. ', 'Pas celui-là. ')}${currentWord.t} = ${currentWord.r} (${currentWord.e}).`,
                          });
                        }}
                        className="p-4 rounded-xl border text-base font-semibold cursor-pointer transition-colors hover:border-amber-500 disabled:cursor-default"
                        style={{ background: bg, borderColor }}
                      >
                        {readAskSound ? info.r : info.e}
                      </button>
                    );
                  })}
                </div>

                {feedback && (
                  <div className="space-y-3">
                    <p
                      className="text-sm font-semibold"
                      style={{ color: feedback.kind === 'good' ? '#16a34a' : 'var(--t-red)' }}
                    >
                      {feedback.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => prepareTypeStep(currentWord.t, wordLevel)}
                      className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    >
                      <span>{t('Write the ticket', 'Écrire le ticket')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TYPE TICKET STEP (with On-Screen Thai Keyboard KB + Canon Check) */}
            {step === 'type' && currentWord && currentQ && (
              <div className="space-y-4">
                <p className="text-base">
                  {wordLevel > 0
                    ? t('Type the ticket in Thai: ', 'Écrivez le ticket en thaï : ')
                    : t('Copy the word in Thai: ', 'Recopiez le mot en thaï : ')}
                  <strong>{currentWord.r}</strong> ({currentWord.e})
                </p>

                {/* Ticket Display */}
                <div
                  className="font-thai text-4xl sm:text-5xl min-h-[76px] px-4 py-3 rounded-xl border-b-4 flex items-center"
                  style={{
                    background: 'var(--t-surface-alt)',
                    borderColor: servedDone ? '#16a34a' : 'var(--t-red)',
                    ...thaiFontStyle,
                  }}
                >
                  <span>{typed}</span>
                  {!typed && wordLevel === 1 && !servedDone && (
                    <span className="opacity-35">{splitChars(currentWord.t)[0]}…</span>
                  )}
                  {!servedDone && (
                    <span className="inline-block w-0.5 h-9 ml-1 animate-pulse" style={{ background: 'var(--t-red)' }} />
                  )}
                </div>

                {feedback && (
                  <p
                    className="text-sm font-semibold"
                    style={{ color: feedback.kind === 'good' ? '#16a34a' : 'var(--t-red)' }}
                  >
                    {feedback.text}
                  </p>
                )}

                {!servedDone ? (
                  <>
                    {/* On-Screen Keyboard (Simplified or Full Kedmanee KB) */}
                    {stall.full ? (
                      <div className="space-y-1.5 overflow-x-auto">
                        {KB_PARSED.map((row, rIdx) => (
                          <div key={rIdx} className="flex gap-1 min-w-[540px]">
                            {rIdx === 3 && (
                              <button
                                type="button"
                                onClick={() => setShiftKey((s) => !s)}
                                className="px-3 h-12 rounded-lg border text-xs font-semibold cursor-pointer shrink-0"
                                style={
                                  shiftKey
                                    ? { background: 'var(--t-gold)', color: '#141210', borderColor: 'var(--t-gold)' }
                                    : { background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }
                                }
                              >
                                {t('Shift', 'Maj')}
                              </button>
                            )}
                            {row.map(([code, normal, shifted]) => {
                              const primary = shiftKey ? shifted : normal;
                              const secondary = shiftKey ? normal : shifted;
                              return (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() => {
                                    editTyped(primary);
                                    if (shiftKey) setShiftKey(false);
                                  }}
                                  className="relative flex-1 h-12 rounded-lg border font-thai text-xl cursor-pointer transition-colors hover:border-amber-500"
                                  style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                                >
                                  <span>{markChar(primary)}</span>
                                  <span
                                    className="absolute top-0.5 right-1 text-[10px]"
                                    style={{ color: 'var(--t-muted)' }}
                                  >
                                    {markChar(secondary)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                        <p className="text-xs" style={{ color: 'var(--t-muted)' }}>
                          {t(
                            'Your physical keyboard also types these Thai letters by Kedmanee key position.',
                            'Votre clavier physique tape aussi ces lettres thaïes selon la position Kedmanee.'
                          )}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                        {miniKeys.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => editTyped(ch)}
                            className="h-14 rounded-xl border font-thai text-2xl sm:text-3xl cursor-pointer transition-colors hover:border-amber-500"
                            style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)', ...thaiFontStyle }}
                          >
                            {markChar(ch)}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Action Row */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleServeCheck}
                        className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        {t('Serve', 'Servir')}
                      </button>
                      <button
                        type="button"
                        onClick={() => editTyped(-1)}
                        className="px-4 py-2.5 rounded-xl font-semibold text-sm border inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                      >
                        <Delete className="w-4 h-4" />
                        {t('Delete', 'Effacer')}
                      </button>
                      <button
                        type="button"
                        onClick={handleHint}
                        className="px-4 py-2.5 rounded-xl font-semibold text-sm border inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                      >
                        <HelpCircle className="w-4 h-4" />
                        {t('Hint (half pay)', 'Indice (moitié prix)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateStall((prev) => ({ ...prev, full: !prev.full }))}
                        className="px-4 py-2.5 rounded-xl font-semibold text-sm border inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                        style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                      >
                        <Keyboard className="w-4 h-4" />
                        {stall.full
                          ? t('Fewer keys', 'Moins de touches')
                          : t('Full Thai keyboard', 'Clavier thaï complet')}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="pt-1">
                    {currentQ.pat === 'a' && !currentQ.second && currentQ.y ? (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = queue.map((item, idx) =>
                            idx === qIdx ? { ...item, second: true, t: item.y! } : item
                          );
                          setQueue(updated);
                          setMissCount(0);
                          setHalfPay(false);
                          prepareTypeStep(currentQ.y!, Math.max(1, stall.m[currentQ.y!] || 1));
                        }}
                        className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        <span>{t('Write the second dish', 'Écrire le deuxième mot')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => goNextCustomer()}
                        className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        <span>
                          {qIdx + 1 < queue.length
                            ? t('Next customer', 'Client suivant')
                            : t('Count the money', 'Compter la caisse')}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* QUIET LETTER QUIZ STEP */}
            {step === 'letter' && currentLetter && currentQ && (
              <div className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  {currentQ.flip
                    ? t('Which letter is it?', 'Quelle lettre est-ce ?')
                    : /[๐-๙]/.test(currentLetter.c)
                      ? t('Which number is it?', 'Quel chiffre est-ce ?')
                      : t('Which sound or role does it have?', 'Quel est son son ou son rôle ?')}
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  {mcOptions.map((cKey) => {
                    const info = lettersMap[cKey];
                    const isRight = cKey === currentLetter.c;
                    const isPicked = mcPicked === cKey;
                    let borderColor = 'var(--t-border)';
                    let bg = 'var(--t-surface-alt)';
                    if (mcPicked !== null) {
                      if (isRight) {
                        borderColor = '#16a34a';
                        bg = 'rgba(22, 163, 74, 0.14)';
                      } else if (isPicked) {
                        borderColor = 'var(--t-red)';
                        bg = 'var(--t-red-soft)';
                      }
                    }

                    return (
                      <button
                        key={cKey}
                        type="button"
                        disabled={mcPicked !== null}
                        onClick={() => {
                          stopTimer();
                          setMcPicked(cKey);
                          const ok = cKey === currentLetter.c;
                          setCustomerMood(ok ? 1 : -1);
                          const prevLvl = stall.l[currentLetter.c] || 0;
                          updateStall((prev) => ({
                            ...prev,
                            l: {
                              ...prev.l,
                              [currentLetter.c]: ok
                                ? Math.min(3, prevLvl + 1)
                                : Math.max(1, prevLvl - 1),
                            },
                          }));
                          if (ok) {
                            setCleanCount((c) => c + 1);
                            const pay = 10 + (stall.clock ? Math.round(timeLeft * 5) : 0);
                            setShiftBaht((b) => b + pay);
                          } else if (!reviewList.includes(currentLetter.c)) {
                            setReviewList((r) => [...r, currentLetter.c]);
                          }
                          const ex = currentLetter.ex ? wordsMap[currentLetter.ex] : null;
                          setFeedback({
                            kind: ok ? 'good' : 'miss',
                            text: `${ok ? t('Right. ', 'Bravo. ') : t('Not this one. ', 'Pas celui-là. ')}${markChar(currentLetter.c)} = ${currentLetter.s}${
                              currentLetter.tip ? ` (${currentLetter.tip})` : ''
                            }${ex ? `, ${t('as in', 'comme dans')} ${ex.t} (${ex.r}, ${ex.e})` : ''}.`,
                          });
                        }}
                        className={`p-4 rounded-xl border font-semibold cursor-pointer transition-colors hover:border-amber-500 disabled:cursor-default ${
                          currentQ.flip ? 'font-thai text-3xl' : 'text-base'
                        }`}
                        style={{ background: bg, borderColor }}
                      >
                        {currentQ.flip ? markChar(info.c) : info.s}
                      </button>
                    );
                  })}
                </div>

                {feedback && (
                  <div className="space-y-3">
                    <p
                      className="text-sm font-semibold"
                      style={{ color: feedback.kind === 'good' ? '#16a34a' : 'var(--t-red)' }}
                    >
                      {feedback.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => goNextCustomer()}
                      className="px-5 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                      style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                    >
                      <span>
                        {qIdx + 1 < queue.length
                          ? t('Next letter', 'Lettre suivante')
                          : t('Count the money', 'Compter la caisse')}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* END OF SHIFT */}
            {step === 'end' && (() => {
              const nextDist =
                districts[stall.d + 1] &&
                activeDistrict.w.every((w) => (stall.m[w.t] || 0) > 1)
                  ? districts[stall.d + 1]
                  : null;
              const unseenLeft = activeDistrict.w.filter((w) => !stall.m[w.t]).length;

              return (
                <div className="space-y-5">
                  <h2 className="font-display text-3xl font-bold">
                    {cleanCount >= queue.length
                      ? t('Perfect shift!', 'Service parfait !')
                      : t('Good shift!', 'Bon service !')}
                  </h2>

                  <div className="grid grid-cols-2 gap-3">
                    <div
                      className="p-4 rounded-xl border"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--t-gold)' }}>
                        {fmtBaht(shiftBaht)}
                      </div>
                      <div className="text-xs uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                        {t('earned this shift', 'gagnés ce service')}
                      </div>
                    </div>
                    <div
                      className="p-4 rounded-xl border"
                      style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                    >
                      <div className="text-2xl font-bold tabular-nums">
                        {cleanCount} / {queue.length}
                      </div>
                      <div className="text-xs uppercase tracking-wider mt-1" style={{ color: 'var(--t-muted)' }}>
                        {t('right first time', 'du premier coup')}
                      </div>
                    </div>
                  </div>

                  {reviewList.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--t-muted)' }}>
                        {t('Look at these again', 'À revoir')}
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {reviewList.map((key) => {
                          const w = wordsMap[key];
                          const l = lettersMap[key];
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => w && void playThaiAudio(w.t)}
                              className="px-3 py-2 rounded-xl border text-left cursor-pointer"
                              style={{ background: 'var(--t-surface-alt)', borderColor: 'var(--t-border)' }}
                            >
                              <div className="font-thai text-xl font-semibold">
                                {w ? w.t : markChar(key)}
                              </div>
                              <div className="text-xs" style={{ color: 'var(--t-muted)' }}>
                                {w ? `${w.r} · ${w.e}` : l?.s}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {mode === 'stall' && (
                    <p className="text-sm" style={{ color: 'var(--t-muted)' }}>
                      {nextDist
                        ? t(
                            `You know the words of ${activeDistrict.n}. Ready to move to ${nextDist.n}!`,
                            `${activeDistrict.n} : vous connaissez les mots de ce quartier. Cap sur ${nextDist.n} !`
                          )
                        : unseenLeft > 0
                          ? t(
                              `${unseenLeft} new ${unseenLeft === 1 ? 'word' : 'words'} left in ${activeDistrict.n}.`,
                              `${activeDistrict.n} : encore ${unseenLeft} ${unseenLeft === 1 ? 'nouveau mot' : 'nouveaux mots'} à découvrir.`
                            )
                          : t(
                              `No new words left in ${activeDistrict.n}. One or two more shifts to master them all.`,
                              `${activeDistrict.n} : plus de nouveaux mots. Encore un ou deux services pour tous les maîtriser.`
                            )}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    {nextDist && mode === 'stall' && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx = stall.d + 1;
                          updateStall((prev) => ({ ...prev, d: nextIdx }));
                          startShift('stall', nextIdx);
                        }}
                        className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                        style={{ background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }}
                      >
                        {t(`Move stall to ${nextDist.n}`, `Quartier suivant : ${nextDist.n}`)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startShift('stall')}
                      className="px-5 py-2.5 rounded-xl font-semibold text-sm cursor-pointer"
                      style={
                        nextDist && mode === 'stall'
                          ? { background: 'var(--t-surface-alt)', border: '1px solid var(--t-border)' }
                          : { background: 'var(--t-cta-bg)', color: 'var(--t-cta-text)' }
                      }
                    >
                      {mode === 'letters'
                        ? t('Now open the stall', 'Ouvrir maintenant le stand')
                        : t('Open for another shift', 'Faire un autre service')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('home')}
                      className="px-4 py-2.5 rounded-xl font-semibold text-sm border cursor-pointer"
                      style={{ background: 'var(--t-surface)', borderColor: 'var(--t-border)' }}
                    >
                      {t('Back to districts & shop', 'Retour aux quartiers & boutique')}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}
