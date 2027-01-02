import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const KIE = 'd:/Gemini/Website TH GG/kie';
const OUT = 'd:/Gemini/Website TH GG/site-v2/src/thai/data/lessons.json';

const LESSON_DEFS = [
  { id: 'intro', num: '01', icon: '💬', quizSource: '100 Phrases', enFile: 'intro.html', frFile: null, titleEn: '100 Phrases', titleFr: '100 Phrases essentielles', thai: 'วลี ๑๐๐ ประโยค', descEn: 'Essential everyday phrases to start speaking Thai.', descFr: 'Phrases essentielles du quotidien pour commencer à parler thaï.' },
  { id: 'household', num: '02', icon: '🏠', quizSource: 'Household', enFile: 'household.html', frFile: null, titleEn: 'Household', titleFr: 'La maison', thai: 'เครื่องใช้ในบ้าน', descEn: 'Rooms, furniture, household items & cleaning actions.', descFr: 'Pièces, meubles, objets domestiques et tâches ménagères.' },
  { id: 'bank', num: '03', icon: '💰', quizSource: 'Money & Bank', enFile: 'bank.html', frFile: null, titleEn: 'Money & Bank', titleFr: 'Argent & Banque', thai: 'เงินและธนาคาร', descEn: 'Currency, banking, payment vocabulary & dialogues.', descFr: 'Devise, banque, paiements et conversations courantes.' },
  { id: 'feelings', num: '04', icon: '😊', quizSource: 'Emotions', enFile: 'feelings.html', frFile: 'emotions.html', titleEn: 'Feelings & Emotions', titleFr: 'Émotions & sentiments', thai: 'อารมณ์ความรู้สึก', descEn: 'Talk about feelings, moods and reactions.', descFr: 'Exprimer ses émotions, humeurs et réactions.' },
  { id: 'transportation', num: '05', icon: '🚌', quizSource: 'Transportation', enFile: 'transportation.html', frFile: null, titleEn: 'Transportation', titleFr: 'Les transports', thai: 'การเดินทาง', descEn: 'Vehicles, travel verbs, structures and drills.', descFr: 'Véhicules, verbes de déplacement et exercices pratiques.' },
  { id: 'months', num: '06', icon: '📅', quizSource: 'Months', enFile: 'months.html', frFile: 'mois.html', titleEn: 'Months of the Year', titleFr: "Les mois de l'année", thai: 'เดือน', descEn: 'All twelve months with abbreviations and phonemics.', descFr: 'Les douze mois avec leurs abréviations et prononciation.' },
  { id: 'hotel', num: '07', icon: '🏨', quizSource: 'Hotel', enFile: 'hotel.html', frFile: null, titleEn: 'Hotel', titleFr: "À l'hôtel", thai: 'โรงแรม', descEn: 'Check-in, departments, room features & dialogues.', descFr: 'Arrivée, services hôteliers, équipements et dialogues.' },
  { id: 'body', num: '08', icon: '🩺', quizSource: 'Body & Illness', enFile: 'body.html', frFile: 'corps.html', titleEn: 'Body & Illness', titleFr: 'Corps & maladie', thai: 'ร่างกายและความเจ็บป่วย', descEn: 'Body parts, anatomy plate, and illness expressions.', descFr: 'Parties du corps, planche illustrée et expressions de santé.' },
  { id: 'market', num: '09', icon: '🛒', quizSource: 'Market', enFile: 'market.html', frFile: 'marche.html', titleEn: 'At the Market', titleFr: 'Au marché', thai: 'ตลาด', descEn: 'Fruits, vegetables, meat, fish & prices at the market.', descFr: 'Fruits, légumes, viandes, poissons et prix au marché.' },
  { id: 'family', num: '10', icon: '👨‍👩‍👧', quizSource: 'Family', enFile: null, frFile: 'family.html', titleEn: 'Family', titleFr: 'La famille', thai: 'ครอบครัว', descEn: 'Parents, siblings, grandparents and older/younger prefixes.', descFr: 'Parents, frères et sœurs, grands-parents et préfixes d’âge.' },
  { id: 'places', num: '11', icon: '📍', quizSource: 'Places', enFile: 'places.html', frFile: 'lieux.html', titleEn: 'Places', titleFr: 'Les lieux', thai: 'สถานที่', descEn: 'Venues, location words, position prepositions & exercises.', descFr: 'Lieux, localisation, prépositions de position et exercices.' },
  { id: 'directions', num: '12', icon: '🧭', quizSource: 'Directions', enFile: null, frFile: 'directions.html', titleEn: 'Directions', titleFr: 'Les directions', thai: 'ทาง', descEn: 'Asking and giving directions, ordinals & drills.', descFr: 'Demander et indiquer son chemin, ordinaux et exercices.' },
  { id: 'colors', num: '13', icon: '🎨', quizSource: 'Colors', enFile: 'colors.html', frFile: null, titleEn: 'Colors', titleFr: 'Les couleurs', thai: 'สี', descEn: 'Basic colors, frequent shades and color expressions.', descFr: 'Couleurs de base, nuances fréquentes et expressions.' },
  { id: 'dii', num: '14', icon: '❓', quizSource: 'Question + ดี', enFile: 'dii.html', frFile: null, titleEn: 'Question + ดี', titleFr: 'Question + ดี (dii)', thai: 'คำถาม + ดี', descEn: 'Asking "what / where / who / how + shall…?" with ดี.', descFr: 'Formuler « quoi / où / qui / comment faire ? » avec ดี.' },
  { id: 'hobbies', num: '15', icon: '🎸', quizSource: 'Hobbies', enFile: 'hobbies.html', frFile: null, titleEn: 'Hobbies', titleFr: 'Les loisirs', thai: 'งานอดิเรก', descEn: 'Free-time activities, การ + verb and น่า + verb prefixes.', descFr: 'Activités de temps libre, préfixes การ + verbe et น่า + verbe.' },
  { id: 'adverb', num: '16', icon: '🔁', quizSource: 'Adverbs of Frequency', enFile: 'adverb.html', frFile: null, titleEn: 'Adverbs of Frequency', titleFr: 'Adverbes de fréquence', thai: 'การบอกความถี่', descEn: 'Always → never scale, "how often…?", and ละ + กี่.', descFr: 'Échelle toujours → jamais, « à quelle fréquence ? » et ละ + กี่.' },
  { id: 'hours', num: '17', icon: '🕓', quizSource: 'Telling the Time', enFile: 'hours.html', frFile: 'heures.html', titleEn: 'Telling the Time', titleFr: "Dire l'heure", thai: 'เวลา', descEn: 'Official 24-hour system and everyday tii / bàay / thûm periods.', descFr: 'Système officiel 24h et périodes courantes tii / bàay / thûm.' },
];

