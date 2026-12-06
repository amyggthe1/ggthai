/* MTT metrics: draws the charts and tables from window.MTT (../data/mtt.js, rebuilt on every
   data refresh by scripts/build_mtt.py). window.MTT_TRACED (mtt-data.js) only carries the traced
   backdrop of the forward P/E graph. Chart.js v4, no other dependency. Colours follow the site's
   light/dark theme; everything is rebuilt when it changes. */
(function () {
  "use strict";
  const { initTheme, cssVar } = window.GARP;
  const D = window.MTT, TR = window.MTT_TRACED || {};
  const $ = (id) => document.getElementById(id);
  if (!D) {
    document.querySelector("main").insertAdjacentHTML("afterbegin", '<div class="banner warn" style="margin:16px 0">No data yet: data/mtt.js is missing. Run scripts/fetch_mtt.py then scripts/build_mtt.py.</div>');
    return;
  }
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MSTART = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const xy = (a) => a.map((p) => ({ x: p[0], y: p[1] }));
  const seq = (a, x0) => a.map((v, i) => ({ x: (x0 || 0) + i, y: v }));
  const sign = (v, n) => (v > 0 ? "+" : "") + v.toFixed(n == null ? 1 : n) + "%";
  // Every full date on the page is DD-MM-YYYY.
  const p2 = (n) => String(n).padStart(2, "0");
  const longDate = (iso) => { const [y, m, d] = iso.split("-"); return p2(d) + "-" + p2(m) + "-" + y; };
  const edate = (e) => { const d = new Date(e * 864e5); return p2(d.getUTCDate()) + "-" + p2(d.getUTCMonth() + 1) + "-" + d.getUTCFullYear(); };
  const mdy = (s) => { const [m, d, y] = String(s).split("/"); return y ? p2(d) + "-" + p2(m) + "-" + y : s; };   // build_mtt.py writes M/D/YYYY
  let T = {};
  const NOTES = {}, LABELS = {};   // per canvas id: annotation items, bar-label formatter

  // Seasonality period, shared by the six charts: years Y0..Y1 of the slider, or a preset button.
  const SEAS_KEYS = Object.keys(D.seasonality || {});
  // The slider starts at the second-oldest history (Nasdaq Composite, 1972), not at the S&P 500's 1928:
  // below that, moving the handle would change one chart only. "All years" still uses each index's full history.
  const SY_FIRSTS = SEAS_KEYS.map((k) => D.seasonality[k].first_year).sort((a, b) => a - b);
  const SY_ALL = SY_FIRSTS[0], SY_MIN = SY_FIRSTS.length > 1 ? SY_FIRSTS[1] : SY_FIRSTS[0];
  const SY_MAX = Math.max(...SEAS_KEYS.map((k) => D.seasonality[k].first_year + D.seasonality[k].paths.length - 1));
  const PRESETS = { max: null, "30y": 30, "20y": 20, "10y": 10, "5y": 5 };
  const period = { y0: SY_ALL, y1: SY_MAX, preset: "max" };
  try {
    const sv = JSON.parse(localStorage.getItem("mttPeriod") || "null");
    if (sv && sv.preset in PRESETS) { period.preset = sv.preset; if (PRESETS[sv.preset]) period.y0 = SY_MAX - PRESETS[sv.preset] + 1; }
    else if (sv && sv.y0 >= SY_MIN && sv.y1 <= SY_MAX && sv.y0 <= sv.y1) { period.y0 = sv.y0; period.y1 = sv.y1; period.preset = null; }
  } catch (e) {}

  function theme() {
    const dark = /^#[0-3]/.test(cssVar("--page"));
    T = {
      dark, ink: cssVar("--ink"), ink2: cssVar("--ink-2"), muted: cssVar("--muted"), grid: cssVar("--grid"), axis: cssVar("--axis"),
      teal: dark ? "#5fd0dc" : "#0e8a96", tealFill: dark ? "rgba(95,208,220,.16)" : "rgba(14,138,150,.14)",
      red: dark ? "#f87171" : "#c8414b", redFill: dark ? "rgba(248,113,113,.14)" : "rgba(200,65,75,.12)",
      navy: dark ? "#7ea6f4" : "#14285f", green: dark ? "#4ade80" : "#2e8b57", band: dark ? "rgba(126,166,244,.25)" : "rgba(120,165,220,.45)",
      blue: dark ? "#60a5fa" : "#1f6fbf", steel: dark ? "#7ea3c9" : "#4e79a7", hl: "#e11d2e", now: dark ? "#fbbf24" : "#d97706",
      faint: dark ? "rgba(240,239,236,.45)" : "rgba(11,11,11,.4)",
    };
    Chart.defaults.color = T.ink2;
    Chart.defaults.borderColor = T.grid;
    Chart.defaults.font.size = 11;
  }

  // ---- annotations: shaded x-ranges, reference lines, square markers (NOTES[canvas id]) ----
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
      }
      ctx.restore();
    });
  }
  Chart.register({
    id: "mttNotes",
    beforeDatasetsDraw(c) { drawNotes(c, NOTES[c.canvas.id], true); },
    afterDatasetsDraw(c) { drawNotes(c, NOTES[c.canvas.id], false); },
  }, {
    id: "mttLabels",   // value labels above/below bars
    afterDatasetsDraw(c) {
      const fmt = LABELS[c.canvas.id];
      if (!fmt) return;
      const ctx = c.ctx; ctx.save();
      ctx.fillStyle = T.ink2; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "center";
      c.getDatasetMeta(0).data.forEach((b, i) => {
        const v = c.data.datasets[0].data[i];
        ctx.fillText(fmt(v), b.x, v >= 0 ? b.y - 5 : b.y + 13);
      });
      ctx.restore();
    },
  });

  const fixed = (vals) => (s) => { s.ticks = vals.map((v) => ({ value: v })); };
  const line = (data, color, extra) => Object.assign({ data, borderColor: color, backgroundColor: color, borderWidth: 1.6, pointRadius: 0, pointHitRadius: 6, tension: 0, parsing: false }, extra);
  const opts = (o) => Object.assign({ responsive: true, animation: false, interaction: { mode: "nearest", axis: "x", intersect: false } }, o);
  const tip = (title, value) => ({ callbacks: { title: (i) => title(i[0].parsed.x, i[0]), label: (i) => (i.dataset.label ? i.dataset.label + ": " : "") + value(i.parsed.y, i) } });
  const legend = (extra) => ({ display: true, align: "start", labels: Object.assign({ boxWidth: 18, boxHeight: 2 }, extra) });
  const set = (id, html) => { const e = $(id); if (e) e.innerHTML = html; };

  // ---------- seasonality ----------
  const SEAS = [["cNas", "IXIC"], ["cDax", "GDAXI"], ["cCac", "FCHI"], ["cSpx", "GSPC"], ["cDow", "DJI"], ["cNdx", "NDX"]];
  function seasonal(id, key) {
    const s = (D.seasonality || {})[key];
    if (!s) return;
    // The years of the selected period this index has (it may start later than the slider does).
    const a = Math.max(period.y0, s.first_year), b = Math.min(period.y1, s.first_year + s.paths.length - 1);
    const used = [];
    for (let y = a; y <= b; y++) { const p = s.paths[y - s.first_year]; if (p) used.push(p); }
    const avg = used.length ? s.x.map((x, i) => ({ x, y: used.reduce((t, p) => t + p[i], 0) / used.length })) : [];
    const dayLabel = (d) => { let m = 11; while (MSTART[m] > d) m--; return p2(Math.round(d) - MSTART[m] + 1) + "-" + p2(m + 1); };
    const cur = s.current, last = cur.path.length - 1;
    const clipped = used.length && period.preset !== "max" && (a > period.y0 || b < period.y1) ? ` &middot; <span class="muted">history starts in ${s.first_year}</span>` : "";
    set(id + "S", (used.length
      ? `Average of ${a === b ? a : a + "&ndash;" + b} (${used.length} year${used.length > 1 ? "s" : ""}): <b>${sign(avg[avg.length - 1].y - 100)}</b> over the year`
      : `No data for ${period.y0}&ndash;${period.y1}: history starts in ${s.first_year}`) +
      ` &middot; ${cur.year} so far: ${sign(cur.path[last] - 100)}` + clipped);
    NOTES[id] = [{ type: "vline", x: last, color: T.faint }];
    new Chart($(id), {
      type: "line",
      data: { datasets: [
        line(avg, T.teal, { label: "Average", fill: "start", backgroundColor: T.tealFill }),
        line(seq(cur.path), T.now, { label: String(cur.year), borderWidth: 1.8 }),
      ] },
      options: opts({
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: { legend: legend(), tooltip: tip(dayLabel, (v) => v.toFixed(1)) },
        scales: {
          x: { type: "linear", min: 0, max: 364, afterBuildTicks: fixed(MSTART), ticks: { callback: (v) => MON[MSTART.indexOf(v)], autoSkip: false, maxRotation: 0, font: { size: 10 } } },
          y: { ticks: { maxTicksLimit: 8 } },
        },
      }),
    });
  }

  // ---------- tech forward P/E ----------
  function techPE() {
    const old = TR.techpe || [], live = (D.forward_pe || []).map((p) => { const d = new Date(p[0] * 864e5), y = d.getUTCFullYear(); return [y + (p[0] - Date.UTC(y, 0, 1) / 864e5) / 365.25, p[1]]; });
    const yr = (x) => MON[Math.min(11, Math.floor((x % 1) * 12))] + " " + Math.floor(x);
    const last = live[live.length - 1];
    if (last) set("csPE", `S&amp;P 500 Information Technology members, sum of market caps &divide; sum of forward earnings (Yahoo Finance): <b>${last[1].toFixed(1)}x</b> on ${edate(D.forward_pe[D.forward_pe.length - 1][0])}, one point added per session. The line is the Bloomberg chart of the video (2017 to Nov 2026), traced, as a backdrop; the two are not the same estimate set, so expect a gap in level.`);
    NOTES.cPE = [{ type: "hline", y: 16.45, label: "Pandemic low (Bloomberg)", below: true }];
    const maxX = Math.max(2027.3, last ? last[0] + 0.4 : 0);
    const years = []; for (let y = 2017; y <= Math.floor(maxX); y++) years.push(y);
    new Chart($("cPE"), {
      type: "line",
      data: { datasets: [
        line(xy(old), T.ink, { label: "Bloomberg, traced from the video", borderWidth: 1.2 }),
        line(xy(live), T.now, { label: "Computed from members' forward P/E", borderWidth: 2, pointRadius: live.length < 40 ? 2.5 : 0 }),
      ] },
      options: opts({
        plugins: { legend: legend(), tooltip: tip(yr, (v) => v.toFixed(1) + "x") },
        scales: {
          x: { type: "linear", min: 2016.8, max: maxX, afterBuildTicks: fixed(years), ticks: { callback: (v) => String(v), autoSkip: false, maxRotation: 0 } },
          y: { position: "right", min: 10, max: 35, afterBuildTicks: fixed([10, 15, 20, 25, 30, 35]) },
        },
      }),
    });
  }

  // ---------- breadth ----------
  function breadth() {
    const b = D.breadth || [];
    if (!b.length) return;
    const last = b[b.length - 1], date = (e) => new Date(e * 864e5);
    const low = b.reduce((a, p) => (p[1] < a[1] ? p : a));
    set("csBr", `Share of S&amp;P 500 members closing above their own 5-day average, recomputed from the daily closes of today's members (Barchart's $S5FD is the same measure): <b>${last[1].toFixed(1)}%</b> on ${edate(last[0])} &middot; low of the window ${low[1].toFixed(1)}% on ${edate(low[0])} &middot; log scale`);
    const ticks = [];
    const d0 = date(b[0][0]);
    for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth() + 1; Date.UTC(y, m, 1) / 864e5 <= last[0]; m += 2) { if (m > 11) { m -= 12; y++; } ticks.push(Date.UTC(y, m, 1) / 864e5); }
    NOTES.cBr = [{ type: "hline", y: last[1], color: T.blue, label: last[1].toFixed(2) }];
    const yMin = Math.max(1, Math.min(7, Math.floor(low[1] - 1)));
    new Chart($("cBr"), {
      type: "line",
      data: { datasets: [line(xy(b), T.red, { borderWidth: 1.2, fill: "start", backgroundColor: T.redFill })] },
      options: opts({
        plugins: { legend: { display: false }, tooltip: tip(edate, (v) => v.toFixed(1) + "%") },
        scales: {
          x: { type: "linear", min: b[0][0] - 3, max: last[0] + 4, afterBuildTicks: fixed(ticks),
            ticks: { callback: (v) => { const d = date(v); return MON[d.getUTCMonth()] + " '" + String(d.getUTCFullYear()).slice(2); }, autoSkip: false, maxRotation: 0 } },
          y: { type: "logarithmic", position: "right", min: yMin, max: 110, afterBuildTicks: fixed([5, 7, 10, 15, 20, 25, 30, 35, 45, 55, 65, 80, 95].filter((v) => v >= yMin)),
            ticks: { callback: (v) => String(v), autoSkip: false } },
        },
      }),
    });
  }

  // ---------- BofA FMS tech allocation ----------
  function fms() {
    const f = D.fms;
    if (!f) return;
    const v = f.values, lab = f.months.map((m) => MON[Number(m.slice(5)) - 1] + " '" + m.slice(2, 4));
    const n = v.length - 1;
    const lowBefore = (() => { for (let i = n - 1; i >= 0; i--) if (v[i] <= v[n]) return lab[i]; return null; })();
    set("csFms", `Net % overweight tech, month-on-month change in percentage points &middot; BofA Global Fund Manager Survey &middot; latest ${lab[n]}: <b>${v[n] > 0 ? "+" : ""}${v[n].toFixed(0)} ppt</b>${v[n] < 0 && lowBefore ? ", the biggest cut since " + lowBefore : ""} &middot; history traced from the video, new months typed into mtt/fms_tech.csv`);
    new Chart($("cFms"), {
      type: "bar",
      data: { labels: lab, datasets: [{ data: v, backgroundColor: v.map((_, i) => (i === n ? T.hl : T.navy)), barPercentage: 1, categoryPercentage: 0.92 }] },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (i) => (i.parsed.y > 0 ? "+" : "") + i.parsed.y.toFixed(0) + " ppt" } } },
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, callback(val) { const l = this.getLabelForValue(val); return l.startsWith("Jan") && Number(l.slice(-2)) % 2 === 0 ? l.slice(-3) : null; } } },
          y: { min: -40, max: 40, ticks: { stepSize: 10 } },
        },
      }),
    });
  }

  // ---------- bars ----------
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
  function santa() {
    const s = D.santa;
    if (!s) return;
    const top = Math.max(1.2, Math.ceil(Math.max(...s.values) * 10 + 1) / 10);
    set("csSanta", `Average return over the last 5 sessions of the year and the first 2 of the next, ${s.spans[0][0]} to ${s.spans[0][1]} (${s.spans[0][2]} rallies; bond ETFs from ${Math.min(...s.spans.slice(3).map((x) => x[0]))}&ndash;${Math.max(...s.spans.slice(3).map((x) => x[0]))}) &middot; price return for the indices, total return for the bond ETFs`);
    bars("cSanta", s.labels.map((l) => l.replace(" (", "|(").split(/\|| (?=Bonds|Bond|Treasuries|7-10y)/)), s.values, T.steel, (v) => v.toFixed(2) + "%",
      { min: Math.min(0, Math.floor(Math.min(...s.values) * 10) / 10), max: top, ticks: { callback: (v) => v.toFixed(2) + "%" } });
  }
  function halves() {
    const g = D.gs2w;
    if (!g) return;
    const rank = g.labels.indexOf(g.current) + 1;
    set("csGs", `Since ${g.since}, first half = previous month-end to the 15th, second half = 15th to month-end; sorted from best to worst &middot; the half-month we are in, <b>${g.current}</b>, is in red: median ${sign(g.values[rank - 1], 2)}, rank ${rank} of 24`);
    const lo = Math.min(-0.5, Math.floor(Math.min(...g.values) * 2) / 2), hi = Math.max(2, Math.ceil(Math.max(...g.values) * 2) / 2);
    bars("cGs", g.labels, g.values, g.labels.map((l) => (l === g.current ? T.hl : T.navy)), (v) => sign(v, 2),
      { min: lo, max: hi, ticks: { stepSize: 0.5, callback: (v) => v.toFixed(1) + "%" } }, { maxRotation: 90, minRotation: 90, font: { size: 10 } });
  }

  // ---------- midterm elections ----------
  function midterm() {
    const m = D.midterm;
    if (!m) return;
    const x0 = -m.before, pc = (v) => (v < 0 ? "(" + Math.abs(v) + ")%" : v + "%");
    // month starts as session offsets from Election Day (about 21 sessions a month)
    const starts = [-87, -65, -44, -23, -2, 19, 40, 61], names = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"];
    const ds = [
      line(seq(m.upper, x0), "transparent", { label: "90th %ile", borderWidth: 0 }),
      line(seq(m.lower, x0), "transparent", { label: "10th %ile", borderWidth: 0, fill: "-1", backgroundColor: T.band }),
      line(seq(m.median, x0), T.navy, { label: "Median", borderWidth: 2 }),
      line(seq(m.average, x0), T.green, { label: "Average", borderWidth: 2 }),
    ];
    let note = "";
    if (m.current) {
      const p = m.current.path, k = p.length - 1 - m.before;
      ds.push(line(seq(p, x0), T.now, { label: String(m.current.year), borderWidth: 2.2 }));
      note = ` &middot; <b>${m.current.year}: ${sign(p[p.length - 1])}</b> ${k >= 0 ? k + " sessions after" : -k + " sessions before"} Election Day, against a median of ${sign(m.median[p.length - 1])}`;
    }
    set("csMid", `S&amp;P 500, % change against the Election Day close, midterm years ${m.years[0]}&ndash;${m.years[m.years.length - 1]} (${m.years.length}) &middot; band = 10th to 90th percentile${note}`);
    NOTES.cMid = [{ type: "vline", x: 0, label: "Election Day", top: 40 }, { type: "hline", y: 0, color: T.axis }];
    const all = [].concat(m.upper, m.lower, m.current ? m.current.path : []);
    new Chart($("cMid"), {
      type: "line",
      data: { datasets: ds },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: legend({ filter: (l) => l.datasetIndex > 1 }),
          tooltip: tip((x) => (x === 0 ? "Election Day" : Math.abs(x) + " sessions " + (x < 0 ? "before" : "after")), (v) => sign(v)) },
        scales: {
          x: { type: "linear", min: x0, max: m.after, afterBuildTicks: fixed(starts), ticks: { callback: (v) => names[starts.indexOf(v)], autoSkip: false, maxRotation: 0 } },
          y: { min: Math.min(-20, 5 * Math.floor(Math.min(...all) / 5)), max: Math.max(20, 5 * Math.ceil(Math.max(...all) / 5)), ticks: { stepSize: 5, callback: pc } },
        },
      }),
    });
  }

  // ---------- Trump terms ----------
  function trump() {
    const t = D.terms;
    if (!t) return;
    const lab = (mo) => { const k = Math.round(mo); return MON[k % 12] + "-" + String(17 + Math.floor(k / 12)); };
    const ticks = []; for (let k = 0; k <= 46; k += 2) ticks.push(k);
    const us = longDate;
    const all = t.first.points.concat(t.second.points).map((p) => p[1]);
    new Chart($("cTr"), {
      type: "line",
      data: { datasets: [
        line(xy(t.first.points), T.green, { label: `Trump 1st term (through ${us(t.first.same_point_date)}): ${sign(t.first.same_point)}` }),
        line(xy(t.second.points), T.blue, { label: `Trump 2nd term (through ${us(t.second.last_date)}): ${sign(t.second.last)}`, borderWidth: 2 }),
      ] },
      options: opts({
        plugins: { legend: legend(), tooltip: tip((x) => "Month " + x.toFixed(1) + " (" + lab(Math.floor(x)) + " in the 1st term)", (v) => sign(v)) },
        scales: {
          x: { type: "linear", min: -0.5, max: 48, afterBuildTicks: fixed(ticks), ticks: { callback: lab, autoSkip: false, maxRotation: 90, minRotation: 90, font: { size: 10 } } },
          y: { min: 10 * Math.floor(Math.min(...all) / 10), max: 10 * Math.ceil(Math.max(...all) / 10), ticks: { stepSize: 10 } },
        },
      }),
    });
  }

  // ---------- volatility cycle ----------
  function vol() {
    const v = D.vol;
    if (!v) return;
    const kinds = ["Election year", "Post election year", "Mid election year", "Pre election year"];
    const when = (x) => MON[Math.min(11, Math.floor((x % 1) * 12))] + " " + Math.floor(x);
    const last = v.actual[v.actual.length - 1], year = Math.floor(last[0]);
    const avgNow = v.composite.reduce((a, p) => (Math.abs(p[0] - last[0]) < Math.abs(a[0] - last[0]) ? p : a));
    set("csVol", `S&amp;P 500 realized volatility over 21 sessions, annualized, in % &middot; composite = average of ${v.first_year}&ndash;${v.start - 1} by position in the 4-year cycle &middot; latest ${last[1].toFixed(1)}% against ${avgNow[1].toFixed(1)}% for this point of the cycle &middot; ${year} boxed`);
    NOTES.cVol = [{ type: "box", under: false, x0: year, x1: year + 1, stroke: T.hl }];
    for (let k = 1; k < 4; k++) NOTES.cVol.push({ type: "vline", x: v.start + k, color: T.grid });
    const tk = [0, 1, 2, 3].map((k) => v.start + k + 0.5);
    new Chart($("cVol"), {
      type: "line",
      data: { datasets: [
        line(xy(v.composite), T.ink, { label: `Seasonal composite (${v.years} years)`, borderWidth: 1.8 }),
        line(xy(v.actual), T.hl, { label: `Actual ${v.start}–${year}`, borderWidth: 1.4 }),
      ] },
      options: opts({
        plugins: { legend: legend(), tooltip: tip(when, (y) => y.toFixed(1) + "%") },
        scales: {
          x: { type: "linear", min: v.start, max: v.start + 4, grid: { display: false }, afterBuildTicks: fixed(tk), ticks: { callback: (x) => Math.floor(x) + " · " + kinds[Math.floor(x) - v.start], autoSkip: false, maxRotation: 0 } },
          y: { min: 0, ticks: { callback: (y) => y + "%" } },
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
  const pct = (v, plus) => (v == null ? "?" : (plus && v > 0 ? "+" : "") + (Object.is(v, -0) ? "-0.0" : v.toFixed(1)) + "%");

  // The two tables are recomputed here from the daily closes (D.spx) with the reader's settings.
  // Defaults reproduce the Carson tables of the video; without D.spx the prebuilt D.t200 / D.dec are shown.
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const SPX = (() => {
    const s = D.spx;
    if (!s || !s.c || !s.c.length) return null;
    const day = [s.d0];
    s.dd.forEach((g) => day.push(day[day.length - 1] + g));
    const ym = day.map((e) => { const d = new Date(e * 864e5); return d.getUTCFullYear() * 12 + d.getUTCMonth(); });
    return { c: s.c, day, ym, n: s.c.length };
  })();
  const r1 = (v) => Math.round(v * 10) / 10;
  const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
  const stat3 = (cols, label) => [
    [label + "Average"].concat(cols.map((c) => (c && c.length ? r1(mean(c)) : null))),
    [label + "Median"].concat(cols.map((c) => (c && c.length ? r1(median(c)) : null))),
    [label + "% Higher"].concat(cols.map((c) => (c && c.length ? r1(100 * c.filter((v) => v > 0).length / c.length) : null))),
  ];
  const FWD = [5, 21, 63, 126, 252], DDW = [63, 126, 252];
  const cfg = { ma: 200, run: 150, dir: "below", since: 1950, month: 11, k: 3, sign: "down" };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem("mttTables") || "{}")); } catch (e) {}
  const saveCfg = () => { try { localStorage.setItem("mttTables", JSON.stringify(cfg)); } catch (e) {} };

  // First close on the other side of the moving average after `run`+ consecutive closes on one side.
  function calcMA() {
    const { c, day, n } = SPX, L = cfg.ma;
    const year = (i) => new Date(day[i] * 864e5).getUTCFullYear();
    const rows = [];
    let sum = 0, run = 0, prior = false;
    for (let i = 0; i < n; i++) {
      sum += c[i]; if (i >= L) sum -= c[i - L];
      if (i < L - 1) continue;
      const above = c[i] > sum / L;
      prior = cfg.dir === "below" ? above : !above;       // the side the run is counted on
      if (prior) { run++; continue; }
      if (run >= cfg.run && year(i) >= cfg.since) {
        const fwd = FWD.map((k) => (i + k < n ? r1((c[i + k] / c[i] - 1) * 100) : null));
        const dd = DDW.map((k) => (i + k < n ? r1(Math.min(0, (Math.min(...c.slice(i + 1, i + k + 1)) / c[i] - 1) * 100)) : null));
        rows.push([edate(day[i]), run].concat(fwd, dd));
      }
      run = 0;
    }
    const cols = FWD.concat(DDW).map((_, j) => rows.map((r) => r[2 + j]).filter((v) => v != null));
    const signal = stat3(cols, "");
    signal[2] = signal[2].map((v, j) => (j > 5 ? null : v));          // no "% higher" for drawdowns
    const bcols = FWD.map((k) => { const a = []; for (let i = 0; i + k < n; i++) if (year(i) >= cfg.since) a.push((c[i + k] / c[i] - 1) * 100); return a; });
    const baseline = stat3(bcols, "").map((r) => r.concat([null, null, null]));
    return { rows, signal, baseline, n: rows.length, n12: rows.filter((r) => r[6] != null).length, run_now: run, prior_now: prior };
  }

  function table200() {
    const side = cfg.dir === "below" ? "above" : "below", other = cfg.dir;
    let t = D.t200, live = false;
    if (SPX) { t = calcMA(); live = true; }
    if (!t) return;
    if (!live) t = Object.assign({}, t, { rows: t.rows.map((r) => [mdy(r[0])].concat(r.slice(1))) });
    const cell = (v, i) => `<td${i === 5 ? ' class="sep"' : ""}${heat(v, i < 5 ? 25 : 22)}>${pct(v)}</td>`;
    const sum = (r) => `<tr class="sum"><td class="l" colspan="2">${r[0]}</td>${r.slice(1).map((v, i) => `<td${i === 5 ? ' class="sep"' : ""}>${v == null ? "" : pct(v)}</td>`).join("")}</tr>`;
    const open = (r) => r.slice(2).some((v) => v == null);
    $("t200").innerHTML =
      `<thead><tr><th colspan="2"></th><th class="grp" colspan="5">S&amp;P 500 forward returns</th><th class="grp sep" colspan="3">Max drawdown</th></tr>
       <tr><th class="l">Signal date</th><th>Days ${side}</th><th>1 week</th><th>1 month</th><th>3 months</th><th>6 months</th><th>12 months</th><th class="sep">3 months</th><th>6 months</th><th>12 months</th></tr></thead><tbody>` +
      t.rows.map((r) => `<tr${open(r) ? ' class="hl"' : ""}><td class="l">${r[0]}</td><td>${r[1]}</td>${r.slice(2).map(cell).join("")}</tr>`).join("") +
      (t.rows.length ? "" : `<tr><td class="l" colspan="10">No signal with these settings.</td></tr>`) +
      `<tr class="sec"><td colspan="10">${cfg.run}+ days ${side} (n=${t.n}; 12-month n=${t.n12})</td></tr>` + (t.rows.length ? t.signal.map(sum).join("") : "") +
      `<tr class="sec"><td colspan="10">All days since ${cfg.since} (baseline)</td></tr>` + t.baseline.map(sum).join("") + "</tbody>";
    const now = live
      ? (t.prior_now ? `${side} its ${cfg.ma}-day average for ${t.run_now} sessions` : `${other} its ${cfg.ma}-day average`)
      : (t.above_now ? "above its 200-day average for " + t.days_above_now + " sessions" : "below its 200-day average");
    set("h200", `First close ${other} the ${cfg.ma}-day average after a long run ${side}`);
    set("cs200", `S&amp;P 500 forward returns after ${cfg.run}+ consecutive closes ${side} the ${cfg.ma}-day average (${cfg.since} &ndash; ${longDate(D.asof)}) &middot; today the index is ${now} &middot; rows still filling in are highlighted`);
    set("src200", `Signal = first close ${other} the ${cfg.ma}-day simple average after ${cfg.run} or more consecutive closes ${side}. Forward returns over 5, 21, 63, 126 and 252 sessions. Max drawdown = lowest close in the next 63 / 126 / 252 sessions against the signal close, capped at 0%. Table designed by Carson Investment Research (@ryandetrick), whose settings are 200 days, 150 sessions, close below, since 1950; computed here from Yahoo Finance closes.`);
  }

  // A month's return in the years when the `k` months before it were all down (or all up).
  function calcMonths() {
    const { c, ym, n } = SPX;
    const end = new Map();                                  // year*12+month -> last close of that month
    for (let i = 0; i < n; i++) end.set(ym[i], c[i]);
    const lastYm = ym[n - 1];
    const ret = (m) => (m < lastYm && end.has(m) && end.has(m - 1) ? (end.get(m) / end.get(m - 1) - 1) * 100 : null);   // null: not complete yet
    const offs = []; for (let j = cfg.k; j >= 0; j--) offs.push(-j);
    const ok = cfg.sign === "down" ? (v) => v < 0 : (v) => v > 0;
    const rows = [], all = offs.map(() => []);
    for (let y = cfg.since; y <= Math.floor(lastYm / 12) + 1; y++) {
      const v = offs.map((o) => ret(y * 12 + cfg.month + o));
      v.forEach((x, j) => { if (x != null) all[j].push(x); });
      const cond = v.slice(0, cfg.k);
      if (cond.every((x) => x != null && ok(x))) rows.push([y].concat(v.map((x) => (x == null ? null : r1(x)))));
    }
    const cols = offs.map((_, j) => rows.map((r) => r[1 + j]).filter((x) => x != null));
    return { rows, stats: stat3(cols, ""), all: stat3(all, "All Years "), heads: offs.map((o) => MONTHS[(cfg.month + o + 120) % 12]) };
  }

  function tableDec() {
    let t = D.dec;
    if (SPX) t = calcMonths();
    if (!t) return;
    const heads = t.heads || ["September", "October", "November", "December"], w = heads.length + 1;
    const c = (v) => `<td class="${v == null ? "" : v > 0 ? "pos" : "neg"}">${pct(v, true)}</td>`;
    const row = (r, cls, plain) => `<tr${cls ? ` class="${cls}"` : ""}><td class="l">${r[0]}</td>${r.slice(1).map((v) => (v == null && cls === "sum" ? "<td></td>" : plain ? `<td>${v.toFixed(1)}%</td>` : c(v))).join("")}</tr>`;
    $("tDec").innerHTML =
      `<thead><tr><th class="l">Year</th>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>` +
      t.rows.map((r) => row(r, r[r.length - 1] == null ? "hl" : "")).join("") +
      (t.rows.length ? t.stats.map((r) => row(r, "sum", r[0] === "% Higher")).join("") : `<tr><td class="l" colspan="${w}">No year matches these settings.</td></tr>`) +
      `<tr class="sec"><td colspan="${w}">All years since ${cfg.since}</td></tr>` +
      t.all.map((r) => row(r, "sum", /Higher/.test(r[0]))).join("") + "</tbody>";
    const target = heads[heads.length - 1], before = heads.slice(0, -1);
    const list = before.length > 1 ? before.slice(0, -1).join(", ") + " and " + before[before.length - 1] : before[0];
    const crosses = SPX && cfg.month - cfg.k < 0;
    set("hDec", `${target} after ${cfg.sign === "down" ? "a down" : "an up"} ${list}`);
    set("csDec", `S&amp;P 500 monthly price returns in the years when ${list} ${before.length > 1 ? "were all" : "was"} ${cfg.sign} (since ${cfg.since})` +
      (t.rows.length ? ` &middot; ${t.rows.length} case${t.rows.length > 1 ? "s" : ""}` : "") + (crosses ? ` &middot; the year shown is ${target}'s; earlier months may belong to the year before` : ""));
  }

  // Settings of the two tables: season buttons and fields, kept between visits.
  function tableControls() {
    const h1 = $("ctl200"), h2 = $("ctlDec");
    if (!SPX || !h1 || !h2) return;
    const opt = (vals, cur, lab) => vals.map((v) => `<option value="${v}"${String(v) === String(cur) ? " selected" : ""}>${lab ? lab(v) : v}</option>`).join("");
    h1.innerHTML = `<label>First close <select data-k="dir">${opt(["below", "above"], cfg.dir)}</select></label>
      <label>the <select data-k="ma">${opt([20, 50, 100, 150, 200], cfg.ma)}</select>-day average</label>
      <label>after at least <input type="number" data-k="run" min="5" max="1000" step="5" value="${cfg.run}"> sessions on the other side</label>
      <label>since <input type="number" data-k="since" min="1950" max="${new Date(SPX.day[SPX.n - 1] * 864e5).getUTCFullYear()}" step="1" value="${cfg.since}"></label>
      <button type="button" class="seg mtt-reset" data-reset="1">Video settings</button>`;
    const SEASONS = [["autumn", 11], ["winter", 2], ["spring", 5], ["summer", 8]];
    h2.innerHTML = `<span class="segs">${SEASONS.map(([s, m]) => `<button type="button" class="seg" data-m="${m}">After the ${s}</button>`).join("")}</span>
      <label>Month <select data-k="month">${opt(MONTHS.map((_, i) => i), cfg.month, (i) => MONTHS[i])}</select></label>
      <label>after <select data-k="k">${opt([1, 2, 3, 4, 5, 6], cfg.k)}</select> month(s) all <select data-k="sign">${opt(["down", "up"], cfg.sign)}</select></label>`;
    const num = (k, v) => { const lim = { run: [5, 1000], since: [1950, 2100] }[k]; v = Math.round(Number(v)); return lim ? Math.min(lim[1], Math.max(lim[0], v || lim[0])) : v; };
    const marks = () => h2.querySelectorAll(".seg").forEach((b) => b.classList.toggle("on", cfg.k === 3 && cfg.month === +b.dataset.m));
    const refresh = () => { saveCfg(); marks(); table200(); tableDec(); };
    [h1, h2].forEach((h) => h.querySelectorAll("[data-k]").forEach((e) => e.addEventListener("change", () => {
      const k = e.dataset.k;
      cfg[k] = k === "dir" || k === "sign" ? e.value : num(k, e.value);
      if (e.type === "number") e.value = cfg[k];
      refresh();
    })));
    h2.querySelectorAll(".seg").forEach((b) => b.addEventListener("click", () => {
      cfg.month = +b.dataset.m; cfg.k = 3;
      h2.querySelector('[data-k="month"]').value = cfg.month; h2.querySelector('[data-k="k"]').value = 3;
      refresh();
    }));
    h1.querySelector("[data-reset]").addEventListener("click", () => {
      Object.assign(cfg, { ma: 200, run: 150, dir: "below", since: 1950, month: 11, k: 3, sign: "down" });
      saveCfg(); tableControls(); table200(); tableDec();
    });
    marks();
  }

  function build() {
    SEAS.forEach(([id, key]) => seasonal(id, key));
    techPE(); breadth(); fms(); santa(); halves(); midterm(); trump(); vol();
  }
  function rebuild() {
    document.querySelectorAll("canvas").forEach((c) => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
    theme(); build();
  }

  set("stamp", `Data through ${longDate(D.asof)} &middot; S&amp;P 500 ${D.sp500.toLocaleString("en-US", { minimumFractionDigits: 2 })} &middot; rebuilt ${longDate(D.generated_at.slice(0, 10))}${D.generated_at.slice(10)}` +
    (D.stale && D.stale.length ? ` &middot; not refreshed this time: ${D.stale.join(", ")}` : ""));

  // Seasonality period control: preset buttons and a two-handle slider, as on the regression channel.
  const host = $("seasPeriod");
  if (host && SEAS_KEYS.length) {
    host.innerHTML = `<div class="controls"><span class="segs">${Object.keys(PRESETS).filter((k) => !PRESETS[k] || PRESETS[k] <= SY_MAX - SY_MIN + 1)
      .map((k) => `<button type="button" class="seg" data-p="${k}">${k === "max" ? "All years" : "Last " + PRESETS[k]}</button>`).join("")}</span>
      <span class="small">Years averaged: <b class="plabel"></b> <span class="muted pyears"></span></span></div>
      <div class="range" aria-label="Select the years"><div class="rtrack"><div class="rfill"></div></div>
        <input type="range" class="r0" min="${SY_MIN}" max="${SY_MAX}" step="1" aria-label="First year">
        <input type="range" class="r1" min="${SY_MIN}" max="${SY_MAX}" step="1" aria-label="Last year"></div>
      <div class="rends small muted"><span>${SY_MIN}</span><span>${SY_MAX}</span></div>`;
    const r0 = host.querySelector(".r0"), r1 = host.querySelector(".r1"), fill = host.querySelector(".rfill");
    const sync = () => {
      r0.value = period.y0; r1.value = period.y1;
      r0.style.zIndex = period.y0 > (SY_MIN + SY_MAX) / 2 ? 2 : 1; r1.style.zIndex = 3 - r0.style.zIndex;   // keep a handle reachable when both sit at one end
      const pc = (y) => ((y - SY_MIN) / Math.max(1, SY_MAX - SY_MIN)) * 100;
      const lo = Math.max(period.y0, SY_MIN);
      fill.style.left = pc(lo) + "%"; fill.style.width = (pc(period.y1) - pc(lo)) + "%";
      const n = period.y1 - period.y0 + 1, all = period.preset === "max";
      host.querySelector(".plabel").textContent = all ? "every year each index has" : period.y0 === period.y1 ? period.y0 : period.y0 + " – " + period.y1;
      host.querySelector(".pyears").textContent = all ? "(S&P 500 from " + SY_ALL + ")" : "(" + n + " year" + (n > 1 ? "s" : "") + ")";
      host.querySelectorAll(".seg").forEach((x) => x.classList.toggle("on", x.dataset.p === period.preset));
    };
    const apply = () => {
      try { localStorage.setItem("mttPeriod", JSON.stringify(period)); } catch (e) {}
      sync();
      SEAS.forEach(([id, key]) => { const ch = Chart.getChart($(id)); if (ch) ch.destroy(); seasonal(id, key); });
    };
    host.querySelectorAll(".seg").forEach((b) => b.addEventListener("click", () => {
      const n = PRESETS[b.dataset.p];
      period.y0 = n ? SY_MAX - n + 1 : SY_ALL; period.y1 = SY_MAX; period.preset = b.dataset.p; apply();
    }));
    // Two overlapping range inputs form one slider; the handles can meet (a single year) but not cross.
    r0.addEventListener("input", () => { period.y0 = Math.min(+r0.value, period.y1); period.preset = null; apply(); });
    r1.addEventListener("input", () => { period.y1 = Math.max(+r1.value, period.y0); period.preset = null; apply(); });
    sync();
  }
  tableControls(); table200(); tableDec();
  theme(); build();
  initTheme(rebuild);
})();
