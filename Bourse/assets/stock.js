/* Stock detail page (stock.html?p=PORTFOLIO&t=TICKER). */
(function () {
  "use strict";
  const { DATA, PID, portfolioName, portfolioUrl, $, isNum, fx, pct, spct, money, esc, badge, cssVar, stockUrl, fyLabel,
          initTheme, showTip, hideTip, el, text, niceMax, ticks, barPath, barPathDown } = window.GARP;

  const all = DATA.tickers || [];
  const tk = (new URLSearchParams(location.search).get("t") || "").toUpperCase();
  const r = all.find((x) => x.ticker === tk);
  const pfName = DATA.name || portfolioName(PID);
  $("#pf-link").innerHTML = PID ? `<a href="${portfolioUrl(PID)}">‹ ${esc(pfName)}</a>` : "";

  if (!r) {
    document.title = "Stock not found · " + pfName;
    $("#page").innerHTML = `<section class="card"><h2>${tk ? esc(tk) + " is not in " + esc(pfName) : "No ticker given"}</h2>
      <p>Go back to <a href="${portfolioUrl(PID)}">${esc(pfName)}</a>. To add a name, use “＋ Add stock” on that page.</p></section>`;
    initTheme(() => {});
    return;
  }
  document.title = `${r.ticker} · ${pfName}`;

  // Previous / next in watchlist order (GARP Q, lowest first; unscorable names after).
  const order = all.filter((x) => x.status !== "removed")
    .sort((a, b) => (isNum(a.garp_q) ? a.garp_q : Infinity) - (isNum(b.garp_q) ? b.garp_q : Infinity));
  const i = order.findIndex((x) => x.ticker === r.ticker);
  const prev = order[i - 1], next = order[i + 1];
  $("#pager").innerHTML =
    (prev ? `<a href="${stockUrl(prev.ticker)}">‹ ${esc(prev.ticker)}</a>` : "") +
    (next ? `<a href="${stockUrl(next.ticker)}">${esc(next.ticker)} ›</a>` : "");

  // ---------- revenue bar chart ----------
  function revenueChart(host, series, labelFn, ccy) {
    host.innerHTML = "";
    if (!series || !series.length) { host.innerHTML = '<p class="muted small">No revenue history.</p>'; return; }
    const W = 560, H = 230, m = { l: 60, r: 8, t: 22, b: 30 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const vMax = niceMax(Math.max(...series.map((s) => s.revenue)) * 1.08);
    const slot = iw / series.length, bw = Math.min(44, slot - 2);
    const Y = (v) => m.t + ih - (v / vMax) * ih;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Revenue history" }, host);
    ticks(vMax).forEach((v) => { el("line", { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: "gridline" }, svg); text(svg, m.l - 6, Y(v) + 4, money(v, ccy), { "text-anchor": "end" }); });
    series.forEach((s, k) => {
      const x = m.l + k * slot + (slot - bw) / 2;
      el("path", { d: barPath(x, Y(s.revenue), bw, m.t + ih - Y(s.revenue)), fill: cssVar("--bar") }, svg);
      text(svg, x + bw / 2, m.t + ih + 16, labelFn(s), { "text-anchor": "middle" });
      if (isNum(s.yoy)) text(svg, x + bw / 2, Y(s.revenue) - 6, spct(s.yoy), { "text-anchor": "middle", class: "val" });
      const hit = el("rect", { x: m.l + k * slot, y: m.t, width: slot, height: ih, class: "hit" }, svg);
      hit.addEventListener("mousemove", (e) => showTip(e, `<b>Period ending ${esc(s.end)}</b>Revenue ${money(s.revenue, ccy)}<br>YoY ${pct(s.yoy)}`));
      hit.addEventListener("mouseleave", hideTip);
    });
    el("line", { x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih, class: "axisline" }, svg);
  }

  // ---------- YoY growth bars (can go negative), with TTM for comparison ----------
  function yoyChart(host, ys, ttm) {
    host.innerHTML = "";
    if (!ys.length) { host.innerHTML = '<p class="muted small">Not enough annual history for a YoY figure.</p>'; return; }
    const items = ys.map((y) => ({ label: y.fy, v: y.yoy, tip: `${y.fy} (ended ${y.end})` }));
    if (isNum(ttm)) items.push({ label: "TTM", v: ttm, tip: `TTM to ${r.ttm_end || "latest quarter"}`, ttm: true });
    const W = 560, H = 230, m = { l: 48, r: 8, t: 22, b: 30 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    // Cap the scale so one huge base-effect year doesn't flatten the others.
    const sorted = items.map((d) => Math.abs(d.v)).sort((a, b) => a - b);
    const cap = Math.max(0.2, sorted.length > 2 ? sorted[sorted.length - 2] * 1.6 : sorted[sorted.length - 1]);
    const maxV = Math.min(cap, Math.max(0.05, ...items.map((d) => d.v))) * 1.12;
    const minV = Math.max(-cap, Math.min(0, ...items.map((d) => d.v))) * 1.12;
    const step = niceMax((maxV - minV) / 4);          // round step: 5%, 10%, 25%, 50%...
    const hi = Math.ceil(maxV / step) * step, lo = Math.floor(minV / step) * step;
    const Y = (v) => m.t + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo)) * ih;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Year-over-year revenue growth" }, host);
    for (let v = lo; v <= hi + step / 2; v += step) {
      el("line", { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: "gridline" }, svg);
      text(svg, m.l - 6, Y(v) + 4, (v * 100).toFixed(0) + "%", { "text-anchor": "end" });
    }
    const slot = iw / items.length, bw = Math.min(48, slot - 8);
    items.forEach((d, k) => {
      const x = m.l + k * slot + (slot - bw) / 2, y0 = Y(0), y1 = Y(d.v), clipped = d.v > hi || d.v < lo;
      const fill = d.ttm ? cssVar("--bar-ttm") : d.v < 0 ? cssVar("--bar-neg") : cssVar("--bar");
      el("path", { d: d.v >= 0 ? barPath(x, y1, bw, y0 - y1) : barPathDown(x, y0, bw, y1 - y0), fill }, svg);
      text(svg, x + bw / 2, d.v >= 0 ? y1 - 6 : y1 + 14, spct(d.v) + (clipped ? (d.v > 0 ? " ↑" : " ↓") : ""), { "text-anchor": "middle", class: "val" });
      text(svg, x + bw / 2, m.t + ih + 16, d.label, { "text-anchor": "middle", class: d.ttm ? "lbl" : "" });
      const hit = el("rect", { x: m.l + k * slot, y: m.t, width: slot, height: ih, class: "hit" }, svg);
      hit.addEventListener("mousemove", (e) => showTip(e, `<b>${esc(d.tip)}</b>Revenue growth ${pct(d.v)}`));
      hit.addEventListener("mouseleave", hideTip);
    });
    el("line", { x1: m.l, x2: m.l + iw, y1: Y(0), y2: Y(0), class: "axisline" }, svg);
  }

  // ---------- regression channel graph (shared: assets/channel.js) ----------
  const PT = r.price_trend;
  let channel = null;

  // ---------- page ----------
  const g = isNum(r.ttm_growth) ? r.ttm_growth * 100 : null;
  const block =
`Traditional analysis:
- P/E: ${isNum(r.pe_trailing) ? fx(r.pe_trailing, 1) + " times." : "n/a."} ${r.pe_note || ""}
- Price/Sales: ${fx(r.ps)} times.

GARP Quotient analysis:
- Revenue Growth Rate: ${isNum(g) ? g.toFixed(1) + " percent." : "n/a."} ${r.growth_label || ""}
- GARP Quotient: ${fx(r.garp_q, 3)}. ${r.tier ? "Tier " + r.tier + ": " + r.tier_name + ". " + (r.tier_verdict || "") : (r.unscorable_reason || "")}`;
  const s = r.sensitivity || {};
  let sens = "";
  if (isNum(g) && r.tier) {
    const down = { 4: ["T3", s.tier3_below], 3: ["T2", s.tier2_below], 2: ["T1", s.tier1_below], 1: null }[r.tier];
    const up = { 4: null, 3: ["T4", s.tier3_below], 2: ["T3", s.tier2_below], 1: ["T2", s.tier1_below] }[r.tier];
    sens = `<ul class="flags">` +
      (down ? `<li class="info">Falls to ${down[0]} if growth drops below <b>${fx(down[1], 1)}%</b> (at today's P/S).</li>` : "") +
      (up ? `<li class="info">Moves up to ${up[0]} if growth rises above <b>${fx(up[1], 1)}%</b>.</li>` : "") +
      `<li class="info">Boundaries: Q 1.0 at ${fx(s.tier1_below, 1)}% · Q 0.5 at ${fx(s.tier2_below, 1)}% · Q 0.3 at ${fx(s.tier3_below, 1)}% growth.</li></ul>`;
  }
  const flags = (r.flags || []).length
    ? `<ul class="flags">${r.flags.map((f) => `<li class="${esc(f.level)}">${esc(f.text)}</li>`).join("")}</ul>`
    : `<ul class="flags"><li class="ok">No automatic red flags. Still check for acquisitions and pulled-forward revenue.</li></ul>`;
  const ccy = r.financial_currency;
  const ys = r.yoy_5y || [];
  const yoyNote = ys.length >= 5 ? "" :
    `<p class="muted small">Only ${ys.length || "no"} fiscal year${ys.length === 1 ? "" : "s"} of YoY growth available: the free sources and researched filings don't go further back${ys.length ? "" : " yet"}.</p>`;

  $("#page").innerHTML = `
    <section class="card">
      <div class="detail-head">
        <div><h2>${esc(r.ticker)} · ${esc(r.company)}</h2>
          <div class="muted small">${esc([r.sector, r.industry].filter(Boolean).join(" · "))} · price ${fx(r.price)} ${esc(r.currency || "")} as of ${esc(r.price_date || r.as_of)}${r.stale ? ' · <span class="stale">stale</span>' : ""}</div></div>
        <div>${badge(r.tier)}</div>
      </div>
      <div class="summary">
        <div class="block"><pre>${esc(block)}</pre></div>
        <div class="block"><dl class="kv">
          <dt>Market cap</dt><dd>${money(r.market_cap, r.currency)}</dd>
          <dt>TTM revenue${r.ttm_end ? " (to " + esc(r.ttm_end) + ")" : ""}</dt><dd>${money(r.ttm_revenue, ccy)}</dd>
          <dt>Prior TTM revenue</dt><dd>${money(r.ttm_revenue_prior, ccy)}</dd>
          <dt>TTM growth</dt><dd>${pct(r.ttm_growth)}</dd>
          <dt>3y / 5y CAGR</dt><dd>${pct(r.cagr3)} / ${pct(r.cagr5)}</dd>
          <dt>Consensus growth: this FY / next FY</dt><dd>${pct(r.est_growth_cy)} / ${pct(r.est_growth_ny)}</dd>
          <dt>P/S: computed / Yahoo / forward</dt><dd>${fx(r.ps)} / ${fx(r.ps_yahoo)} / ${fx(r.ps_forward)}</dd>
          <dt>P/E trailing / forward</dt><dd>${fx(r.pe_trailing, 1)} / ${fx(r.pe_forward, 1)}</dd>
          <dt>TTM operating / net income</dt><dd>${money(r.operating_income_ttm, ccy)} / ${money(r.net_income_ttm, ccy)}</dd>
        </dl>
        <p class="muted small">Growth source: ${esc(r.growth_source || "n/a")}. Quarterly revenue: ${esc(r.revenue_source || "n/a")}${r.revenue_concept ? " (" + esc(r.revenue_concept) + ")" : ""}. Annual revenue: ${esc(r.annual_source || r.revenue_source || "n/a")}.</p></div>
      </div>
    </section>

    <div id="channel-host"></div>

    <section class="card">
      <h2>Revenue growth, year over year <span class="muted small">last ${ys.length || 0} fiscal year${ys.length === 1 ? "" : "s"}, with TTM for comparison</span></h2>
      <div class="two">
        <div><div class="chart" id="d-yoy"></div></div>
        <div>
          <div class="table-wrap"><table class="grid"><thead><tr><th>Fiscal year</th><th>Ended</th><th class="num">Revenue</th><th class="num">YoY growth</th></tr></thead><tbody>
            ${ys.slice().reverse().map((y) => {
              const a = (r.annual || []).find((x) => x.end === y.end) || {};
              return `<tr><td>${esc(y.fy)}</td><td>${esc(y.end)}</td><td class="num">${money(a.revenue, ccy)}</td><td class="num ${y.yoy < 0 ? "negtext" : ""}">${spct(y.yoy, 1)}</td></tr>`;
            }).join("")}
            ${isNum(r.cagr5) || isNum(r.cagr3) ? `<tr class="total"><td colspan="3">${isNum(r.cagr5) ? "5-year" : "3-year"} CAGR</td><td class="num">${spct(isNum(r.cagr5) ? r.cagr5 : r.cagr3, 1)}</td></tr>` : ""}
            ${isNum(r.ttm_growth) ? `<tr class="total"><td colspan="3">TTM (used in the Quotient)</td><td class="num">${spct(r.ttm_growth, 1)}</td></tr>` : ""}
          </tbody></table></div>
          ${yoyNote}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="two">
        <div><h3 style="margin-top:0">Revenue by fiscal year</h3><div class="chart" id="d-annual"></div></div>
        <div><h3 style="margin-top:0">Revenue by quarter</h3><div class="chart" id="d-quarter"></div></div>
      </div>
      <h3>Full revenue table</h3>
      <div class="table-wrap"><table class="grid"><thead><tr><th>Fiscal year</th><th>Ended</th><th class="num">Revenue</th><th class="num">YoY</th></tr></thead><tbody>
        ${(r.annual || []).slice().reverse().map((a) => `<tr><td>${esc(fyLabel(a))}</td><td>${esc(a.end)}</td><td class="num">${money(a.revenue, ccy)}</td><td class="num">${pct(a.yoy)}</td></tr>`).join("")}
      </tbody></table></div>
    </section>

    <section class="card">
      <div class="summary" style="margin-top:0">
        <div class="block"><h3 style="margin-top:0">Sustainability test</h3>${flags}</div>
        <div class="block"><h3 style="margin-top:0">Sensitivity</h3>${sens || '<p class="muted small">n/a</p>'}</div>
      </div>
      ${r.notes ? `<h3>Your notes</h3><p>${esc(r.notes)}</p>` : ""}
      <p class="small"><a href="https://finance.yahoo.com/quote/${encodeURIComponent(r.ticker)}" target="_blank" rel="noopener">Yahoo Finance</a> ·
        <a href="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(r.ticker)}&type=10-&dateb=&owner=include&count=40" target="_blank" rel="noopener">SEC filings</a> ·
        <a href="https://stockanalysis.com/stocks/${encodeURIComponent(r.ticker.toLowerCase())}/revenue/" target="_blank" rel="noopener">StockAnalysis revenue</a>${r.esef && r.esef.url ? ` ·
        <a href="${esc(r.esef.url)}" target="_blank" rel="noopener">ESEF annual reports (${r.esef.reports})</a>` : ""}${r.monthly_revenue ? ` ·
        <a href="https://mopsov.twse.com.tw/mops/web/t05st10_ifrs" target="_blank" rel="noopener">TWSE monthly revenue (MOPS)</a>` : ""}</p>
    </section>`;

  $("#channel-link").href = "channel.html?t=" + encodeURIComponent(r.ticker);
  channel = window.GARP.Channel.mount($("#channel-host"), PT, { currency: r.currency, ticker: r.ticker, exchange: r.exchange,
    side: window.GARP.Channel.fundamentalsPanel(r.fundamentals, PT, r.currency),
    about: r.kind === "option" ? undefined : (r.business || null), aboutName: r.company });

  function renderCharts() {
    channel.redraw();
    yoyChart($("#d-yoy"), ys, r.ttm_growth);
    revenueChart($("#d-annual"), r.annual, (a) => fyLabel(a).replace("FY20", "FY"), ccy);
    revenueChart($("#d-quarter"), (r.quarterly || []).slice(-8), (q) => q.end.slice(2, 7), ccy);
  }
  initTheme(renderCharts);
  renderCharts();
})();