const THAI_RE = /[\u0E00-\u0E7F]/;

function cleanText(s) {
  return (s || '').replace(/\s+/g, ' ').trim();
}

function extractPageContent(filename) {
  const html = fs.readFileSync(path.join(KIE, filename), 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/' + filename,
    beforeParse(window) {
      window.speechSynthesis = {
        cancel() {},
        speak() {},
        getVoices() { return []; },
        addEventListener() {},
      };
      window.SpeechSynthesisUtterance = class {
        constructor(text) { this.text = text; }
      };
      window.Audio = class {
        play() { return Promise.resolve(); }
      };
    },
  });

  const doc = dom.window.document;

  // Remove chrome we replace in React (home button, lang pill, hero, footer, quiz-link banner, scripts, styles)
  doc.querySelectorAll('script, style, footer, .th-home-btn, .th-lang-pill, .hero, .page-nav, .back-link, .quiz-bar, .quiz-link-bar, .top-nav').forEach((el) => el.remove());

  const blocks = [];

  function walk(node) {
    if (!node || node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    const cls = (node.className || '').toString();

    // Skip navigation links to lessons.html or index.html
    if (tag === 'a' && /^(lessons\.html|home\.html|index\.html)/i.test(node.getAttribute('href') || '')) {
      return;
    }

    // Section heading
    if (tag === 'h2' || cls.includes('section-title') || cls.includes('sec-title')) {
      const t = cleanText(node.textContent);
      if (t) blocks.push({ type: 'heading', text: t });
      return;
    }

    if (tag === 'h3' && !node.closest('table') && !node.closest('.card') && !node.closest('.emo-card') && !node.closest('.grammar-card') && !node.closest('.conv-card') && !node.closest('.ex-card') && !node.closest('.dialogue')) {
      const t = cleanText(node.textContent);
      if (t) blocks.push({ type: 'subheading', text: t });
      return;
    }

    // Image (e.g. body.png / corps.png)
    if (tag === 'img') {
      const src = node.getAttribute('src') || '';
      if (src && !src.includes('home-icon')) {
        blocks.push({
          type: 'image',
          src: './thai/' + src.replace(/^\.?\//, ''),
          alt: node.getAttribute('alt') || '',
        });
      }
      return;
    }

    // Tables
    if (tag === 'table') {
      const headers = Array.from(node.querySelectorAll('thead th')).map((th) => cleanText(th.textContent));
      const rows = Array.from(node.querySelectorAll('tbody tr, tr'))
        .filter((tr) => tr.querySelectorAll('td').length > 0)
        .map((tr) => {
          const cells = Array.from(tr.querySelectorAll('td')).map((td) => {
            const swatchEl = td.querySelector('.swatch, [style*="background"]');
            let swatch = null;
            if (swatchEl && swatchEl.getAttribute('style')) {
              const m = swatchEl.getAttribute('style').match(/background(?:-color)?:\s*([^;]+)/i);
              if (m) swatch = m[1].trim();
            }
            const text = cleanText(td.textContent);
            return { text, hasThai: THAI_RE.test(text), swatch };
          });
          // Find primary Thai phrase for audio button
          const thaiCell = cells.find((c) => c.hasThai);
          const sayAttr = tr.querySelector('[data-say]')?.getAttribute('data-say');
          return {
            cells,
            say: sayAttr || (thaiCell ? thaiCell.text : ''),
          };
        });
      if (rows.length > 0) {
        blocks.push({ type: 'table', headers, rows });
      }
      return;
    }

    // Emotion/Feeling card grids
    if (cls.includes('emo-grid') || cls.includes('cards-grid') || cls.includes('grid-emo')) {
      const cards = Array.from(node.children).map((card) => {
        const texts = Array.from(card.querySelectorAll('*'))
          .filter((el) => el.children.length === 0)
          .map((el) => cleanText(el.textContent))
          .filter(Boolean);
        const thai = texts.find((t) => THAI_RE.test(t)) || '';
        return {
          lines: texts,
          say: thai,
        };
      }).filter((c) => c.lines.length > 0);
      if (cards.length > 0) {
        blocks.push({ type: 'cards', cards });
      }
      return;
    }

    // Plate buttons (Lesson 11 body/corps interactive clickable terms)
    if (cls.includes('plate-grid') || cls.includes('plate-btns') || cls.includes('labels-grid')) {
      const items = Array.from(node.querySelectorAll('button, .plate-item, .plate-btn')).map((btn) => {
        const t = cleanText(btn.textContent);
        const say = btn.getAttribute('data-say') || t;
        return { label: t, say };
      }).filter((x) => x.label);
      if (items.length > 0) {
        blocks.push({ type: 'plateButtons', items });
        return;
      }
    }

    // Prose paragraph
    if (tag === 'p' && !node.closest('table')) {
      const t = cleanText(node.textContent);
      if (t && !/^(←|Back to|Retour|Take the|Quiz|Thai Language Cheat Sheets)/i.test(t)) {
        blocks.push({ type: 'prose', text: t, hasThai: THAI_RE.test(t) });
      }
      return;
    }

    // Grammar / Callout / Dialogue / Exercise boxes
    if (
      cls.includes('grammar') ||
      cls.includes('note-box') ||
      cls.includes('callout') ||
      cls.includes('tip-box') ||
      cls.includes('struct-box') ||
      cls.includes('rule-box') ||
      cls.includes('conv-card') ||
      cls.includes('convo') ||
      cls.includes('dialogue') ||
      cls.includes('ex-card') ||
      cls.includes('exercise') ||
      cls.includes('card')
    ) {
      // If it contains tables or images or multiple sub-cards, recurse inside so we don't lose tables!
      if (node.querySelector('table, img, .emo-grid')) {
        for (const child of Array.from(node.children)) walk(child);
        return;
      }
      const titleEl = node.querySelector('h3, h4, .title, .card-title, .conv-title, .ex-title');
      const title = titleEl ? cleanText(titleEl.textContent) : '';
      const lines = [];
      node.querySelectorAll('p, li, .line, .turn, .ex-row, .ex-item, .q-row, .row').forEach((el) => {
        const t = cleanText(el.textContent);
        if (t && t !== title) lines.push({ text: t, hasThai: THAI_RE.test(t) });
      });
      if (lines.length === 0) {
        const full = cleanText(node.textContent);
        if (full && full !== title) {
          lines.push({ text: full.replace(title, '').trim() || full, hasThai: THAI_RE.test(full) });
        }
      }
      if (title || lines.length > 0) {
        const kind = cls.includes('conv') || cls.includes('dialogue')
          ? 'dialogue'
          : cls.includes('ex')
          ? 'exercise'
          : 'callout';
        blocks.push({ type: kind, title, lines });
      }
      return;
    }

    // List items outside cards
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'))
        .map((li) => cleanText(li.textContent))
        .filter(Boolean)
        .map((t) => ({ text: t, hasThai: THAI_RE.test(t) }));
      if (items.length > 0) {
        blocks.push({ type: 'list', items });
      }
      return;
    }

    // Otherwise recurse into children
    for (const child of Array.from(node.children)) {
      walk(child);
    }
  }

  walk(doc.body);
  dom.window.close();
  return blocks;
}

const lessons = LESSON_DEFS.map((def) => {
  const enBlocks = def.enFile ? extractPageContent(def.enFile) : null;
  const frBlocks = def.frFile ? extractPageContent(def.frFile) : null;
  const enCount = enBlocks ? enBlocks.length : 0;
  const frCount = frBlocks ? frBlocks.length : 0;
  console.log(`${def.num} ${def.id.padEnd(15)} EN blocks=${String(enCount).padStart(3)}  FR blocks=${String(frCount).padStart(3)}`);
  return {
    ...def,
    contentEn: enBlocks || frBlocks || [],
    contentFr: frBlocks || enBlocks || [],
    hasNativeFr: Boolean(frBlocks),
    hasNativeEn: Boolean(enBlocks),
  };
});

fs.writeFileSync(OUT, JSON.stringify(lessons, null, 2), 'utf8');
console.log(`\nWrote ${lessons.length} lessons to ${OUT}`);
