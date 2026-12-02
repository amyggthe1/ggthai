/* channel.html: regression channel graph for any ticker.
   Watchlist names use price_trend from data/<portfolio>.js; other stocks are fetched from Twelve Data
   (weekly closes, split-adjusted, no dividends) with the viewer's own API key.
   The search box suggests matches by ticker or company name while typing (nothing on a plain click). */
(function () {
  "use strict";
  const { ALL, $, esc, initTheme, stockUrl, portfolioName } = window.GARP;
  const Channel = window.GARP.Channel;
  const KEY_STORE = "garp-twelvedata-key";
  const all = ALL;   // names from every portfolio (each record carries _pid, its portfolio)
  let current = null, chart = null;


  // ---------- API key (this browser only) ----------
  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch (e) { return ""; } };
  function showKeyState() { $("#key-state").textContent = getKey() ? "· saved in this browser" : "· not set"; }
  $("#key-save").addEventListener("click", () => {
    const v = $("#key").value.trim();
    if (!v) return;
    try { localStorage.setItem(KEY_STORE, v); } catch (e) {}
    $("#key").value = ""; showKeyState();
    if (current) show(current.symbol, current.exchange);
  });
  $("#key-clear").addEventListener("click", () => { try { localStorage.removeItem(KEY_STORE); } catch (e) {} showKeyState(); });
  showKeyState();

  function status(msg, kind) {
    const s = $("#status");
    if (!msg) { s.hidden = true; return; }
    s.hidden = false; s.className = "banner" + (kind ? " " + kind : ""); s.innerHTML = msg;
  }

  // ---------- search suggestions (shared: assets/search.js) ----------
  const input = $("#tk"), list = $("#suggest");
  const S = window.GARP.Search;
  const ac = S.attach({ input, list, local: (q) => S.watchlistMatcher(all)(q).map((it) => Object.assign(it, { tag: portfolioName(it.record._pid) })), onPick: pick });

  function pick(it) {
    ac.close();
    show(it.symbol, it.local || it.us ? null : it.exchange);
  }

  // Enter / "Show graph": the highlighted suggestion; else an exact ticker; else the first suggestion.
  $("#lookup").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = input.value.trim(); if (!q) return;
    const items = ac.items;
    if (ac.active >= 0) return pick(items[ac.active]);
    const exact = items.find((it) => it.symbol === q.toUpperCase() && (it.local || it.us));
    if (exact) return pick(exact);
    if (items.length) return pick(items[0]);
    // Nothing suggested yet (typed fast, or not in the watchlist): search now, then take the best match.
    ac.cancelPending();
    let found = [];
    try { found = await S.remote(q); } catch (err) {}
    const tickerLike = /^[A-Za-z0-9.\-]{1,8}$/.test(q);
    const same = found.find((it) => it.symbol === q.toUpperCase() && it.us);
    if (same || (tickerLike && !found.length)) return show(q, null);
    if (found.length) return pick(found[0]);
    status(`No stock found for “${esc(q)}”.`, "warn");
  });

  // ---------- live fetch (cached for the day in this tab) ----------
  // withDivs: Twelve Data's adjust=all = prices adjusted for splits and dividends (total return).
  async function fetchLive(tk, exch, withDivs) {
    const cacheKey = "garp-td-" + tk + "-" + (exch || "") + (withDivs ? "-tr" : "") + "-" + new Date().toISOString().slice(0, 10);
    try { const c = sessionStorage.getItem(cacheKey); if (c) return JSON.parse(c); } catch (e) {}
    const key = getKey();
    if (!key) throw new Error(`${esc(tk)} is not in the watchlist. To chart it, add a free Twelve Data API key below (it stays in this browser).`);
    const url = "https://api.twelvedata.com/time_series?symbol=" + encodeURIComponent(tk) + (exch ? "&exchange=" + encodeURIComponent(exch) : "") +
      "&interval=1week&outputsize=5000&order=ASC" + (withDivs ? "&adjust=all" : "") + "&apikey=" + encodeURIComponent(key);
    let j;
    try { j = await (await fetch(url)).json(); } catch (e) { throw new Error("Could not reach Twelve Data. Check the connection and try again."); }
    if (j.status === "error" || !Array.isArray(j.values)) throw new Error("Twelve Data: " + esc(j.message || "no data for this ticker."));
    const out = { meta: j.meta || {}, series: j.values.map((v) => [v.datetime.slice(0, 10), parseFloat(v.close)]).filter(([, c]) => c > 0) };
    try { sessionStorage.setItem(cacheKey, JSON.stringify(out)); } catch (e) {}
    return out;
  }

  // ---------- EPS, dividends and cash flow from Twelve Data (cached a week in this browser) ----------
  const fyLabel = (end) => { const d = new Date(end + "T00:00:00Z"); return "FY" + (d.getUTCMonth() === 0 && d.getUTCDate() <= 10 ? d.getUTCFullYear() - 1 : d.getUTCFullYear()); };
  async function fetchFundamentals(tk, exch) {
    const cacheKey = "garp-tdf2-" + tk + "-" + (exch || "");   // v2: includes FCF per share
    try {
      const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (c && Date.now() - c.at < 7 * 864e5) return c.data;
    } catch (e) {}
    const key = getKey();
    const q = "symbol=" + encodeURIComponent(tk) + (exch ? "&exchange=" + encodeURIComponent(exch) : "") + "&apikey=" + encodeURIComponent(key);
    const get = async (path) => {
      try {
        const j = await (await fetch("https://api.twelvedata.com/" + path + (path.includes("?") ? "&" : "?") + q)).json();
        return j.status === "error" ? { error: j.message || "error" } : j;
      } catch (e) { return { error: "could not reach Twelve Data" }; }
    };
    const [inc, cf, dv] = await Promise.all([get("income_statement?period=annual"), get("cash_flow?period=annual"), get("dividends?range=full")]);
    const rows = {}, errors = {};
    const slot = (end) => (rows[end] = rows[end] || { end, fy: fyLabel(end) });
    const planMsg = (what, e) => `${what}: not available (${/plan|upgrade|grow|pro/i.test(e) ? "needs a paid Twelve Data plan" : e}).`;
    if (inc.error) errors.eps = planMsg("EPS", inc.error);
    else (inc.income_statement || []).forEach((x) => {
      const r = slot(x.fiscal_date);
      r.eps = x.eps_diluted ?? x.eps_basic ?? null;
      r.shares = x.diluted_shares_outstanding ?? x.basic_shares_outstanding ?? null;
    });
    if (cf.error) errors.cf = planMsg("Cash flow", cf.error);
    else (cf.cash_flow || []).forEach((x) => {
      const r = slot(x.fiscal_date);
      r.ocf = x.operating_activities ? x.operating_activities.operating_cash_flow : null;
      r.fcf = x.free_cash_flow ?? null;
    });
    const divs = dv.error ? [] : (dv.dividends || []).map((d) => [d.ex_date, +d.amount]).filter(([, a]) => a > 0);
    if (dv.error) errors.dps = planMsg("Dividends", dv.error);
    const ordered = Object.values(rows).sort((a, b) => (a.end < b.end ? -1 : 1));
    // Free cash flow per share: FCF ÷ diluted shares of the same fiscal year.
    ordered.forEach((r) => { r.fcf_ps = r.fcf != null && r.shares ? r.fcf / r.shares : null; delete r.shares; });
    ordered.forEach((r, i) => {
      const start = i ? ordered[i - 1].end : new Date(Date.parse(r.end) - 365 * 864e5).toISOString().slice(0, 10);
      r.dps = dv.error ? null : divs.filter(([d]) => d > start && d <= r.end).reduce((s, [, a]) => s + a, 0);
    });
    const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    const meta = inc.meta || cf.meta || dv.meta || {};
    const data = { currency: meta.currency || "USD", source: "Twelve Data", pays_dividends: dv.error ? undefined : divs.length > 0,
                   rows: ordered.slice(-10), ttm: { dps: dv.error ? null : divs.filter(([d]) => d > yearAgo).reduce((s, [, a]) => s + a, 0) },
                   errors, message: Object.values(errors).join(" ") };
    if (!Object.keys(errors).length) { try { localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data })); } catch (e) {} }
    return data;
  }

  // ---------- business description from Twelve Data (cached a month in this browser) ----------
  async function fetchProfile(tk, exch) {
    const cacheKey = "garp-tdp-" + tk + "-" + (exch || "");
    try {
      const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (c && Date.now() - c.at < 30 * 864e5) return c.data;
    } catch (e) {}
    const url = "https://api.twelvedata.com/profile?symbol=" + encodeURIComponent(tk) + (exch ? "&exchange=" + encodeURIComponent(exch) : "") +
      "&apikey=" + encodeURIComponent(getKey());
    let j;
    try { j = await (await fetch(url)).json(); } catch (e) { return { message: "Company profile: could not reach Twelve Data." }; }
    if (j.status === "error") {
      return { message: "Company profile not available" + (/plan|upgrade|grow|pro/i.test(j.message || "") ? " on your Twelve Data plan." : ": " + (j.message || "error") + ".") };
    }
    const data = { summary: j.description, website: j.website, employees: j.employees, city: j.city, country: j.country, source: "Twelve Data", name: j.name };
    try { localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
    return data;
  }

  async function show(tk, exch) {
    tk = tk.trim().toUpperCase();
    if (!tk) return;
    current = { symbol: tk, exchange: exch || null };
    input.value = tk;
    history.replaceState(null, "", "channel.html?t=" + encodeURIComponent(tk) + (exch ? "&x=" + encodeURIComponent(exch) : ""));
    document.title = tk + " · Regression channel";
    const host = $("#channel-host");
    const w = !exch && all.find((r) => r.ticker === tk);
    if (w && w.price_trend) {
      status("");
      chart = Channel.mount(host, w.price_trend, { currency: w.currency, ticker: w.ticker,
        side: Channel.fundamentalsPanel(w.fundamentals),
        about: w.kind === "option" ? undefined : (w.business || null), aboutName: w.company,
        title: `${w.ticker} · ${w.company}`,
        note: `Watchlist name: computed from daily closes${w.price_trend.symbol && w.price_trend.symbol !== w.ticker ? " of " + esc(w.price_trend.symbol) : ""} at the last update. <a href="${stockUrl(w.ticker, w._pid)}" target="_blank">Open the full stock page</a> (${esc(portfolioName(w._pid))}).` });
      return;
    }
    host.innerHTML = "";
    status("Loading " + esc(tk) + (exch ? " (" + esc(exch) + ")" : "") + "…");
    try {
      const [{ meta, series }, fund, prof] = await Promise.all([fetchLive(tk, exch), fetchFundamentals(tk, exch).catch(() => null),
                                                               fetchProfile(tk, exch).catch(() => null)]);
      const PT = Channel.build(series, { symbol: meta.symbol || tk, currency: meta.currency });
      if (!PT) throw new Error("Not enough price history for " + esc(tk) + " (needs at least 30 weeks).");
      status("");
      chart = Channel.mount(host, PT, { ticker: meta.symbol || tk,
        side: Channel.fundamentalsPanel(fund || { message: "EPS, dividends and cash flow could not be loaded." }),
        // "Include dividends": fetched only when ticked, and only if the company pays dividends.
        loadDividends: fund && fund.pays_dividends === false ? undefined : async () => {
          const tr = await fetchLive(tk, exch, true);
          const b = Channel.build(tr.series);
          return b ? { weekly: b.weekly, ma200: b.ma200, fits: b.fits } : null;
        },
        about: prof || { message: "Company profile could not be loaded." }, aboutName: (prof && prof.name) || meta.symbol || tk,
        title: [meta.symbol || tk, meta.exchange].filter(Boolean).map(esc).join(" · "),
        note: `Live from Twelve Data: ${series.length} weekly closes, ${esc(series[0][0])} → ${esc(series[series.length - 1][0])}. Computed in the browser from weekly closes, so figures can differ slightly from the watchlist pages, which use daily closes.` });
    } catch (e) {
      host.innerHTML = "";
      status(e.message, "warn");
      if (/API key/.test(e.message)) $("#keybox").open = true;
    }
  }

  initTheme(() => { if (chart) chart.redraw(); });

  const params = new URLSearchParams(location.search);
  if (params.get("t")) show(params.get("t"), params.get("x")); else input.focus();
})();
