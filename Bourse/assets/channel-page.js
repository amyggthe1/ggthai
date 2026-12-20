/* channel.html: regression channel graph for any ticker.
   Sources, in this order:
     1. Watchlist names: price_trend from data/<portfolio>.js (Yahoo Finance, computed by the daily update).
     2. Other stocks, Yahoo Finance when available: data/lookup/<SYMBOL>.json, computed by the "Lookup"
        workflow (scripts/lookup.py) with the same code as the watchlist. A symbol not fetched yet is
        requested by adding it to config/lookups.json on GitHub (site password, saved GitHub token).
     3. Otherwise Twelve Data (weekly closes, split-adjusted), with the viewer's own API key. With a key,
        Twelve Data is also shown while the Yahoo data is on its way, then replaced by it.
   The search box suggests matches by ticker or company name while typing (nothing on a plain click). */
(function () {
  "use strict";
  const { ALL, $, esc, initTheme, stockUrl, portfolioName } = window.GARP;
  const Channel = window.GARP.Channel;
  const Vault = window.GARP.Vault;
  const KEY_STORE = "garp-twelvedata-key";
  const REPO_DIR = "Bourse/";                 // where this dashboard sits in the GitHub repository
  const STALE_DAYS = 7, WAIT_MS = 4 * 60000, POLL_MS = 10000;
  const all = ALL;   // names from every portfolio (each record carries _pid, its portfolio)
  let current = null, chart = null;
  let run = 0;          // bumped by each show(): an older look-up still polling stops drawing
  let session = null;   // unlocked GitHub token, kept in memory for this visit only


  // ---------- API key (this browser only) ----------
  const getKey = () => { try { return localStorage.getItem(KEY_STORE) || ""; } catch (e) { return ""; } };
  function showKeyState() { $("#key-state").textContent = getKey() ? "· saved in this browser" : "· not set"; }
  $("#key-save").addEventListener("click", () => {
    const v = $("#key").value.trim();
    if (!v) return;
    try { localStorage.setItem(KEY_STORE, v); } catch (e) {}
    $("#key").value = ""; showKeyState();
    if (current && !document.querySelector("#channel-host .card")) show(current.symbol, current.exchange, current.yahoo);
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
    if (it.local) return show(it.symbol, null);
    // Yahoo symbol: US share classes use a dash (BRK.B → BRK-B); other listings get their exchange suffix.
    show(it.symbol, it.us ? null : it.exchange, it.us ? it.symbol.replace(/\./g, "-") : it.yahoo);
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
    const cacheKey = "garp-tdf3-" + tk + "-" + (exch || "");   // v3: includes equity per share and ROE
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
    const [inc, cf, dv, bs] = await Promise.all([get("income_statement?period=annual"), get("cash_flow?period=annual"),
      get("dividends?range=full"), get("balance_sheet?period=annual")]);
    const rows = {}, errors = {};
    const slot = (end) => (rows[end] = rows[end] || { end, fy: fyLabel(end) });
    const planMsg = (what, e) => `${what}: not available (${/plan|upgrade|grow|pro/i.test(e) ? "needs a paid Twelve Data plan" : e}).`;
    if (inc.error) errors.eps = planMsg("EPS", inc.error);
    else (inc.income_statement || []).forEach((x) => {
      const r = slot(x.fiscal_date);
      r.eps = x.eps_diluted ?? x.eps_basic ?? null;
      r.shares = x.diluted_shares_outstanding ?? x.basic_shares_outstanding ?? null;
      r.ni = x.net_income ?? null;
    });
    // Balance sheet: shareholders' equity at each fiscal year end (matched to the income statement's
    // year when the dates differ by a few days).
    const near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 21 * 864e5;
    if (bs.error) errors.bs = planMsg("Equity", bs.error);
    else (bs.balance_sheet || []).forEach((x) => {
      const eq = x.shareholders_equity ? x.shareholders_equity.total_shareholders_equity : null;
      if (eq == null) return;
      const k = Object.keys(rows).find((e) => near(e, x.fiscal_date));
      slot(k || x.fiscal_date).equity = eq;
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
    // Equity per share (÷ diluted shares of the year) and ROE (net income ÷ average equity, closing
    // equity alone for the first year; n/a when equity is negative), as in update_data.py.
    ordered.forEach((r, i) => {
      r.fcf_ps = r.fcf != null && r.shares ? r.fcf / r.shares : null;
      r.bvps = r.equity != null && r.shares ? r.equity / r.shares : null;
      const open = i ? ordered[i - 1].equity : null;
      const base = open != null && open > 0 && r.equity != null ? (open + r.equity) / 2 : r.equity;
      r.roe = r.ni != null && r.equity > 0 && base > 0 ? r.ni / base : null;
    });
    ordered.forEach((r) => { delete r.shares; delete r.equity; delete r.ni; });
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

  // ---------- Yahoo Finance look-ups (data/lookup/, written by scripts/lookup.py) ----------
  const fileName = (sym) => sym.replace(/[^A-Z0-9.\-]/g, "_") + ".json";   // same rule as lookup.py
  const SUFFIXES = new Set(Object.values(window.GARP.Search.YAHOO_SUFFIX).filter(Boolean));
  /** Yahoo symbol for a typed ticker: keep a Yahoo suffix (MC.PA), else a US class dot becomes a dash (BRK.B → BRK-B). */
  function guessYahoo(tk) {
    const m = tk.match(/(\.[A-Z]{1,2})$/);
    return m && SUFFIXES.has(m[1]) ? tk : tk.replace(/\./g, "-");
  }
  const ageDays = (rec) => (Date.now() - Date.parse(rec.generated_at)) / 864e5;
  const day = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  /** The saved Yahoo look-up, or null if there is none. A network hiccup is retried, so it isn't mistaken for "none". */
  async function loadSaved(sym) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
      try {
        const r = await fetch("data/lookup/" + fileName(sym), { cache: "no-cache", signal: ctl.signal });
        if (r.status === 404) return null;
        if (r.ok) return await r.json();
      } catch (e) { /* retry */ }
      finally { clearTimeout(timer); }
      await new Promise((ok) => setTimeout(ok, 800));
    }
    return null;
  }

  function mountYahoo(rec, onRefresh) {
    const old = ageDays(rec) > STALE_DAYS;
    chart = Channel.mount($("#channel-host"), rec.price_trend, { currency: rec.currency, ticker: rec.symbol, exchange: rec.exchange,
      side: Channel.fundamentalsPanel(rec.fundamentals, rec.price_trend, rec.currency),
      about: rec.business || null, aboutName: rec.company,
      title: `${rec.symbol} · ${rec.company}`,
      note: `Yahoo Finance, updated ${esc(day(rec.generated_at))}${old ? ` (${Math.floor(ageDays(rec))} days ago)` : ""}: computed from daily closes, the same way as the watchlist pages. ` +
            `<button type="button" class="ghost small yahoo-refresh">Refresh from Yahoo</button>` });
    const b = document.querySelector(".yahoo-refresh");
    if (b) b.addEventListener("click", onRefresh);
    if (old) status(`This Yahoo Finance data is ${Math.floor(ageDays(rec))} days old. Press “Refresh from Yahoo” under the graph for current prices.`);
  }

  /** Site password → unlocked GitHub token. Resolves null if cancelled. The dialog lets a wrong password be retried. */
  function askPassword(sym) {
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "pw-dialog";
      d.innerHTML = `<form method="dialog" autocomplete="off">
          <h3>Get Yahoo Finance data for ${esc(sym)}</h3>
          <p class="small muted">GitHub fetches it in about 2 minutes. After that it opens instantly, on any device.</p>
          <label class="small">Site password <input class="pw-input" type="password" required autocomplete="current-password"></label>
          <p class="pw-err small" role="alert"></p>
          <div class="keyrow"><button type="submit" class="pw-ok">Get Yahoo data</button><button type="button" class="ghost pw-cancel">Cancel</button></div>
        </form>`;
      document.body.appendChild(d);
      const pw = d.querySelector(".pw-input"), err = d.querySelector(".pw-err"), ok = d.querySelector(".pw-ok");
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.querySelector(".pw-cancel").addEventListener("click", () => done(null));
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
      pw.addEventListener("input", () => { err.textContent = ""; });
      d.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!pw.value) { err.textContent = "Enter the site password."; return; }
        ok.disabled = true; err.textContent = "Checking…";
        try { done(await Vault.unlock(pw.value)); }
        catch (x) { err.textContent = x.message; ok.disabled = false; pw.select(); }
      });
      d.showModal();
      pw.focus();
    });
  }

  /** Adds the symbol to config/lookups.json; that commit starts the "Lookup" workflow. */
  async function request(s, sym) {
    const path = REPO_DIR + "config/lookups.json";
    for (let attempt = 0; attempt < 3; attempt++) {
      let cfg = { requests: {} }, sha = null;
      try { const f = await Vault.readFile(s, path); sha = f.sha; cfg = JSON.parse(f.text); }
      catch (e) { if (e.status !== 404) throw e; }
      cfg.requests = cfg.requests || {};
      cfg.requests[sym] = new Date().toISOString().slice(0, 19) + "Z";
      const text = "{\n  \"requests\": {\n" + Object.keys(cfg.requests).sort()
        .map((k) => "    " + JSON.stringify(k) + ": " + JSON.stringify(cfg.requests[k])).join(",\n") + "\n  }\n}\n";
      try { await Vault.writeFile(s, path, text, `Look up ${sym} on Yahoo Finance (from the regression channel page)`, sha); return; }
      catch (e) { if (e.status !== 409 || attempt === 2) throw e; }   // someone saved at the same moment: re-read and retry
    }
  }

  /** Asks GitHub for the Yahoo data, waits for it, and draws it. Falls back to Twelve Data when Yahoo isn't available. */
  async function yahooFetch(sym, tk, exch, my, prev, interim) {
    const fallback = (why) => {
      if (my !== run) return;
      if (interim) status(`Showing Twelve Data: Yahoo Finance wasn't used (${why}).`, "warn");
      else showTwelve(tk, exch, my, why);
    };
    if (!Vault.encrypted()) return fallback("saving to GitHub isn't set up: do it once on a portfolio page, under ＋ Add stock");
    if (!session) session = await askPassword(sym);
    if (my !== run) return;
    if (!session) return fallback("no site password given");
    const started = Date.now();
    const tick = () => {
      const s = Math.round((Date.now() - started) / 1000);
      const msg = `Getting Yahoo Finance data for ${esc(sym)} on GitHub, usually 1–2 minutes${s >= 10 ? ` (${s} s so far)` : ""}. ` +
                  `<a href="${Vault.actionsUrl(session)}" target="_blank" rel="noopener">Follow it on GitHub</a>.` +
                  (interim ? " Twelve Data is shown meanwhile." : "");
      status(msg);
    };
    tick();
    try { await request(session, sym); }
    catch (e) { return fallback("the request couldn't be saved to GitHub: " + esc(e.message)); }
    const path = REPO_DIR + "data/lookup/" + fileName(sym);
    while (my === run) {
      await new Promise((ok) => setTimeout(ok, POLL_MS));
      if (my !== run) return;
      tick();
      try {
        const rec = JSON.parse(await Vault.readLarge(session, path));
        if (rec.generated_at && rec.generated_at !== prev) {
          if (rec.error) return fallback(`Yahoo Finance has no data for ${esc(sym)}`);
          status("");
          mountYahoo(rec, () => yahooFetch(sym, tk, exch, ++run, rec.generated_at, false));
          return;
        }
      } catch (e) { if (e.status && e.status !== 404) return fallback("GitHub: " + esc(e.message)); }
      if (Date.now() - started > WAIT_MS) {
        return fallback(`no result from GitHub after ${WAIT_MS / 60000} minutes; <a href="${Vault.actionsUrl(session)}" target="_blank" rel="noopener">check the Lookup workflow</a>`);
      }
    }
  }

  async function show(tk, exch, ysym) {
    tk = tk.trim().toUpperCase();
    if (!tk) return;
    const my = ++run;
    current = { symbol: tk, exchange: exch || null, yahoo: ysym };
    input.value = tk;
    history.replaceState(null, "", "channel.html?t=" + encodeURIComponent(tk) + (exch ? "&x=" + encodeURIComponent(exch) : "") +
      (ysym && ysym !== tk ? "&y=" + encodeURIComponent(ysym) : ""));
    document.title = tk + " · Regression channel";
    const host = $("#channel-host");
    const w = !exch && all.find((r) => r.ticker === tk);
    if (w && w.price_trend) {
      status("");
      chart = Channel.mount(host, w.price_trend, { currency: w.currency, ticker: w.ticker, exchange: w.exchange,
        side: Channel.fundamentalsPanel(w.fundamentals, w.price_trend, w.currency),
        about: w.kind === "option" ? undefined : (w.business || null), aboutName: w.company,
        title: `${w.ticker} · ${w.company}`,
        note: `Watchlist name: computed from daily closes${w.price_trend.symbol && w.price_trend.symbol !== w.ticker ? " of " + esc(w.price_trend.symbol) : ""} at the last update. <a href="${stockUrl(w.ticker, w._pid)}" target="_blank">Open the full stock page</a> (${esc(portfolioName(w._pid))}).` });
      return;
    }
    host.innerHTML = "";
    // A listing picked from the suggestions with no Yahoo equivalent: Twelve Data only.
    const sym = ysym !== undefined ? ysym : (exch ? null : guessYahoo(tk));
    if (!sym) return showTwelve(tk, exch, my, "this listing has no Yahoo Finance equivalent");
    status("Loading " + esc(tk) + (exch ? " (" + esc(exch) + ")" : "") + "…");
    const saved = await loadSaved(sym);
    if (my !== run) return;
    const refresh = (prev) => () => yahooFetch(sym, tk, exch, ++run, prev, false);
    if (saved && !saved.error) { status(""); return mountYahoo(saved, refresh(saved.generated_at)); }
    if (saved && saved.error && ageDays(saved) <= STALE_DAYS) return showTwelve(tk, exch, my, `Yahoo Finance has no data for ${esc(sym)}`);
    // Not fetched from Yahoo yet: with a Twelve Data key, show that now and replace it when Yahoo arrives.
    const interim = !!getKey() && (await showTwelve(tk, exch, my, null));
    if (my !== run) return;
    yahooFetch(sym, tk, exch, my, saved ? saved.generated_at : null, interim);
  }

  /** Twelve Data graph. `why`: why Yahoo wasn't used (shown above the graph). Resolves true if drawn. */
  async function showTwelve(tk, exch, my, why) {
    const host = $("#channel-host");
    const because = why ? ` Yahoo Finance wasn't used: ${why}.` : "";
    if (!getKey()) {
      host.innerHTML = "";
      status(`No data for ${esc(tk)} yet.${because} To chart it now, add a free Twelve Data API key below (it stays in this browser).`, "warn");
      $("#keybox").open = true;
      return false;
    }
    status("Loading " + esc(tk) + (exch ? " (" + esc(exch) + ")" : "") + " from Twelve Data…");
    try {
      const [{ meta, series }, fund, prof] = await Promise.all([fetchLive(tk, exch), fetchFundamentals(tk, exch).catch(() => null),
                                                               fetchProfile(tk, exch).catch(() => null)]);
      const PT = Channel.build(series, { symbol: meta.symbol || tk, currency: meta.currency });
      if (!PT) throw new Error("Not enough price history for " + esc(tk) + " (needs at least 30 weeks).");
      if (my !== run) return false;   // another ticker was asked for meanwhile
      status(why ? `Showing Twelve Data.${because}` : "", why ? "warn" : undefined);
      chart = Channel.mount(host, PT, { ticker: meta.symbol || tk, exchange: exch || meta.exchange,
        side: Channel.fundamentalsPanel(fund || { message: "EPS, dividends and cash flow could not be loaded." }, PT, meta.currency),
        // "Include dividends": fetched only when ticked, and only if the company pays dividends.
        loadDividends: fund && fund.pays_dividends === false ? undefined : async () => {
          const tr = await fetchLive(tk, exch, true);
          const b = Channel.build(tr.series);
          return b ? { weekly: b.weekly, ma200: b.ma200, fits: b.fits } : null;
        },
        about: prof || { message: "Company profile could not be loaded." }, aboutName: (prof && prof.name) || meta.symbol || tk,
        title: [meta.symbol || tk, meta.exchange].filter(Boolean).map(esc).join(" · "),
        note: `Live from Twelve Data: ${series.length} weekly closes, ${esc(series[0][0])} → ${esc(series[series.length - 1][0])}. Computed in the browser from weekly closes, so figures can differ slightly from the watchlist pages, which use daily closes.` });
      return true;
    } catch (e) {
      if (my !== run) return false;
      host.innerHTML = "";
      status(e.message + because, "warn");
      if (/API key/.test(e.message)) $("#keybox").open = true;
      return false;
    }
  }

  initTheme(() => { if (chart) chart.redraw(); });

  const params = new URLSearchParams(location.search);
  if (params.get("t")) show(params.get("t"), params.get("x"), params.get("y") || undefined); else input.focus();
})();
