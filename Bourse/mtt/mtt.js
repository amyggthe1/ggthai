/* MTT metrics: draws the charts and tables from window.MTT (../data/mtt.js, rebuilt on every
   data refresh by scripts/build_mtt.py). Chart.js v4, no other dependency. Colours follow the site's
   light/dark theme; everything is rebuilt when it changes. */
(function () {
  "use strict";
  const { initTheme, cssVar } = window.GARP;
  const D = window.MTT;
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
  const period = { y0: SY_ALL, y1: SY_MAX, preset: "max", m: 0 };
  try {
    const sv = JSON.parse(localStorage.getItem("mttPeriod") || "null");
    if (sv && sv.m >= 0 && sv.m <= 11) period.m = Math.round(sv.m);
    if (sv && sv.preset in PRESETS) { period.preset = sv.preset; if (PRESETS[sv.preset]) period.y0 = SY_MAX - PRESETS[sv.preset] + 1; }
    else if (sv && sv.y0 >= SY_MIN && sv.y1 <= SY_MAX && sv.y0 <= sv.y1) { period.y0 = sv.y0; period.y1 = sv.y1; period.preset = null; }
  } catch (e) {}
  // Years picked on one graph's own slider (key -> {y0, y1}); a graph without one follows the shared control.
  let own = {};
  try {
    const so = JSON.parse(localStorage.getItem("mttSeasOwn") || "null") || {};
    for (const k in so) {
      const s = (D.seasonality || {})[k], last = s && s.first_year + s.paths.length - 1;
      if (!s) continue;
      const o = {};
      if (so[k].y0 >= s.first_year && so[k].y1 <= last && so[k].y0 <= so[k].y1) { o.y0 = so[k].y0; o.y1 = so[k].y1; }
      if (so[k].m >= 0 && so[k].m <= 11) o.m = Math.round(so[k].m);
      if (Object.keys(o).length) own[k] = o;
    }
  } catch (e) {}
  const saveOwn = () => { try { localStorage.setItem("mttSeasOwn", JSON.stringify(own)); } catch (e) {} };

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
      c.data.datasets.forEach((d, k) => c.getDatasetMeta(k).data.forEach((b, i) => {
        const v = d.data[i];
        if (v != null) ctx.fillText(fmt(v), b.x, v >= 0 ? b.y - 5 : b.y + 13);
      }));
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
  const SEAS = [["cNas", "IXIC"], ["cDax", "GDAXI"], ["cCac", "FCHI"], ["cSpx", "GSPC"], ["cDow", "DJI"], ["cNdx", "NDX"], ["cNik", "N225"], ["cHsi", "HSI"], ["cWld", "WORLD"], ["cSpw", "SPXEW"]];
  // Value of a stored year path (points at the day indexes s.x) on any day, by linear interpolation.
  function pathAt(s, p, d) {
    const x = s.x;
    let lo = 0, hi = x.length - 1;
    if (d <= x[0]) return p[0];
    if (d >= x[hi]) return p[hi];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (x[mid] <= d) lo = mid; else hi = mid; }
    return p[lo] + ((p[hi] - p[lo]) * (d - x[lo])) / (x[hi] - x[lo]);
  }
  const WIN_X = []; for (let k = 0; k < 365; k += 5) WIN_X.push(k); WIN_X.push(364);
  // The 12 months that start in month m of `year`, at 100 on the last close before that month:
  // the rest of that year, then the next year up to the same month. null when a year is missing.
  function windowPath(s, year, m) {
    const d0 = MSTART[m], P = s.paths[year - s.first_year], Q = d0 ? s.paths[year + 1 - s.first_year] : P;
    if (!P || !Q) return null;
    const base = d0 ? pathAt(s, P, d0 - 1) : 100, end = P[P.length - 1];
    return WIN_X.map((k) => { const d = d0 + k; return d <= 364 ? (pathAt(s, P, d) / base) * 100 : (end / base) * pathAt(s, Q, d - 365); });
  }
  function seasonal(id, key) {
    const s = (D.seasonality || {})[key];
    if (!s) return;
    const o = own[key] || {};
    const m = o.m != null ? o.m : period.m || 0, d0 = MSTART[m];
    const pr = o.y0 != null ? { y0: o.y0, y1: o.y1, preset: null } : period;
    // The years of the selected period this index has (it may start later than the slider does).
    const a = Math.max(pr.y0, s.first_year), b = Math.min(pr.y1, s.first_year + s.paths.length - 1);
    const used = [], yrs = [];
    for (let y = a; y <= b; y++) { const w = windowPath(s, y, m); if (w) { used.push(w); yrs.push(y); } }
    const avg = used.length ? WIN_X.map((x, i) => ({ x, y: used.reduce((t, w) => t + w[i], 0) / used.length })) : [];
    const dayLabel = (k) => { const d = (Math.round(k) + d0) % 365; let mm = 11; while (MSTART[mm] > d) mm--; return p2(d - MSTART[mm] + 1) + "-" + p2(mm + 1); };
    // The window in progress: from the last close before the start month to the latest close.
    const cur = s.current, last = cur.path.length - 1;
    const now = [];
    let since = cur.year;
    if (last >= d0) {
      const base = d0 ? cur.path[d0 - 1] : 100;
      for (let d = d0; d <= last; d++) now.push({ x: d - d0, y: (cur.path[d] / base) * 100 });
    } else {
      const P = s.paths[cur.year - 1 - s.first_year];
      since = cur.year - 1;
      if (P) {
        const base = pathAt(s, P, d0 - 1), end = P[P.length - 1];
        for (let d = d0; d <= 364; d++) now.push({ x: d - d0, y: (pathAt(s, P, d) / base) * 100 });
        for (let d = 0; d <= last; d++) now.push({ x: 365 - d0 + d, y: (end / base) * cur.path[d] });
      }
    }
    const nowLast = now[now.length - 1];
    const span = yrs.length ? (yrs[0] === yrs[yrs.length - 1] ? yrs[0] : yrs[0] + "&ndash;" + yrs[yrs.length - 1]) : "";
    const endName = MON[(m + 11) % 12];
    let cap;
    if (!used.length) cap = `No complete 12-month window for ${pr.y0}&ndash;${pr.y1}: history starts in ${s.first_year}`;
    else if (!m) cap = `Average of ${span} (${used.length} year${used.length > 1 ? "s" : ""}): <b>${sign(avg[avg.length - 1].y - 100)}</b> over the year`;
    else cap = `Average of the ${used.length} window${used.length > 1 ? "s" : ""} starting in ${MON[m]} ${span}: <b>${sign(avg[avg.length - 1].y - 100)}</b> over the 12 months`;
    if (nowLast) {
      cap += !m ? ` &middot; ${cur.year} so far: ${sign(nowLast.y - 100)}` : ` &middot; since the end of ${MON[(m + 11) % 12]} ${m ? since : since - 1}: ${sign(nowLast.y - 100)}`;
      if (used.length && nowLast.x < 364) {
        const i = WIN_X.findIndex((x) => x >= nowLast.x), x1 = WIN_X[i], x0 = WIN_X[Math.max(0, i - 1)];
        const here = i <= 0 || x1 === x0 ? avg[Math.max(0, i)].y : avg[i - 1].y + ((avg[i].y - avg[i - 1].y) * (nowLast.x - x0)) / (x1 - x0);
        const rest = (avg[avg.length - 1].y / here - 1) * 100;
        cap += ` &middot; from here to the end of ${endName}, the average ${rest < 0 ? "loses" : "adds"} <b>${sign(rest)}</b>`;
      }
    }
    const clipped = used.length && pr.preset !== "max" && (a > pr.y0 || b < pr.y1) ? ` &middot; <span class="muted">history starts in ${s.first_year}</span>` : "";
    set(id + "S", cap + clipped);
    ownSync(id, key);
    NOTES[id] = nowLast ? [{ type: "vline", x: nowLast.x, color: T.faint }] : [];
    const tk = MSTART.map((_, k) => (MSTART[(m + k) % 12] - d0 + 365) % 365);
    new Chart($(id), {
      type: "line",
      data: { datasets: [
        line(avg, T.teal, { label: "Average", fill: "start", backgroundColor: T.tealFill }),
        line(now, T.now, { label: m ? `From ${MON[m]} ${since}` : String(cur.year), borderWidth: 1.8 }),
      ] },
      options: opts({
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: { legend: legend(), tooltip: tip(dayLabel, (v) => v.toFixed(1)) },
        scales: {
          x: { type: "linear", min: 0, max: 364, afterBuildTicks: fixed(tk), ticks: { callback: (v) => MON[(m + tk.indexOf(v)) % 12], autoSkip: false, maxRotation: 0, font: { size: 10 } } },
          y: { ticks: { maxTicksLimit: 8 } },
        },
      }),
    });
  }

  // Each graph's own two-handle year slider, under the chart, over that index's own history:
  // handy on a phone, where the shared control is far above. It changes that graph only.
  function ownSlider(id, key) {
    const s = (D.seasonality || {})[key], cv = $(id);
    if (!s || !cv || cv.parentNode.querySelector(".mtt-own")) return;
    const lo = s.first_year, hi = s.first_year + s.paths.length - 1;
    const box = document.createElement("div");
    box.className = "mtt-own";
    box.innerHTML = `<div class="small mtt-ownrow"><label>Start at 100 in <select class="mtt-mon" aria-label="Start month for this graph">${MON.map((n, i) => `<option value="${i}">${n}</option>`).join("")}</select></label>
        <span>Years: <b class="plabel"></b> <span class="muted pyears"></span></span></div>
      <div class="range"><div class="rtrack"><div class="rfill"></div></div>
        <input type="range" class="r0" min="${lo}" max="${hi}" step="1" aria-label="First year for this graph">
        <input type="range" class="r1" min="${lo}" max="${hi}" step="1" aria-label="Last year for this graph"></div>
      <div class="rends small muted"><span>${lo}</span><span>${hi}</span></div>`;
    cv.parentNode.appendChild(box);
    const r0 = box.querySelector(".r0"), r1 = box.querySelector(".r1");
    const redraw = () => { saveOwn(); const ch = Chart.getChart(cv); if (ch) ch.destroy(); seasonal(id, key); };
    const cur = () => (own[key] && own[key].y0 != null ? own[key] : { y0: Math.min(hi, Math.max(lo, period.y0)), y1: Math.max(lo, Math.min(hi, period.y1)) });
    r0.addEventListener("input", () => { const c = cur(); own[key] = Object.assign({}, own[key], { y0: Math.min(+r0.value, c.y1), y1: c.y1 }); redraw(); });
    r1.addEventListener("input", () => { const c = cur(); own[key] = Object.assign({}, own[key], { y0: c.y0, y1: Math.max(+r1.value, c.y0) }); redraw(); });
    box.querySelector(".mtt-mon").addEventListener("change", (e) => { own[key] = Object.assign({}, own[key], { m: +e.target.value }); redraw(); });
  }
  function ownSync(id, key) {
    const s = (D.seasonality || {})[key], cv = $(id), box = cv && cv.parentNode.querySelector(".mtt-own");
    if (!s || !box) return;
    const lo = s.first_year, hi = s.first_year + s.paths.length - 1;
    const o = own[key] || {}, mine = o.y0 != null;
    const y0 = mine ? o.y0 : Math.min(hi, Math.max(lo, period.y0)), y1 = mine ? o.y1 : Math.max(lo, Math.min(hi, period.y1));
    const sel = box.querySelector(".mtt-mon");
    sel.value = o.m != null ? o.m : period.m || 0;
    sel.classList.toggle("mine", o.m != null);
    const r0 = box.querySelector(".r0"), r1 = box.querySelector(".r1"), fill = box.querySelector(".rfill");
    const pc = (y) => ((y - lo) / Math.max(1, hi - lo)) * 100;
    r0.value = y0; r1.value = y1;
    r0.style.zIndex = y0 > (lo + hi) / 2 ? 2 : 1; r1.style.zIndex = 3 - r0.style.zIndex;
    fill.style.left = pc(y0) + "%"; fill.style.width = (pc(y1) - pc(y0)) + "%";
    box.querySelector(".plabel").textContent = y0 === y1 ? y0 : y0 + " – " + y1;
    box.querySelector(".pyears").textContent = "(" + (y1 - y0 + 1) + " year" + (y1 > y0 ? "s" : "") + (mine ? ", this graph only)" : ")");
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

  // ---------- S&P 500 around a selected date ----------
  // The reader picks a date; the chart shows the index before and after it, against the same date in
  // other years (median, average, 10th-90th percentile). When the date is the US Election Day of its
  // year, the other years are anchored on their own Election Day: with the default date this is the
  // Goldman Sachs midterm chart of the video. Computed here from D.spx; D.midterm is the fallback.
  const electionDay = (y) => { const wd = new Date(Date.UTC(y, 10, 1)).getUTCDay(); return 1 + ((8 - wd) % 7) + 1; };   // day of November
  const isoOf = (e) => new Date(e * 864e5).toISOString().slice(0, 10);
  const EV_DEF = { date: null, years: "cycle", since: 1974, before: 88, after: 80 };
  const ev = Object.assign({}, EV_DEF);
  try { Object.assign(ev, JSON.parse(localStorage.getItem("mttEvent") || "{}")); } catch (e) {}
  // Election kinds: midterm years are 1974, 1978, ...; presidential years are 1976, 1980, ...
  const EV_KIND = { midterm: { base: 1974, since: 1974, name: "midterm" }, presidential: { base: 1976, since: 1952, name: "presidential" } };
  function evDefaultDate(kind) {        // Election Day of the latest midterm (or presidential) year that has started its window
    const base = EV_KIND[kind || "midterm"].base;
    const lastY = new Date(SPX.day[SPX.n - 1] * 864e5).getUTCFullYear();
    let y = lastY; while ((y - base) % 4) y--;
    if (Date.UTC(y, 10, electionDay(y)) / 864e5 > SPX.day[SPX.n - 1]) y -= 4;
    return y + "-11-" + p2(electionDay(y));
  }
  function evKind(date) {               // "midterm", "presidential" or "custom", read from the date
    const [y, m, d] = (date || "").split("-").map(Number);
    if (m !== 11 || d !== electionDay(y)) return "custom";
    return y % 4 === 0 ? "presidential" : y % 2 === 0 ? "midterm" : "custom";
  }
  function calcEvent() {
    const { c, day, n } = SPX, B = ev.before, A = ev.after;
    if (!/^\d{4}-\d\d-\d\d$/.test(ev.date || "")) ev.date = evDefaultDate();
    const [y0, m0, d0] = ev.date.split("-").map(Number);
    const election = m0 === 11 && d0 === electionDay(y0);
    const at = (e) => { let lo = 0, hi = n - 1, k = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (day[mid] <= e) { k = mid; lo = mid + 1; } else hi = mid - 1; } return k; };   // last session on or before
    const anchorDay = (y) => Date.UTC(y, m0 - 1, election ? electionDay(y) : d0) / 864e5;
    const path = (i) => { const p = []; for (let j = i - B; j <= Math.min(n - 1, i + A); j++) p.push(j < 0 ? null : (c[j] / c[i] - 1) * 100); return p; };
    const lastY = new Date(day[n - 1] * 864e5).getUTCFullYear();
    const years = [], paths = [];
    let ref = -1;
    for (let y = Math.max(ev.since, 1950); y <= lastY; y++) {
      if (y === y0 || (ev.years === "cycle" && (((y - y0) % 4) + 4) % 4)) continue;
      const e = anchorDay(y), i = at(e);
      if (e > day[n - 1] || i - B < 0 || i + A >= n) continue;        // needs the whole window
      years.push(y); paths.push(path(i)); ref = i;
    }
    const col = (k) => paths.map((p) => p[k]).sort((a, b) => a - b);
    const q = (s, f) => { const pos = (s.length - 1) * f, lo = Math.floor(pos); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (pos - lo); };
    const kind = evKind(ev.date);
    const m = { before: B, after: A, years, election, kind, median: [], average: [], upper: [], lower: [],
      label: election ? "Election Day" : p2(d0) + "-" + p2(m0), full: longDate(ev.date) };
    if (paths.length) for (let k = 0; k <= B + A; k++) {
      const s = col(k);
      m.median.push(q(s, 0.5)); m.average.push(s.reduce((t, v) => t + v, 0) / s.length); m.upper.push(q(s, 0.9)); m.lower.push(q(s, 0.1));
    }
    const e0 = anchorDay(y0);
    if (e0 <= day[n - 1]) { const i = at(e0); if (i >= 0) { m.current = { year: y0, path: path(i).filter((v) => v != null) }; m.shift = Math.max(0, B - i); if (i + A < n || ref < 0) ref = i; } }
    else m.ahead = true;
    // month starts as session offsets, read from the selected year (or the latest year compared)
    m.ticks = [];
    if (ref >= 0) for (let k = -B + 1; k <= A; k++) {
      const j = ref + k; if (j < 1 || j >= n) continue;
      const a = new Date(day[j] * 864e5), b = new Date(day[j - 1] * 864e5);
      if (a.getUTCMonth() !== b.getUTCMonth()) m.ticks.push([k, MON[a.getUTCMonth()]]);
    }
    return m;
  }
  function midterm() {
    let m = D.midterm;
    if (SPX) m = calcEvent();
    else if (m) m = Object.assign({ election: true, label: "Election Day", full: "Election Day",
      ticks: [[-87, "Jul"], [-65, "Aug"], [-44, "Sep"], [-23, "Oct"], [-2, "Nov"], [19, "Dec"], [40, "Jan"], [61, "Feb"]] }, m);
    if (!m) return;
    const x0 = -m.before, pc = (v) => (v < 0 ? "(" + Math.abs(v) + ")%" : v + "%");
    const has = m.median.length > 0;
    const ds = has ? [
      line(seq(m.upper, x0), "transparent", { label: "90th %ile", borderWidth: 0 }),
      line(seq(m.lower, x0), "transparent", { label: "10th %ile", borderWidth: 0, fill: "-1", backgroundColor: T.band }),
      line(seq(m.median, x0), T.navy, { label: "Median", borderWidth: 2 }),
      line(seq(m.average, x0), T.green, { label: "Average", borderWidth: 2 }),
    ] : [];
    let note = "";
    if (m.current) {
      const p = m.current.path, k = p.length - 1 - m.before;
      ds.push(line(seq(p, x0), T.now, { label: String(m.current.year), borderWidth: 2.2 }));
      note = ` &middot; <b>${m.current.year}: ${sign(p[p.length - 1])}</b> ${k >= 0 ? k + " sessions after" : -k + " sessions before"} ${m.election ? "Election Day" : m.full}` +
        (has && m.median[p.length - 1] != null ? `, against a median of ${sign(m.median[p.length - 1])}` : "");
    } else if (m.ahead) note = ` &middot; ${m.full} is still ahead: only the other years are shown`;
    const which = !SPX ? "midterm years" : ev.years !== "cycle" ? "every other year"
      : m.kind === "custom" ? "same year of the 4-year election cycle" : EV_KIND[m.kind].name + " election years";
    set("csMid", (has
      ? `S&amp;P 500, % change against the close of ${m.election ? "Election Day" : m.label + " (or the last session before it)"}, ${which} ${m.years[0]}&ndash;${m.years[m.years.length - 1]} (${m.years.length}) &middot; band = 10th to 90th percentile`
      : `No other year has a complete window with these settings`) + note);
    NOTES.cMid = [{ type: "vline", x: 0, label: m.label, top: 40 }, { type: "hline", y: 0, color: T.axis }];
    const all = [].concat(m.upper, m.lower, m.current ? m.current.path : []);
    const tv = m.ticks.map((t) => t[0]);
    new Chart($("cMid"), {
      type: "line",
      data: { datasets: ds },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: legend({ filter: (l) => !/%ile/.test(l.text) }),
          tooltip: tip((x) => (x === 0 ? m.label : Math.abs(x) + " sessions " + (x < 0 ? "before" : "after")), (v) => sign(v)) },
        scales: {
          x: { type: "linear", min: x0, max: m.after, afterBuildTicks: fixed(tv), ticks: { callback: (v) => (m.ticks[tv.indexOf(v)] || [0, ""])[1], autoSkip: false, maxRotation: 0 } },
          y: { min: Math.min(-20, 5 * Math.floor(Math.min(...all) / 5)), max: Math.max(20, 5 * Math.ceil(Math.max(...all) / 5)), ticks: { stepSize: 5, callback: pc } },
        },
      }),
    });
  }
  function eventControls() {
    const h = $("ctlMid");
    if (!SPX || !h) return;
    if (!/^\d{4}-\d\d-\d\d$/.test(ev.date || "")) ev.date = evDefaultDate();
    const last = SPX.day[SPX.n - 1];
    const kind = evKind(ev.date);
    h.innerHTML = `<label>Event <select data-k="kind"><option value="midterm"${kind === "midterm" ? " selected" : ""}>US midterm elections</option><option value="presidential"${kind === "presidential" ? " selected" : ""}>US presidential elections</option><option value="custom"${kind === "custom" ? " selected" : ""}>Other date</option></select></label>
      <label>Date <input type="date" data-k="date" min="1950-01-01" max="${isoOf(last + 366)}" value="${ev.date}"></label>
      <label>compared with <select data-k="years"><option value="cycle"${ev.years === "cycle" ? " selected" : ""}>the same year of the 4-year election cycle</option><option value="all"${ev.years === "all" ? " selected" : ""}>every other year</option></select></label>
      <label>since <input type="number" data-k="since" min="1950" max="2100" step="1" value="${ev.since}"></label>
      <label>sessions before <input type="number" data-k="before" min="5" max="250" step="1" value="${ev.before}"></label>
      <label>after <input type="number" data-k="after" min="5" max="250" step="1" value="${ev.after}"></label>
      <button type="button" class="seg mtt-reset" data-reset="1" title="Back to the midterm Election Day chart">Reset</button>`;
    const lim = { since: [1950, 2100], before: [5, 250], after: [5, 250] };
    const redraw = () => { try { localStorage.setItem("mttEvent", JSON.stringify(ev)); } catch (e) {} const ch = Chart.getChart($("cMid")); if (ch) ch.destroy(); midterm(); };
    h.querySelectorAll("[data-k]").forEach((e) => e.addEventListener("change", () => {
      const k = e.dataset.k;
      if (k === "kind") {
        if (e.value === "custom") { h.querySelector('[data-k="date"]').focus(); return; }   // pick a date to leave the elections
        Object.assign(ev, { date: evDefaultDate(e.value), years: "cycle", since: EV_KIND[e.value].since });
        eventControls(); redraw(); return;
      }
      if (k === "date") { if (!/^\d{4}-\d\d-\d\d$/.test(e.value) || e.value < "1950-01-01") { e.value = ev.date; return; } ev.date = e.value; h.querySelector('[data-k="kind"]').value = evKind(ev.date); }
      else if (k === "years") ev.years = e.value;
      else { ev[k] = Math.min(lim[k][1], Math.max(lim[k][0], Math.round(Number(e.value)) || lim[k][0])); e.value = ev[k]; }
      redraw();
    }));
    h.querySelector("[data-reset]").addEventListener("click", () => { Object.assign(ev, EV_DEF, { date: evDefaultDate() }); eventControls(); redraw(); });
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
      <button type="button" class="seg mtt-reset" data-reset="1" title="Back to 200 days, 150 sessions, close below, since 1950, and December after a down autumn">Reset</button>`;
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

  // ---------- share of up months, two periods ----------
  // For each calendar month, the share of years in which the S&P 500 rose, over two periods chosen
  // with two two-handle sliders. Defaults: before 1950 and from 1950, as in the book figure.
  const MO = D.monthly && D.monthly.ret && D.monthly.ret.length ? D.monthly : null;
  const UP_MIN = MO ? MO.y0 : 0, UP_MAX = MO ? MO.y0 + Math.floor((MO.m0 - 1 + MO.ret.length - 1) / 12) : 0;
  const up = { a0: UP_MIN, a1: 1949, b0: 1950, b1: UP_MAX };
  try {
    const sv = JSON.parse(localStorage.getItem("mttUpMonths") || "null");
    if (sv) ["a0", "a1", "b0", "b1"].forEach((k) => { if (sv[k] >= UP_MIN && sv[k] <= UP_MAX) up[k] = sv[k]; });
    if (up.a0 > up.a1) up.a0 = up.a1;
    if (up.b0 > up.b1) up.b0 = up.b1;
  } catch (e) {}
  function upShare(y0, y1) {          // [{pct, up, n}] for the 12 months
    const out = MONTHS.map(() => ({ up: 0, n: 0 }));
    MO.ret.forEach((v, i) => {
      const k = MO.m0 - 1 + i, y = MO.y0 + Math.floor(k / 12);
      if (y < y0 || y > y1 || v == null) return;
      const o = out[k % 12]; o.n++; if (v > 0) o.up++;
    });
    out.forEach((o) => { o.pct = o.n ? (100 * o.up) / o.n : null; });
    return out;
  }
  function hatch(color) {
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const x = c.getContext("2d");
    x.strokeStyle = color; x.lineWidth = 1.6;
    [[-2, 2, 2, -2], [0, 8, 8, 0], [6, 10, 10, 6]].forEach((l) => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); });
    return x.createPattern(c, "repeat");
  }
  function upMonths() {
    if (!MO || !$("cUp")) return;
    const A = upShare(up.a0, up.a1), Bp = upShare(up.b0, up.b1);
    const nm = (a, b) => (a === b ? String(a) : a + "–" + b);
    const la = nm(up.a0, up.a1), lb = nm(up.b0, up.b1);
    const best = (s) => s.reduce((m, o, i) => (o.pct != null && (m < 0 || o.pct > s[m].pct) ? i : m), -1), worst = (s) => s.reduce((m, o, i) => (o.pct != null && (m < 0 || o.pct < s[m].pct) ? i : m), -1);
    const say = (s, l) => (best(s) < 0 ? `${l}: no complete month` : `${l}: best ${MONTHS[best(s)]} (${s[best(s)].pct.toFixed(0)}%), worst ${MONTHS[worst(s)]} (${s[worst(s)].pct.toFixed(0)}%)`);
    set("csUp", `Share of years in which the S&amp;P 500 ended the month higher than it started (price return, complete months only) &middot; ${say(A, la)} &middot; ${say(Bp, lb)}`);
    NOTES.cUp = [{ type: "hline", y: 50, color: T.ink2 }];   // 50% reference
    LABELS.cUp = (v) => v.toFixed(0) + "%";
    const prev = Chart.getChart($("cUp")); if (prev) prev.destroy();
    new Chart($("cUp"), {
      type: "bar",
      data: { labels: MONTHS, datasets: [
        { label: la, data: A.map((o) => o.pct), backgroundColor: T.ink, borderColor: T.ink, borderWidth: 1, categoryPercentage: 0.62, barPercentage: 0.92 },
        { label: lb, data: Bp.map((o) => o.pct), backgroundColor: hatch(T.ink2), borderColor: T.ink2, borderWidth: 1, categoryPercentage: 0.62, barPercentage: 0.92 },
      ] },
      options: opts({
        interaction: { mode: "index", intersect: false },
        plugins: { legend: legend({ boxHeight: 10 }), tooltip: { callbacks: { label: (i) => { const o = (i.datasetIndex ? Bp : A)[i.dataIndex]; return `${i.dataset.label}: ${o.pct == null ? "no data" : o.pct.toFixed(0) + "% (" + o.up + " of " + o.n + " years)"}`; } } } },
        scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, font: { size: 10 } } },
          y: { min: 0, max: 100, ticks: { stepSize: 10, callback: (v) => v + "%" }, title: { display: true, text: "Share of up months" } } },
      }),
    });
    const cell = (o) => `<td class="${o.pct == null ? "" : o.pct > 50 ? "pos" : o.pct < 50 ? "neg" : ""}" title="${o.up} of ${o.n} years">${o.pct == null ? "–" : o.pct.toFixed(0) + "%"}</td>`;
    const yrs = (s) => Math.max(...s.map((o) => o.n));
    $("tUp").innerHTML = `<thead><tr><th class="l">Period</th>${MONTHS.map((m) => `<th>${m.slice(0, 3)}</th>`).join("")}</tr></thead><tbody>` +
      `<tr><td class="l">${la} (${yrs(A)} years)</td>${A.map(cell).join("")}</tr><tr><td class="l">${lb} (${yrs(Bp)} years)</td>${Bp.map(cell).join("")}</tr></tbody>`;
  }
  function upControls() {
    const host = $("upPeriods");
    if (!MO || !host) return;
    const one = (id, title) => `<div class="mtt-rng" data-id="${id}"><div class="small">${title}: <b class="plabel"></b> <span class="muted pyears"></span></div>
      <div class="range"><div class="rtrack"><div class="rfill"></div></div>
        <input type="range" class="r0" min="${UP_MIN}" max="${UP_MAX}" step="1" aria-label="${title}, first year">
        <input type="range" class="r1" min="${UP_MIN}" max="${UP_MAX}" step="1" aria-label="${title}, last year"></div>
      <div class="rends small muted"><span>${UP_MIN}</span><span>${UP_MAX}</span></div></div>`;
    host.innerHTML = one("a", "Period 1 (solid bars)") + one("b", "Period 2 (hatched bars)") +
      `<div><button type="button" class="seg mtt-reset" data-reset="1">Before and after 1950</button></div>`;
    const syncs = [];
    host.querySelectorAll(".mtt-rng").forEach((box) => {
      const k = box.dataset.id, r0 = box.querySelector(".r0"), r1 = box.querySelector(".r1"), fill = box.querySelector(".rfill");
      const sync = () => {
        const y0 = up[k + "0"], y1 = up[k + "1"], pc = (y) => ((y - UP_MIN) / Math.max(1, UP_MAX - UP_MIN)) * 100;
        r0.value = y0; r1.value = y1;
        r0.style.zIndex = y0 > (UP_MIN + UP_MAX) / 2 ? 2 : 1; r1.style.zIndex = 3 - r0.style.zIndex;
        fill.style.left = pc(y0) + "%"; fill.style.width = (pc(y1) - pc(y0)) + "%";
        box.querySelector(".plabel").textContent = y0 === y1 ? y0 : y0 + " – " + y1;
        box.querySelector(".pyears").textContent = "(" + (y1 - y0 + 1) + " year" + (y1 > y0 ? "s" : "") + ")";
      };
      const apply = () => { try { localStorage.setItem("mttUpMonths", JSON.stringify(up)); } catch (e) {} sync(); upMonths(); };
      r0.addEventListener("input", () => { up[k + "0"] = Math.min(+r0.value, up[k + "1"]); apply(); });
      r1.addEventListener("input", () => { up[k + "1"] = Math.max(+r1.value, up[k + "0"]); apply(); });
      syncs.push(sync); sync();
    });
    host.querySelector("[data-reset]").addEventListener("click", () => {
      Object.assign(up, { a0: UP_MIN, a1: 1949, b0: 1950, b1: UP_MAX });
      try { localStorage.setItem("mttUpMonths", JSON.stringify(up)); } catch (e) {}
      syncs.forEach((f) => f()); upMonths();
    });
  }

  function build() {
    SEAS.forEach(([id, key]) => { ownSlider(id, key); seasonal(id, key); });
    upMonths(); breadth(); fms(); midterm();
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
      <div class="controls"><span class="small">Start at 100 in</span><span class="segs mtt-months">${MON.map((n, i) => `<button type="button" class="seg" data-m="${i}">${n}</button>`).join("")}</span>
        <button type="button" class="seg mtt-reset" data-reset="1" title="Back to January and all years, on every graph">Reset</button></div>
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
      host.querySelectorAll(".seg[data-p]").forEach((x) => x.classList.toggle("on", x.dataset.p === period.preset));
      host.querySelectorAll(".seg[data-m]").forEach((x) => x.classList.toggle("on", +x.dataset.m === period.m));
    };
    // The shared control sets every graph: it clears the years picked on a graph's own slider.
    // what: "years" (year buttons, slider), "month" (month buttons) or "all" (Reset): the per-graph choices of that kind are cleared.
    const apply = (what) => {
      try { localStorage.setItem("mttPeriod", JSON.stringify(period)); } catch (e) {}
      for (const k in own) {
        if (what === "all" || what === "years") { delete own[k].y0; delete own[k].y1; }
        if (what === "all" || what === "month") delete own[k].m;
        if (!Object.keys(own[k]).length) delete own[k];
      }
      saveOwn();
      sync();
      SEAS.forEach(([id, key]) => { const ch = Chart.getChart($(id)); if (ch) ch.destroy(); seasonal(id, key); });
    };
    host.querySelectorAll(".seg[data-m]").forEach((b) => b.addEventListener("click", () => { period.m = +b.dataset.m; apply("month"); }));
    host.querySelector("[data-reset]").addEventListener("click", () => { Object.assign(period, { y0: SY_ALL, y1: SY_MAX, preset: "max", m: 0 }); apply("all"); });
    host.querySelectorAll(".seg[data-p]").forEach((b) => b.addEventListener("click", () => {
      const n = PRESETS[b.dataset.p];
      period.y0 = n ? SY_MAX - n + 1 : SY_ALL; period.y1 = SY_MAX; period.preset = b.dataset.p; apply("years");
    }));
    // Two overlapping range inputs form one slider; the handles can meet (a single year) but not cross.
    r0.addEventListener("input", () => { period.y0 = Math.min(+r0.value, period.y1); period.preset = null; apply("years"); });
    r1.addEventListener("input", () => { period.y1 = Math.max(+r1.value, period.y0); period.preset = null; apply("years"); });
    sync();
  }
  tableControls(); table200(); tableDec(); eventControls(); upControls();
  initTheme(rebuild);   // first: it applies the saved light/dark choice, which the chart colours are read from
  theme(); build();
})();
