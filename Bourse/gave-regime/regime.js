/* Régime Gave : affichage du tableau de bord. Aucun calcul ici : tout vient de
   window.GAVE_REGIME (data/gave-regime.js), produit par scripts/build_gave_regime.py. */
(function () {
  "use strict";
  const { $, esc, cssVar, initTheme } = window.GARP;
  const D = window.GAVE_REGIME;
  if (!D || !D.months || !D.months.length) {
    $("main").insertAdjacentHTML("afterbegin", '<div class="banner warn">Aucune donnée : lancer <code>python scripts/build_gave_regime.py</code>.</div>');
    initTheme(() => {});
    return;
  }

  // ---------- formats (français) ----------
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const nf = (d) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmt = (x, d = 2) => (isNum(x) ? nf(d).format(x) : "–");
  const sgn = (x, d = 2) => (isNum(x) ? (x > 0 ? "+" : x < 0 ? "−" : "") + nf(d).format(Math.abs(x)) : "–");
  const toDate = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1);
  const moisLong = (ym) => toDate(ym).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const moisCourt = (ym) => toDate(ym).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
  const jour = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const pill = (t) => (t ? `<span class="trend ${t === "Hausse" ? "hausse" : t === "Baisse" ? "baisse" : ""}">${esc(t)}</span>` : '<span class="muted">–</span>');

  const SIGNALS = [
    { key: "s1", titre: "Courbe des taux US", sous: "10 ans − 2 ans", unite: " pt", dec: 2 },
    { key: "s2", titre: "PMI manufacturier", sous: "moyenne États-Unis, zone euro, Chine", unite: "", dec: 1 },
    { key: "s3", titre: "Inflation sous-jacente US", sous: "glissement sur 1 an", unite: " %", dec: 1 },
    { key: "s4", titre: "Ratio or / obligations longues", sous: "once d'or ÷ ETF TLT", unite: "", dec: 1 },
  ];

  // ---------- en-tête et verdict ----------
  $("#rg-sub").textContent = D.guide.subtitle || "";
  const S = D.summary, L = D.last != null ? D.months[D.last] : null;
  if (S && L) {
    const cls = S.orient === "Hausse" ? "hausse" : S.orient === "Baisse" ? "baisse" : "";
    $("#rg-verdict").classList.add(cls || "aucune");
    $("#rg-verdict").innerHTML = `
      <div class="muted small">Dernier mois analysé : <b>${esc(moisLong(S.m))}</b> · relevé du ${esc(jour(L.releve))}</div>
      <div class="big">${esc(S.verdict)}</div>
      <div class="rg-facts">
        <div class="stat"><div class="label">Orientation commune</div><div class="val">${esc(S.orient)}</div></div>
        <div class="stat"><div class="label">Mois consécutifs</div><div class="val">${S.consec}</div></div>
        <div class="stat"><div class="label">Signaux en hausse</div><div class="val">${L.up} sur ${L.dispo}</div></div>
        <div class="stat"><div class="label">Signaux en baisse</div><div class="val">${L.down} sur ${L.dispo}</div></div>
      </div>
      <p class="muted small" style="margin:12px 0 0">Changement de régime = au moins ${D.params.need} signaux sur 4 dans le même sens pendant ${D.params.confirm} mois consécutifs ou plus.</p>`;
  } else {
    $("#rg-verdict").innerHTML = '<p class="muted">Pas encore assez de mois saisis pour une analyse.</p>';
  }

  // ---------- mois en attente ----------
  // Months after the last analysed one: say which figures are still missing (typically the PMIs,
  // entered by hand, and core inflation, published mid-month).
  (function pending() {
    const names = [["t2", "taux 2 ans"], ["t10", "taux 10 ans"], ["ism", "PMI ISM US"], ["ez", "PMI zone euro"], ["cn", "PMI Chine"], ["core", "inflation sous-jacente"], ["gold", "or"], ["tlt", "TLT"]];
    const val = (m, k) => (k === "core" ? m.s3.v : m[k]);
    const late = D.months.slice(D.last == null ? 0 : D.last + 1)
      .map((m) => ({ m, missing: names.filter(([k]) => !isNum(val(m, k))).map(([, n]) => n) }))
      .filter((x) => x.missing.length);
    if (!late.length) return;
    $("#rg-verdict").insertAdjacentHTML("afterend", `<div class="banner">${late.map((x) =>
      `<b>${esc(moisLong(x.m.m))}</b> : en attente de ${esc(x.missing.join(", "))}.`).join("<br>")}
      <span class="small">Les PMI se saisissent dans <code>gave-regime/saisie.csv</code> ; le reste est relevé automatiquement.</span></div>`);
  })();

  // ---------- frise des signaux ----------
  // Une ligne par signal, une case par mois, puis la ligne de synthèse. Un changement de régime
  // se lit comme une colonne où au moins `need` cases ont la même couleur, `confirm` mois de suite.
  (function frise() {
    const ms = D.months, need = D.params.need, confirm = D.params.confirm;
    const cls = (t) => (t === "Hausse" ? "h" : t === "Baisse" ? "b" : t === "Mixte" ? "m" : "na");
    const cell = (m, extra, tip) => `<div class="c ${extra}" title="${esc(moisLong(m.m) + " · " + tip)}"></div>`;
    let h = "";
    SIGNALS.forEach((sg, i) => {
      h += `<div class="rl">${i + 1} · ${esc(sg.titre)}</div>` + ms.map((m) => {
        const s = m[sg.key];
        return cell(m, cls(s.trend), s.trend ? s.trend + (s.lect ? " · " + s.lect : "") : "pas de tendance");
      }).join("");
    });
    h += '<div class="gap"></div><div class="rl syn">Orientation commune</div>' + ms.map((m) => {
      const c = m.orient === "Hausse" ? "h" : m.orient === "Baisse" ? "b" : m.orient === "Aucune" ? "none" : "na";
      const conf = m.consec != null && m.consec >= confirm ? " conf" : "";
      return cell(m, c + conf + (S && m.m === S.m ? " cur" : ""), m.verdict || "pas encore d'analyse");
    }).join("");
    // labels once a quarter (January carries the year), so they never run into each other
    h += "<div></div>" + ms.map((m) => {
      const mo = +m.m.slice(5);
      return `<div class="x">${mo === 1 ? esc(moisCourt(m.m)) : mo % 3 === 1 ? esc(toDate(m.m).toLocaleDateString("fr-FR", { month: "short" })) : ""}</div>`;
    }).join("");
    const el = $("#rg-frise");
    el.style.gridTemplateColumns = `max-content repeat(${ms.length}, minmax(16px, 1fr))`;
    el.innerHTML = h;
    el.parentElement.scrollLeft = el.parentElement.scrollWidth;   // on a narrow screen, start at the latest months
    const confirmed = ms.filter((m) => m.consec != null && m.consec >= confirm);
    $("#rg-frise-cs").textContent =
      `Une ligne par signal, une case par mois. Changement de régime : au moins ${need} cases de la même couleur dans une colonne, ${confirm} mois de suite. ` +
      (confirmed.length ? `Confirmé ${confirmed.length} fois sur la période : ${confirmed.map((m) => moisCourt(m.m)).join(", ")}.` : "Aucun changement confirmé sur la période.");
  })();

  // ---------- les quatre signaux ----------
  if (L) {
    $("#rg-signals").innerHTML = SIGNALS.map((sg, i) => {
      const s = L[sg.key], top = S.signals[i];
      const extra = sg.key === "s4" ? ` · MM 7 ans ${fmt(s.ma7, 1)}` : "";
      return `<section class="card rg-sig">
        <div class="n">Signal ${i + 1}</div>
        <h2>${esc(sg.titre)} <span class="muted small">${esc(sg.sous)}</span></h2>
        <div class="v">${isNum(s.v) ? fmt(s.v, sg.dec) + sg.unite : "–"}</div>
        <div class="d">vs mois préc. ${sgn(s.d, sg.dec)} · moy. 12 mois ${fmt(s.avg, sg.dec)}${extra}</div>
        ${top.trend === "en attente" ? '<span class="trend">en attente</span>' : pill(top.trend)}
        <p class="lect">${esc(top.lect)}</p>
      </section>`;
    }).join("");
  }

  // ---------- historique ----------
  const rows = D.months.slice().reverse();
  $("#rg-table").innerHTML = `<thead>
      <tr><th rowspan="2">Mois</th><th colspan="2" class="grp">1 · Courbe 10a−2a</th><th colspan="2" class="grp">2 · PMI moyen</th>
          <th colspan="2" class="grp">3 · Inflation s.-j.</th><th colspan="3" class="grp">4 · Or / TLT</th><th colspan="3" class="grp">Synthèse</th></tr>
      <tr><th class="num grp">Écart</th><th>Tendance</th><th class="num grp">Valeur</th><th>Tendance</th><th class="num grp">%</th><th>Tendance</th>
          <th class="num grp">Ratio</th><th class="num">MM 7 ans</th><th>Tendance</th><th class="grp">Orientation</th><th class="num">Mois</th><th>Verdict</th></tr>
    </thead><tbody>${rows.map((m) => `<tr class="${S && m.m === S.m ? "last" : ""}">
      <td style="white-space:nowrap">${esc(moisCourt(m.m))}</td>
      <td class="num grp" title="${esc(m.s1.lect || "")}">${fmt(m.s1.v, 2)}</td><td>${pill(m.s1.trend)}</td>
      <td class="num grp" title="${esc(m.s2.lect || "")}">${fmt(m.s2.v, 1)}</td><td>${pill(m.s2.trend)}</td>
      <td class="num grp" title="${esc(m.s3.lect || "")}">${fmt(m.s3.v, 1)}</td><td>${pill(m.s3.trend)}</td>
      <td class="num grp" title="${esc(m.s4.lect || "")}">${fmt(m.s4.v, 1)}</td><td class="num">${fmt(m.s4.ma7, 1)}</td><td>${pill(m.s4.trend)}</td>
      <td class="grp">${m.orient ? (m.orient === "Aucune" ? '<span class="muted">Aucune</span>' : pill(m.orient)) : '<span class="muted">–</span>'}</td>
      <td class="num">${m.consec == null ? "–" : m.consec}</td>
      <td class="notes">${esc(m.verdict || "")}</td></tr>`).join("")}</tbody>`;

  // ---------- données saisies ----------
  $("#rg-inputs").innerHTML = `<thead><tr><th>Mois</th><th>Relevé</th><th class="num">Taux 2 ans</th><th class="num">Taux 10 ans</th>
      <th class="num">PMI ISM US</th><th class="num">PMI zone euro</th><th class="num">PMI Chine</th><th class="num">Inflation s.-j.</th>
      <th class="num">Or ($/once)</th><th class="num">TLT ($)</th></tr></thead><tbody>${rows.map((m) => `<tr>
      <td style="white-space:nowrap">${esc(moisCourt(m.m))}${m.note ? " *" : ""}</td><td style="white-space:nowrap" class="co">${esc(new Date(m.releve + "T00:00:00").toLocaleDateString("fr-FR"))}</td>
      <td class="num">${fmt(m.t2, 2)}</td><td class="num">${fmt(m.t10, 2)}</td><td class="num">${fmt(m.ism, 1)}</td><td class="num">${fmt(m.ez, 1)}</td>
      <td class="num">${fmt(m.cn, 1)}</td><td class="num">${fmt(m.s3.v, 1)}</td><td class="num">${fmt(m.gold, 1)}</td><td class="num">${fmt(m.tlt, 2)}</td></tr>`).join("")}</tbody>`;
  const notes = rows.filter((m) => m.note);
  $("#rg-notes").innerHTML = notes.length
    ? `<p class="muted small" style="margin:12px 0 4px">* Notes</p><ul class="small" style="margin:0;padding-left:18px;color:var(--ink-2)">${notes.map((m) => `<li><b>${esc(moisCourt(m.m))}</b> : ${esc(m.note)}</li>`).join("")}</ul>` : "";

  // ---------- mode d'emploi (textes du classeur) ----------
  const hidden = /^codes couleur/i;      // ne concerne que les cellules du classeur
  $("#rg-guide").innerHTML = (D.guide.sections || []).filter((s) => !hidden.test(s.title)).map((s) => `<section class="card">
      <h2>${esc(s.title)}</h2>
      <dl>${s.rows.map(([a, b, c]) => `<dt>${esc(a)}</dt><dd>${esc(b || "")}${c ? `<span class="src">${esc(c)}</span>` : ""}</dd>`).join("")}</dl>
    </section>`).join("") + `<section class="card">
      <h2>Paramètres des règles</h2>
      <dl>${D.params_table.map(([a, b, c]) => `<dt>${esc(a)}</dt><dd><b>${esc(fmt(b, Number.isInteger(b) ? 0 : 1))}</b>${c ? `<span class="src">${esc(c)}</span>` : ""}</dd>`).join("")}</dl>
      <p class="muted small" style="margin:12px 0 0">Réglables dans le fichier <code>gave-regime/parametres.json</code>.</p>
    </section>`;

  // ---------- graphiques ----------
  const labels = D.months.map((m) => moisCourt(m.m));
  const H = D.ratio_hist;
  $("#c4-cs").textContent = `Ratio mensuel et moyenne mobile 7 ans · ${moisCourt(H[0].m)} à ${moisCourt(H[H.length - 1].m)}`;

  function line(label, data, color, extra) {
    return Object.assign({ type: "line", label, data, borderColor: color, backgroundColor: color, borderWidth: 2.2, pointRadius: 0, tension: 0.25, spanGaps: true }, extra || {});
  }
  const flat = (v, n) => Array.from({ length: n }, () => v);
  const dash = { borderWidth: 1.3, borderDash: [5, 4] };

  function draw() {
    document.querySelectorAll("canvas").forEach((c) => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
    const ink2 = cssVar("--ink-2"), grid = cssVar("--grid"), muted = cssVar("--muted");
    const blue = cssVar("--accent"), orange = cssVar("--trend"), green = cssVar("--t3"), gold = cssVar("--t2"), red = cssVar("--t1");
    Chart.defaults.color = ink2;
    Chart.defaults.borderColor = grid;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    const opts = (dec, maxTicks) => ({
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => c.dataset.label + " : " + fmt(c.parsed.y, dec) } },
      },
      scales: { x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: maxTicks }, grid: { display: false } },
                y: { ticks: { callback: (v) => fmt(+v, dec > 1 ? 1 : dec) } } },
    });
    const n = labels.length;

    new Chart($("#c1"), { data: { labels, datasets: [
      line("Taux 2 ans", D.months.map((m) => m.t2), orange),
      line("Taux 10 ans", D.months.map((m) => m.t10), blue),
    ] }, options: opts(2, 8) });

    new Chart($("#c2"), { data: { labels, datasets: [
      line("ISM États-Unis", D.months.map((m) => m.ism), blue),
      line("Zone euro", D.months.map((m) => m.ez), green),
      line("Chine", D.months.map((m) => m.cn), red),
      line("Seuil " + fmt(D.params.pmi, 0), flat(D.params.pmi, n), muted, dash),
    ] }, options: opts(1, 8) });

    new Chart($("#c3"), { data: { labels, datasets: [
      line("Inflation sous-jacente", D.months.map((m) => m.s3.v), blue),
      line("Seuil haut " + fmt(D.params.infl_hi, 1) + " %", flat(D.params.infl_hi, n), red, dash),
      line("Seuil bas " + fmt(D.params.infl_lo, 1) + " %", flat(D.params.infl_lo, n), muted, dash),
    ] }, options: opts(1, 8) });

    new Chart($("#c4"), { data: { labels: H.map((x) => moisCourt(x.m)), datasets: [
      line("Ratio or / TLT", H.map((x) => x.ratio), gold),
      line("Moyenne mobile 7 ans", H.map((x) => x.ma7), blue),
    ] }, options: opts(1, 9) });
  }

  draw();
  initTheme(draw);
})();
