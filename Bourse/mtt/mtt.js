/* MTT metrics: draws the charts and tables from MTT_DATA (mtt-data.js). Chart.js v4, no other
   dependency. Colours follow the site's light/dark theme; everything is rebuilt when it changes. */
(function () {
  "use strict";
  const { initTheme, cssVar } = window.GARP;
  const D = window.MTT_DATA;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MSTART = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const xy = (a) => a.map((p) => ({ x: p[0], y: p[1] }));
  const $ = (id) => document.getElementById(id);
  let T = {};
  const NOTES = {}, LABELS = {};   // per canvas id: annotation items, bar-label formatter

  function theme() {
    const dark = /^#[0-3]/.test(cssVar("--page"));
    T = {
      dark, ink: cssVar("--ink"), ink2: cssVar("--ink-2"), muted: cssVar("--muted"), grid: cssVar("--grid"), axis: cssVar("--axis"),
      teal: dark ? "#5fd0dc" : "#0e8a96", tealFill: dark ? "rgba(95,208,220,.16)" : "rgba(14,138,150,.14)",
      red: dark ? "#f87171" : "#c8414b", redFill: dark ? "rgba(248,113,113,.14)" : "rgba(200,65,75,.12)",
      navy: dark ? "#7ea6f4" : "#14285f", green: dark ? "#4ade80" : "#2e8b57", band: dark ? "rgba(126,166,244,.25)" : "rgba(120,165,220,.45)",
      blue: dark ? "#60a5fa" : "#1f6fbf", steel: dark ? "#7ea3c9" : "#4e79a7", hl: "#e11d2e", yellow: "rgba(250,204,21,.16)",
    };
    Chart.defaults.color = T.ink2;
    Chart.defaults.borderColor = T.grid;
    Chart.defaults.font.size = 11;
  }

  // ---- annotations: shaded x-ranges, reference lines, square markers (options.plugins.mttNotes.items) ----
  function drawNotes(c, items, under) {
    if (!items) return;
    const { ctx, chartArea: a, scales: s } = c;
    items.forEach((it) => {
      if (!!it.under !== under) return;
      const Y = s[it.axis || "y"];
      ctx.save();
      ctx.font = "11px system-ui, sans-serif";
      if (it.type === "box") {
        const x0 = Math.max(a.left, s.x.getPixelForValue(it.x0)), x1 = Math.min(a.right, s.x.getPixelForValue(it.x1));
        if (it.fill) { ctx.fillStyle = it.fill; ctx.fillRect(x0, a.top, x1 - x0, a.bottom - a.top); }
        if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, a.top + 1, x1 - x0 - 2, a.bottom - a.top - 2); }
        if (it.label) { ctx.fillStyle = it.color || T.muted; ctx.textAlign = it.align || "center"; ctx.fillText(it.label, it.align === "right" ? x0 - 4 : (x0 + x1) / 2, a.top + 13 + (it.dy || 0)); }
      } else if (it.type === "hline") {
        const y = Y.getPixelForValue(it.y);
        ctx.strokeStyle = it.color || T.ink; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
        if (it.label) { ctx.fillStyle = it.color || T.ink; ctx.textAlign = "right"; ctx.fillText(it.label, a.right - 28, y + (it.below ? 13 : -5)); }
      } else if (it.type === "vline") {
        const x = s.x.getPixelForValue(it.x);
        ctx.strokeStyle = it.color || T.muted; ctx.lineWidth = 1.5; ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.moveTo(x, a.top + (it.top || 0)); ctx.lineTo(x, a.bottom); ctx.stroke();
        if (it.label) { ctx.fillStyle = T.muted; ctx.textAlign = "left"; ctx.font = "italic 11px system-ui, sans-serif"; ctx.fillText(it.label, x + 6, a.bottom - 8); }
      } else if (it.type === "mark") {
        const x = s.x.getPixelForValue(it.x), y = Y.getPixelForValue(it.y), h = 9;
        ctx.strokeStyle = it.color || T.hl; ctx.lineWidth = 2; ctx.strokeRect(x - h, y - h, 2 * h, 2 * h);
      }
      ctx.restore();
    });
  }
  const notes = {
    id: "mttNotes",
    beforeDatasetsDraw(c) { drawNotes(c, NOTES[c.canvas.id], true); },
    afterDatasetsDraw(c) { drawNotes(c, NOTES[c.canvas.id], false); },
  };
  // ---- value labels above/below bars (options.plugins.mttLabels.fmt) ----
  const labels = {
    id: "mttLabels",
    afterDatasetsDraw(c) {
      const o = { fmt: LABELS[c.canvas.id] };
      if (!o.fmt) return;
      const ctx = c.ctx; ctx.save();
      ctx.fillStyle = T.ink2; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "center";
      c.getDatasetMeta(0).data.forEach((b, i) => {
        const v = c.data.datasets[0].data[i];
        ctx.fillText(o.fmt(v), b.x, v >= 0 ? b.y - 5 : b.y + 13);
      });
      ctx.restore();
    },
  };
  Chart.register(notes, labels);

  const fixed = (vals) => (s) => { s.ticks = vals.map((v) => ({ value: v })); };
  const line = (data, color, extra) => Object.assign({ data, borderColor: color, borderWidth: 1.6, pointRadius: 0, pointHitRadius: 6, tension: 0, parsing: false }, extra);
  function opts(o) {
    return Object.assign({ responsive: true, animation: false, interaction: { mode: "nearest", axis: "x", intersect: false } }, o);
  }
  const tip = (title, value) => ({ callbacks: { title: (i) => title(i[0].parsed.x, i[0]), label: (i) => (i.dataset.label ? i.dataset.label + ": " : "") + value(i.parsed.y, i) } });

  // ---------- 1-3: seasonality ----------
  function seasonal(id, vals, yMin, yMax, step) {
    const dayLabel = (d) => { let m = 11; while (MSTART[m] > d) m--; return (Math.round(d) - MSTART[m] + 1) + " " + MON[m]; };
    NOTES[id] = [{ type: "box", under: true, x0: 318, x1: 364, fill: T.yellow }];
    new Chart($(id), {
      type: "line",
      data: { datasets: [line(vals.map((v, i) => ({ x: i, y: v })), T.teal, { fill: "start", backgroundColor: T.tealFill })] },
      options: opts({
        plugins: { legend: { display: false }, tooltip: tip(dayLabel, (v) => v.toFixed(1)) },
        scales: {
          x: { type: "linear", min: 0, max: 364, afterBuildTicks: fixed(MSTART), ticks: { callback: (v) => MON[MSTART.indexOf(v)], autoSkip: false, maxRotation: 0, font: { size: 10 } } },
          y: { min: yMin, max: yMax, ticks: { stepSize: step } },
        },
      }),
    });
  }

  // ---------- 4: tech forward P/E ----------
  function techPE() {
    const d = D.techpe, last = d[d.length - 1];
    const low20 = d.filter((p) => p[0] > 2020.1 && p[0] < 2020.4).reduce((a, p) => (p[1] < a[1] ? p : a));
    const yr = (x) => MON[Math.min(11, Math.floor((x % 1) * 12))] + " " + Math.floor(x);
    NOTES.cPE = [{ type: "hline", y: 16.45, label: "Pandemic low", below: true }, { type: "mark", x: low20[0], y: 16.8 }, { type: "mark", x: last[0], y: 16.8 }];
    new Chart($("cPE"), {
      type: "line",
      data: { datasets: [line(xy(d), T.ink, { borderWidth: 1.2 })] },
      options: opts({
        plugins: { legend: { display: false }, tooltip: tip(yr, (v) => v.toFixed(1) + "x") },
        scales: {
          x: { type: "linear", min: 2016.8, max: 2027.3, afterBuildTicks: fixed([2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]), ticks: { callback: (v) => String(v), autoSkip: false, maxRotation: 0 } },
          y: { position: "right", min: 14, max: 35, afterBuildTicks: fixed([15, 20, 25, 30, 35]) },
        },
      }),
    });
  }

  // ---------- 5: $S5FD ----------
  function breadth() {
    const date = (e) => new Date(e * 864e5);
    const ticks = [];
    for (let y = 2025, m = 5; y < 2026 || m <= 9; m += 2) { if (m > 11) { m -= 12; y++; } ticks.push(Date.UTC(y, m, 1) / 864e5); }
    NOTES.cBr = [{ type: "hline", y: 10.33, color: T.blue, label: "10.33" }];
    new Chart($("cBr"), {
      type: "line",
      data: { datasets: [line(xy(D.breadth), T.red, { borderWidth: 1.2, fill: "start", backgroundColor: T.redFill })] },
      options: opts({
        plugins: { legend: { display: false },
          tooltip: tip((x) => { const d = date(x); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); }, (v) => v.toFixed(1) + "%") },
        scales: {
          x: { type: "linear", min: D.breadth[0][0] - 3, max: D.breadth[D.breadth.length - 1][0] + 4, afterBuildTicks: fixed(ticks),
            ticks: { callback: (v) => { const d = date(v); return MON[d.getUTCMonth()] + " '" + String(d.getUTCFullYear()).slice(2); }, autoSkip: false, maxRotation: 0 } },
          y: { type: "logarithmic", position: "right", min: 7, max: 110, afterBuildTicks: fixed([7.2, 8.4, 10.33, 15, 20, 25, 30, 35, 45, 55, 65, 80, 95]),
            ticks: { callback: (v) => v.toFixed(2), autoSkip: false } },
        },
      }),
    });
  }

  // ---------- 6: BofA FMS tech allocation ----------
  function fms() {
    const v = D.bofa.values, lab = [];
    let [y, m] = D.bofa.start;
    for (let i = 0; i < v.length; i++) { lab.push(MON[m - 1] + " '" + String(y).slice(2)); if (++m > 12) { m = 1; y++; } }
    const n = v.length - 1;
    new Chart($("cFms"), {
      type: "bar",
      data: { labels: lab, datasets: [{ label: "Net % OW Tech (MoM change, ppt)", data: v, backgroundColor: v.map((_, i) => (i === n ? T.hl : T.navy)), barPercentage: 1, categoryPercentage: 0.92 }] },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: true, labels: { boxWidth: 10, generateLabels: () => [{ text: "Net % OW Tech (MoM change, ppt)", fillStyle: T.navy, strokeStyle: T.navy, fontColor: T.ink2 }, { text: "Nov '26", fillStyle: T.hl, strokeStyle: T.hl, fontColor: T.ink2 }] }, onClick: () => {} },
          tooltip: { callbacks: { label: (i) => (i.parsed.y > 0 ? "+" : "") + i.parsed.y.toFixed(0) + " ppt" } } },
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, callback(val) { const l = this.getLabelForValue(val); return l.startsWith("Jan") && Number(l.slice(-2)) % 2 === 0 ? l.slice(-3) : null; } } },
          y: { min: -40, max: 40, ticks: { stepSize: 10 } },
        },
      }),
    });
  }

  // ---------- 7-8: bars ----------
  function bars(id, lab, vals, colors, fmt, yOpt, xTicks) {
    LABELS[id] = xTicks ? null : fmt;
    new Chart($(id), {
      type: "bar",
      data: { labels: lab, datasets: [{ data: vals, backgroundColor: colors, categoryPercentage: 0.78, barPercentage: 1 }] },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (i) => fmt(i.parsed.y) } } },
        scales: { x: { grid: { display: false }, ticks: Object.assign({ autoSkip: false }, xTicks || { maxRotation: 0, font: { size: 10 } }) }, y: yOpt },
      }),
    });
  }

  // ---------- 9: midterm elections ----------
  function midterm() {
    const m = D.midterm, pts = (a) => a.map((v, i) => ({ x: i, y: v }));
    const starts = [0, 31, 62, 92, 123, 153, 184, 215, 243], names = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
    const day = (d) => { let k = 8; while (starts[k] > d) k--; return (Math.round(d) - starts[k] + 1) + " " + names[k]; };
    const pc = (v) => (v < 0 ? "(" + Math.abs(v) + ")%" : v + "%");
    NOTES.cMid = [{ type: "vline", x: 125, label: "Election Day", top: 60 }, { type: "hline", y: 0, color: T.axis }];
    new Chart($("cMid"), {
      type: "line",
      data: { datasets: [
        line(pts(m.upper), "transparent", { label: "90th %ile", borderWidth: 0 }),
        line(pts(m.lower), "transparent", { label: "10th %ile", borderWidth: 0, fill: "-1", backgroundColor: T.band }),
        line(pts(m.median), T.navy, { label: "Median", borderWidth: 2 }),
        line(pts(m.average), T.green, { label: "Average", borderWidth: 2 }),
      ] },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: true, labels: { boxWidth: 14, boxHeight: 2, filter: (l) => l.datasetIndex > 1 } },
          tooltip: tip(day, (v) => (v > 0 ? "+" : "") + v.toFixed(1) + "%") },
        scales: {
          x: { type: "linear", min: 0, max: 243, afterBuildTicks: fixed(starts), ticks: { callback: (v) => names[starts.indexOf(v)], autoSkip: false, maxRotation: 0 } },
          y: { min: -20, max: 20, ticks: { stepSize: 5, callback: pc } },
        },
      }),
    });
  }

  // ---------- 10: Trump terms ----------
  function trump() {
    const lab = (mo) => { const k = Math.round(mo); return MON[k % 12] + "-" + String(17 + Math.floor(k / 12)); };
    const t = [];
    for (let k = 0; k <= 46; k += 2) t.push(k);
    new Chart($("cTr"), {
      type: "line",
      data: { datasets: [
        line(xy(D.trump.first), T.green, { label: "Trump 1st term (through 11/30/18): +21.5%" }),
        line(xy(D.trump.second), T.blue, { label: "Trump 2nd term (through 11/30/26): +22.5%" }),
      ] },
      options: opts({
        plugins: { legend: { display: true, align: "start", labels: { boxWidth: 18, boxHeight: 2 } },
          tooltip: tip((x) => "Month " + x.toFixed(1) + " (" + lab(Math.floor(x)) + " in the 1st term)", (v) => (v > 0 ? "+" : "") + v.toFixed(1) + "%") },
        scales: {
          x: { type: "linear", min: -0.5, max: 48, afterBuildTicks: fixed(t), ticks: { callback: lab, autoSkip: false, maxRotation: 90, minRotation: 90, font: { size: 10 } } },
          y: { min: -30, max: 70, ticks: { stepSize: 10 } },
        },
      }),
    });
  }

  // ---------- 11: volatility composite ----------
  function vol() {
    const names = { 2024.5: "2024 · Election year", 2025.5: "2025 · Post election year", 2026.5: "2026 · Mid election year", 2027.5: "2027 · Pre election year" };
    const when = (x) => MON[Math.min(11, Math.floor((x % 1) * 12))] + " " + Math.floor(x);
    NOTES.cVol = [
      { type: "box", under: true, x0: 2025.644, x1: 2025.862, fill: "rgba(244,114,182,.28)", label: "Period of increased volatility ahead", align: "right" },
      { type: "box", under: false, x0: 2026, x1: 2027, stroke: T.hl },
      { type: "vline", x: 2025, color: T.grid }, { type: "vline", x: 2027, color: T.grid },
    ];
    new Chart($("cVol"), {
      type: "line",
      data: { datasets: [
        line(xy(D.vol.composite), T.ink, { label: "Seasonal composite (left)", yAxisID: "y" }),
        line(xy(D.vol.actual), T.hl, { label: "Actual 2024–25 (right)", yAxisID: "y1" }),
      ] },
      options: opts({
        plugins: { legend: { display: true, align: "start", labels: { boxWidth: 18, boxHeight: 2 } }, tooltip: tip(when, (v) => v.toFixed(1)) },
        scales: {
          x: { type: "linear", min: 2024, max: 2028, grid: { display: false }, afterBuildTicks: fixed([2024.5, 2025.5, 2026.5, 2027.5]), ticks: { callback: (v) => names[v], autoSkip: false, maxRotation: 0 } },
          y: { min: -2, max: 11, afterBuildTicks: fixed([0, 3, 6, 9]), ticks: { callback: (v) => v.toFixed(2) } },
          y1: { position: "right", min: -4.9, max: 90.4, grid: { display: false }, afterBuildTicks: fixed([0, 30, 60]), ticks: { color: T.hl, callback: (v) => v.toFixed(2) } },
        },
      }),
    });
  }

  // ---------- tables ----------
  const heat = (v, scale) => {
    if (v == null || v === 0) return "";
    const a = (0.06 + 0.5 * Math.min(1, Math.abs(v) / scale)).toFixed(2);
    return ` style="background:rgba(${v > 0 ? "34,160,80" : "220,50,50"},${a})"`;
  };
  const pct = (v, sign) => (v == null ? "?" : (sign && v > 0 ? "+" : "") + (Object.is(v, -0) ? "-0.0" : v.toFixed(1)) + "%");

  function table200() {
    const t = D.t200, cell = (v, i) => `<td${i === 5 ? ' class="sep"' : ""}${heat(v, i < 5 ? 25 : 22)}>${pct(v)}</td>`;
    const sum = (r) => `<tr class="sum"><td class="l" colspan="2">${r[0]}</td>${r.slice(1).map((v, i) => `<td${i === 5 ? ' class="sep"' : ""}>${v == null ? "" : pct(v)}</td>`).join("")}</tr>`;
    $("t200").innerHTML =
      `<thead><tr><th colspan="2"></th><th class="grp" colspan="5">S&amp;P 500 forward returns</th><th class="grp sep" colspan="3">Max drawdown</th></tr>
       <tr><th class="l">Signal date</th><th>Days above</th><th>1 week</th><th>1 month</th><th>3 months</th><th>6 months</th><th>12 months</th><th class="sep">3 months</th><th>6 months</th><th>12 months</th></tr></thead><tbody>` +
      t.rows.map((r, k) => `<tr${k === t.rows.length - 1 ? ' class="hl"' : ""}><td class="l">${r[0]}</td><td>${r[1]}</td>${r.slice(2).map(cell).join("")}</tr>`).join("") +
      `<tr class="sec"><td colspan="10">150+ days above (n=35; 12-month n=34)</td></tr>` + t.signal.map(sum).join("") +
      `<tr class="sec"><td colspan="10">All days since 1950 (baseline)</td></tr>` + t.baseline.map(sum).join("") + "</tbody>";
  }

  function tableDec() {
    const t = D.dec, c = (v) => `<td class="${v == null ? "" : v > 0 ? "pos" : "neg"}">${pct(v, true)}</td>`;
    const row = (r, cls, plain) => `<tr${cls ? ` class="${cls}"` : ""}><td class="l">${r[0]}</td>${r.slice(1).map((v) => (plain ? `<td>${v.toFixed(1)}%</td>` : c(v))).join("")}</tr>`;
    $("tDec").innerHTML =
      `<thead><tr><th class="l">Year</th><th>September</th><th>October</th><th>November</th><th>December</th></tr></thead><tbody>` +
      t.rows.map((r) => row(r, r[0] === 2026 ? "hl" : "")).join("") +
      t.stats.map((r) => row(r, "sum", r[0] === "% Higher")).join("") +
      `<tr class="sec"><td colspan="5">All years since 1950</td></tr>` +
      t.all.map((r) => row(r, "sum", /Higher/.test(r[0]))).join("") + "</tbody>";
  }

  function build() {
    seasonal("cNas", D.nasdaq, 100, 114, 2);
    seasonal("cDax", D.dax, 98, 110, 2);
    seasonal("cCac", D.cac, 99, 106, 1);
    techPE(); breadth(); fms();
    bars("cSanta", D.santa.labels.map((l) => (l.length > 12 ? [l.slice(0, l.lastIndexOf(" ")), l.slice(l.lastIndexOf(" ") + 1)] : l)), D.santa.values, T.steel, (v) => v.toFixed(2) + "%",
      { min: 0, max: 1.2, ticks: { stepSize: 0.1, callback: (v) => v.toFixed(2) + "%" } });
    bars("cGs", D.gs2w.labels, D.gs2w.values, D.gs2w.labels.map((l) => (l === "1H Dec" ? T.hl : T.navy)), (v) => (v > 0 ? "+" : "") + v.toFixed(2) + "%",
      { min: -0.5, max: 2.5, ticks: { stepSize: 0.5, callback: (v) => v.toFixed(1) + "%" } }, { maxRotation: 90, minRotation: 90, font: { size: 10 } });
    midterm(); trump(); vol();
  }

  table200(); tableDec();
  theme(); build();
  initTheme(() => {
    document.querySelectorAll("canvas").forEach((c) => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
    theme(); build();
  });
})();
