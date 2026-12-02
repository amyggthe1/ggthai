/* Portfolio page (dx.html, di.html…): table and charts. Each stock opens on stock.html. */
(function () {
  "use strict";
  const { DATA, PID, INDEX, portfolioName, portfolioUrl, $, isNum, fx, pct, esc, tierName, badge, cssVar, stockUrl, yoyChips,
          initTheme, showTip, hideTip, el, text, niceMax, ticks, hbarPath } = window.GARP;
  // Each stock opens in a new tab, so the watchlist stays where it was.
  const go = (tk) => { window.open(stockUrl(tk), "_blank"); };

  // ---------- portfolio name and tabs ----------
  const name = DATA.name || portfolioName(PID);
  $("#pf-name").textContent = name;
  document.title = name;
  $("#pf-tabs").innerHTML = INDEX.portfolios.length > 1 ? INDEX.portfolios.map((p) =>
    `<a href="${portfolioUrl(p.id)}" class="${p.id === PID ? "on" : ""}"${p.id === PID ? ' aria-current="page"' : ""}>${esc(p.name)}</a>`).join("") : "";

  // ---------- data split ----------
  const all = DATA.tickers || [];
  const active = all.filter((r) => r.status !== "removed" && r.scorable && isNum(r.garp_q));
  const unscorable = all.filter((r) => r.status !== "removed" && !(r.scorable && isNum(r.garp_q)));
  // Removed names stay in the data and in watchlist.md, but are not shown on the page.

  // ---------- header ----------
  const stale = all.filter((r) => r.stale).map((r) => r.ticker);
  const notes = [];
  if (stale.length) notes.push(`Stale data (last fetch failed): ${stale.join(", ")}.`);
  if (DATA.sec_used === false) notes.push("SEC EDGAR not used in the last run: TTM growth may be the last fiscal year instead of a true trailing figure.");
  if (!all.length) notes.push("No data yet. Run scripts/update_data.py or the GitHub Action.");
  if (notes.length) { $("#banner").hidden = false; $("#banner").textContent = notes.join(" "); }

  const tipFor = (r) =>
    `<b>${esc(r.ticker)} · ${esc(r.company)}</b>GARP Q ${fx(r.garp_q, 3)} · T${r.tier} ${tierName[r.tier]}<br>P/S ${fx(r.ps)} · TTM growth ${pct(r.ttm_growth)}<br><span class="muted">Click to open</span>`;

  // ---------- main table ----------
  const link = (r) => `<a class="tk" href="${stockUrl(r.ticker)}" target="_blank">${esc(r.ticker)}</a>`;
  const cols = [
    { k: "ticker", h: "Ticker", f: (r) => `${link(r)}${r.stale ? ' <span class="stale">stale</span>' : ""}<div class="co">${esc(r.company)}</div>` },
    { k: "price", h: "Price", num: true, f: (r) => fx(r.price) + `<div class="co">${esc(r.price_date || "")}</div>` },
    { k: "ps", h: "P/S", num: true, f: (r) => fx(r.ps) },
    { k: "ttm_growth", h: "TTM growth", num: true, f: (r) => pct(r.ttm_growth) },
    { k: "yoy_5y", h: "YoY growth, last 5 FY", nosort: true, f: yoyChips },
    { k: "garp_q", h: "GARP Q", num: true, f: (r) => `<b>${fx(r.garp_q, 3)}</b>` },
    { k: "tier", h: "Tier", f: (r) => badge(r.tier) },
    { k: "notes", h: "Sustainability notes", nosort: true, f: (r) => {
        const w = (r.flags || []).filter((x) => x.level === "warn").length;
        return `<div class="notes">${esc(r.notes)}${w ? `<span class="flagcount">⚠ ${w} flag${w > 1 ? "s" : ""}</span>` : ""}</div>`;
      } },
    { k: "rm", h: "", nosort: true, f: (r) => window.GARP.Manage.removeButton(r.ticker) },
  ];
  let sortKey = "garp_q", sortDir = 1;

  function renderTable() {
    const rows = active.slice().sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      if (typeof x === "string" || typeof y === "string") return sortDir * String(x || "").localeCompare(String(y || ""));
      return sortDir * ((isNum(x) ? x : Infinity) - (isNum(y) ? y : Infinity));
    });
    const head = "<thead><tr>" + cols.map((c) =>
      `<th class="${c.num ? "num " : ""}${c.nosort ? "" : "sortable"}" data-k="${c.k}">${c.h}${sortKey === c.k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</th>`).join("") + "</tr></thead>";
    const body = "<tbody>" + (rows.length ? rows.map((r) =>
      `<tr class="clickable" data-t="${esc(r.ticker)}">` +
      cols.map((c) => `<td class="${c.num ? "num" : ""}">${c.f(r)}</td>`).join("") + "</tr>").join("")
      : `<tr><td colspan="${cols.length}" class="muted">No scorable tickers yet.</td></tr>`) + "</tbody>";
    const t = $("#watch");
    t.innerHTML = head + body;
    t.querySelectorAll("th.sortable").forEach((th) => th.addEventListener("click", () => {
      const k = th.dataset.k;
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      renderTable();
    }));
    bindRows(t);
    window.GARP.Manage.bindRemove(t);
  }

  // Whole row opens the stock page in a new tab; the ticker is a real link too.
  function bindRows(table) {
    table.querySelectorAll("tbody tr.clickable").forEach((tr) => tr.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      go(tr.dataset.t);
    }));
  }

  function renderSide() {
    const u = $("#unscorable");
    if (!unscorable.length) { $("#unscorable-card").hidden = true; return; }
    u.innerHTML = "<thead><tr><th>Ticker</th><th>Company</th><th>Reason</th><th>As of</th><th></th></tr></thead><tbody>" +
      unscorable.map((r) => `<tr class="clickable" data-t="${esc(r.ticker)}"><td>${link(r)}</td><td>${esc(r.company)}</td><td>${esc(r.unscorable_reason)}</td><td>${esc(r.as_of)}</td><td>${window.GARP.Manage.removeButton(r.ticker)}</td></tr>`).join("") + "</tbody>";
    bindRows(u);
    window.GARP.Manage.bindRemove(u);
  }

  // ---------- scatter: P/S vs growth with tier bands ----------
  function renderScatter() {
    const host = $("#scatter"); host.innerHTML = "";
    if (!active.length) { host.innerHTML = '<p class="muted">No data.</p>'; return; }
    const W = 560, H = 340, m = { l: 44, r: 16, t: 12, b: 38 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    // Cap the x-axis so one base-effect outlier (e.g. 1,200% growth) doesn't squash the rest.
    const gs = active.map((r) => r.ttm_growth * 100).sort((a, b) => a - b);
    const med = gs[Math.floor(gs.length / 2)];
    const inRange = gs.filter((g) => g <= Math.max(100, 6 * med));
    const gMax = niceMax(Math.max(...(inRange.length ? inRange : gs)) * 1.1);
    const pMax = niceMax(Math.max(...active.map((r) => r.ps)) * 1.15);
    const X = (g) => m.l + (g / gMax) * iw, Y = (p) => m.t + ih - (p / pMax) * ih;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Scatter of P/S against TTM revenue growth with tier bands" }, host);
    const clip = el("clipPath", { id: "plotclip" }, el("defs", {}, svg));
    el("rect", { x: m.l, y: m.t, width: iw, height: ih }, clip);
    const bands = el("g", { "clip-path": "url(#plotclip)" }, svg);
    // Q = P/S / g  ->  P/S = Q * g. Regions between lines through origin.
    const poly = (q1, q2, fill) => {
      const pts = [[0, 0], [gMax, q1 * gMax], [gMax, q2 * gMax]].map(([g, p]) => `${X(g)},${Y(p)}`).join(" ");
      el("polygon", { points: pts, fill }, bands);
    };
    poly(0, 0.3, cssVar("--band4")); poly(0.3, 0.5, cssVar("--band3")); poly(0.5, 1.0, cssVar("--band2")); poly(1.0, 1e6, cssVar("--band1"));
    ticks(pMax).forEach((p) => { el("line", { x1: m.l, x2: m.l + iw, y1: Y(p), y2: Y(p), class: "gridline" }, svg); text(svg, m.l - 6, Y(p) + 4, p.toFixed(p < 10 && pMax <= 10 ? 1 : 0), { "text-anchor": "end" }); });
    ticks(gMax).forEach((g) => text(svg, X(g), m.t + ih + 16, g.toFixed(0) + "%", { "text-anchor": "middle" }));
    [0.3, 0.5, 1.0].forEach((q) => {
      const g2 = Math.min(gMax, pMax / q);
      el("line", { x1: X(0), y1: Y(0), x2: X(g2), y2: Y(q * g2), class: "boundary", "clip-path": "url(#plotclip)" }, svg);
      text(svg, X(g2) - 4, Y(q * g2) + (g2 < gMax ? 12 : -4), "Q " + q, { "text-anchor": "end" });
    });
    el("line", { x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih, class: "axisline" }, svg);
    text(svg, m.l + iw / 2, H - 4, "TTM revenue growth", { "text-anchor": "middle" });
    text(svg, 12, m.t + ih / 2, "P/S", { transform: `rotate(-90 12 ${m.t + ih / 2})`, "text-anchor": "middle" });
    const surface = cssVar("--surface");
    const pts = active.map((r) => {
      const g = r.ttm_growth * 100, clipped = g > gMax;
      return { r, clipped, cx: X(Math.min(g, gMax)), cy: Y(Math.min(r.ps, pMax)),
               label: clipped ? `${r.ticker} ${g.toFixed(0)}% ›` : r.ticker };
    });
    // Greedy label placement: try right, left, above, below; skip if every spot collides.
    const placed = pts.map((p) => ({ x1: p.cx - 7, y1: p.cy - 7, x2: p.cx + 7, y2: p.cy + 7 }));
    const hits = (b) => placed.some((o) => b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1);
    pts.slice().sort((a, b) => a.cy - b.cy).forEach((p) => {
      const w = p.label.length * 6.6, h = 12;
      const opts = [
        { x: p.cx + 9, y: p.cy + 4, a: "start" }, { x: p.cx - 9, y: p.cy + 4, a: "end" },
        { x: p.cx, y: p.cy - 10, a: "middle" }, { x: p.cx, y: p.cy + 18, a: "middle" },
        { x: p.cx - 8, y: p.cy - 9, a: "end" }, { x: p.cx + 8, y: p.cy - 9, a: "start" },
      ];
      for (const o of opts) {
        const x1 = o.a === "start" ? o.x : o.a === "end" ? o.x - w : o.x - w / 2;
        const box = { x1, y1: o.y - h + 2, x2: x1 + w, y2: o.y + 2 };
        if (box.x1 < m.l || box.x2 > W - 2 || box.y1 < 0 || box.y2 > m.t + ih) continue;
        if (!hits(box)) { placed.push(box); p.lx = o.x; p.ly = o.y; p.la = o.a; break; }
      }
    });
    pts.forEach((p) => {
      const r = p.r, cx = p.cx, cy = p.cy;
      el("circle", { cx, cy, r: 6, fill: cssVar("--t" + r.tier), stroke: surface, "stroke-width": 2 }, svg);
      if (p.lx != null) text(svg, p.lx, p.ly, p.label, { class: "lbl", "text-anchor": p.la });
      const hit = el("circle", { cx, cy, r: 12, class: "hit" }, svg);
      hit.addEventListener("mousemove", (e) => showTip(e, tipFor(r)));
      hit.addEventListener("mouseleave", hideTip);
      hit.addEventListener("click", () => go(r.ticker));
    });
  }

  // ---------- horizontal bars: GARP Q ----------
  function renderBars() {
    const host = $("#bars"); host.innerHTML = "";
    if (!active.length) { host.innerHTML = '<p class="muted">No data.</p>'; return; }
    const rows = active.slice().sort((a, b) => a.garp_q - b.garp_q);
    const rowH = 26, gap = 2, m = { l: 56, r: 48, t: 8, b: 26 };
    const W = 560, ih = rows.length * (rowH + gap), H = ih + m.t + m.b, iw = W - m.l - m.r;
    const qMax = niceMax(Math.max(1.1, ...rows.map((r) => r.garp_q)) * 1.05);
    const X = (q) => m.l + (q / qMax) * iw;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "GARP Quotient by ticker" }, host);
    ticks(qMax).forEach((q) => { el("line", { x1: X(q), x2: X(q), y1: m.t, y2: m.t + ih, class: "gridline" }, svg); text(svg, X(q), m.t + ih + 16, q.toFixed(qMax <= 2 ? 2 : 1), { "text-anchor": "middle" }); });
    rows.forEach((r, i) => {
      const y = m.t + i * (rowH + gap) + 3, h = rowH - 6;
      el("path", { d: hbarPath(X(0), y, X(r.garp_q) - X(0), h), fill: cssVar("--t" + r.tier) }, svg);
      text(svg, m.l - 8, y + h / 2 + 4, r.ticker, { class: "lbl", "text-anchor": "end" });
      text(svg, X(r.garp_q) + 6, y + h / 2 + 4, r.garp_q.toFixed(3), { class: "val" });
      const hit = el("rect", { x: 0, y: y - 3, width: W, height: rowH, class: "hit" }, svg);
      hit.addEventListener("mousemove", (e) => showTip(e, tipFor(r)));
      hit.addEventListener("mouseleave", hideTip);
      hit.addEventListener("click", () => go(r.ticker));
    });
    [0.3, 0.5, 1.0].forEach((q) => { if (q <= qMax) el("line", { x1: X(q), x2: X(q), y1: m.t - 4, y2: m.t + ih, class: "boundary" }, svg); });
    el("line", { x1: X(0), x2: X(0), y1: m.t, y2: m.t + ih, class: "axisline" }, svg);
  }

  function renderCharts() { renderScatter(); renderBars(); }

  // ---------- add stock panel ----------
  const toggle = $("#add-toggle"), panel = $("#manage");
  window.GARP.Manage.mount(panel);
  toggle.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    toggle.classList.toggle("on", !panel.hidden);
    if (!panel.hidden) $("#add-tk").focus();
  });

  initTheme(renderCharts);
  renderTable(); renderSide(); renderCharts();
})();
