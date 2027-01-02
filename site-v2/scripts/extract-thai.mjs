import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const KIE = 'd:/Gemini/Website TH GG/kie';
const OUT = 'd:/Gemini/Website TH GG/site-v2/src/thai/data';
fs.mkdirSync(OUT, { recursive: true });

function read(rel) {
  return fs.readFileSync(path.join(KIE, rel), 'utf8');
}

function extractBalanced(src, declRegex) {
  const m = declRegex.exec(src);
  if (!m) throw new Error(`Could not find ${declRegex}`);
  const start = m.index + m[0].length - 1; // index of [ or {
  const open = src[start];
  const close = open === '[' ? ']' : '}';
  let depth = 0;
  let inStr = null;
  let esc = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (ch === '\\') {
        esc = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inStr = ch;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced ${declRegex}`);
}

function evalExpr(expr, ctx = {}) {
  return vm.runInNewContext(`(${expr})`, ctx);
}

// 1. Quiz (kie/index.html)
{
  const html = read('index.html');
  const vocab = evalExpr(extractBalanced(html, /const VOCAB\s*=\s*\[/));
  const sentences = evalExpr(extractBalanced(html, /const SENTENCES\s*=\s*\[/));
  fs.writeFileSync(
    path.join(OUT, 'quiz.json'),
    JSON.stringify({ vocab, sentences }, null, 2),
    'utf8'
  );
  console.log(`quiz.json: ${vocab.length} vocab, ${sentences.length} sentences`);
}

// 2. Glyphs EN + FR (kie/glyph.html + kie/graphie.html)
{
  const enHtml = read('glyph.html');
  const frHtml = read('graphie.html');
  const dataEn = evalExpr(extractBalanced(enHtml, /const DATA\s*=\s*\[/));
  const dataFr = evalExpr(extractBalanced(frHtml, /const DATA\s*=\s*\[/));
  const numsEn = evalExpr(extractBalanced(enHtml, /const NUMS\s*=\s*\[/));
  const numsFr = evalExpr(extractBalanced(frHtml, /const NUMS\s*=\s*\[/));
  const refEn = evalExpr(extractBalanced(enHtml, /const REF\s*=\s*\{/));
  const refFr = evalExpr(extractBalanced(frHtml, /const REF\s*=\s*\{/));

  const rewritePath = (p) => {
    if (!p) return '';
    return './thai/' + p.replace(/^glyph\//, '');
  };

  const consonants = dataEn.map((item, idx) => {
    const fr = dataFr[idx] || item;
    return {
      id: item.id,
      ch: item.ch,
      thai: item.thai,
      cls: item.cls,
      ms: item.ms,
      derived: Boolean(item.derived),
      nameEn: item.name,
      nameFr: fr.frph && fr.fr ? `${fr.frph} ${fr.fr}` : fr.fr || fr.name,
      meanEn: item.mean,
      meanFr: fr.frmean || fr.mean,
      strokeNoteEn: item.strokeNote || '',
      strokeNoteFr: fr.strokeNote || '',
      gif: rewritePath(item.gif),
      png: rewritePath(item.png),
      out: rewritePath(item.out),
      audio: rewritePath(item.audio),
    };
  });

  const numerals = numsEn.map((item, idx) => {
    const fr = numsFr[idx] || item;
    return {
      id: item.id,
      ch: item.ch,
      thai: item.thai,
      ms: item.ms,
      nameEn: item.name,
      nameFr: fr.fr || fr.name,
      meanEn: item.mean,
      meanFr: fr.frmean || fr.mean,
      strokeNoteEn: item.strokeNote || '',
      strokeNoteFr: fr.strokeNote || '',
      gif: rewritePath(item.gif),
      png: rewritePath(item.png),
      out: rewritePath(item.out),
    };
  });

  const rewriteRefVowels = (groups) =>
    groups.map(([groupTitle, rows]) => [
      groupTitle,
      rows.map((r) => [r[0], r[1], r[2], r[3], r[4], rewritePath(r[5] || '')]),
    ]);

  fs.writeFileSync(
    path.join(OUT, 'glyphs.json'),
    JSON.stringify(
      {
        consonants,
        numerals,
        ref: {
          en: { ...refEn, vowels: rewriteRefVowels(refEn.vowels || []) },
          fr: { ...refFr, vowels: rewriteRefVowels(refFr.vowels || []) },
        },
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`glyphs.json: ${consonants.length} consonants, ${numerals.length} numerals`);
}

// 3. Vowels chart (kie/vowels.html)
{
  const html = read('vowels.html');
  const v = evalExpr(extractBalanced(html, /const V\s*=\s*\[/));
  fs.writeFileSync(path.join(OUT, 'vowels-chart.json'), JSON.stringify(v, null, 2), 'utf8');
  console.log(`vowels-chart.json: ${v.length} vowels`);
}

// 4. Vowel Game (kie/glyph/vowel-game.html)
{
  const html = read('glyph/vowel-game.html');
  const vowels = evalExpr(extractBalanced(html, /const VOWELS\s*=\s*\[/)).map((item) => ({
    ...item,
    audio: item.a ? `./thai/audio/vowels/${item.a}` : '',
  }));
  fs.writeFileSync(path.join(OUT, 'vowel-game.json'), JSON.stringify(vowels, null, 2), 'utf8');
  console.log(`vowel-game.json: ${vowels.length} vowels`);
}

// 5. Vowel River (kie/glyph/vowel-river.html)
{
  const html = read('glyph/vowel-river.html');
  const v = evalExpr(extractBalanced(html, /const V\s*=\s*\[/));
  const pair = evalExpr(extractBalanced(html, /const PAIR\s*=\s*\{/));
  const rec = evalExpr(extractBalanced(html, /const REC\s*=\s*\{/));
  const rulesEn = evalExpr(extractBalanced(html, /const RULES\s*=\s*\[/), {
    L: (en) => en,
    th: (s) => s,
  });
  const rulesFr = evalExpr(extractBalanced(html, /const RULES\s*=\s*\[/), {
    L: (_en, fr) => fr,
    th: (s) => s,
  });
  const recFixed = Object.fromEntries(
    Object.entries(rec).map(([k, file]) => [k, `./thai/audio/vowels/${file}`])
  );
  fs.writeFileSync(
    path.join(OUT, 'vowel-river.json'),
    JSON.stringify({ vowels: v, pair, rec: recFixed, rulesEn, rulesFr }, null, 2),
    'utf8'
  );
  console.log(`vowel-river.json: ${v.length} vowel forms, ${Object.keys(recFixed).length} recordings`);
}

// 6. Food Stall (kie/food-stall.html)
{
  const html = read('food-stall.html');
  const D = evalExpr(extractBalanced(html, /const D\s*=\s*\[/));
  const FRD = evalExpr(extractBalanced(html, /const FRD\s*=\s*\[/));
  const FRL = evalExpr(extractBalanced(html, /const FRL\s*=\s*\{/));
  const FRW = evalExpr(extractBalanced(html, /const FRW\s*=\s*\{/), {
    MUTE: 'Le ห est muet. Il donne le ton montant.',
    FIRSTA: 'Le premier a court se prononce mais ne s’écrit pas.',
  });
  const FRI = evalExpr(extractBalanced(html, /const FRI\s*=\s*\{/));
  const ITEMS = evalExpr(extractBalanced(html, /const ITEMS\s*=\s*\[/));
  const KB = evalExpr(extractBalanced(html, /const KB\s*=\s*\[/));
  const ROUNDS = evalExpr(extractBalanced(html, /const ROUNDS\s*=\s*\[/));
  fs.writeFileSync(
    path.join(OUT, 'food-stall.json'),
    JSON.stringify({ D, FRD, FRL, FRW, FRI, ITEMS, KB, ROUNDS }, null, 2),
    'utf8'
  );
  const wordCount = D.reduce((acc, d) => acc + d.w.length, 0);
  console.log(`food-stall.json: ${D.length} districts, ${wordCount} words, ${ITEMS.length} stall items`);
}
