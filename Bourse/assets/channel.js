/* Regression channel graph: price on a log scale, least-squares line through log(price),
   bands at ±1σ and ±2σ of the residuals, and a moving average. Shared by stock.html and channel.html.
   For watchlist names the numbers come precomputed from scripts/update_data.py (daily closes);
   build() computes the same thing in the browser from weekly closes for any other ticker. */
window.GARP.Channel = (function () {
  "use strict";
  const { esc, fx, spct, cssVar, showTip, hideTip, el, text } = window.GARP;
  const PERIOD_YEARS = { max: null, "10y": 10, "5y": 5, "3y": 3 };
  const toT = (s) => Date.parse(s + "T00:00:00Z");
  const YEAR_MS = 365.25 * 864e5;
  let uid = 0;

  const priceFmt = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toPrecision(2));
  function logTicks(lo, hi) {
    // 1-2-3-5 steps per decade; thin to 1-3, then 1 only, when the range spans many decades.
    for (const ms of [[1, 2, 3, 5], [1, 3], [1]]) {
      const out = [];
      for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++)
        ms.forEach((m) => { const v = m * Math.pow(10, p); if (v >= lo && v <= hi) out.push(v); });
      if (out.length <= 9) return out;
    }
    return [];
  }
  function zone(z) {
    if (z == null) return null;
    if (z >= 2) return "Far above trend (beyond +2σ)";
    if (z >= 1) return "Well above trend (+1σ to +2σ)";
    if (z >= 0) return "Slightly above trend (0 to +1σ)";
    if (z >= -1) return "Slightly below trend (0 to -1σ)";
    if (z >= -2) return "Well below trend (-1σ to -2σ)";
    return "Far below trend (beyond -2σ)";
  }

  // ---------- computation (same method as price_regression() in update_data.py) ----------
  function fit(series) {
    const t0 = toT(series[0][0]);
    const xs = series.map(([d]) => (toT(d) - t0) / YEAR_MS), ys = series.map(([, c]) => Math.log(c));
    const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); }
    const b = sxy / sxx, a = my - b * mx;
    let ss = 0; for (let i = 0; i < n; i++) ss += (ys[i] - (a + b * xs[i])) ** 2;
    const sigma = Math.sqrt(ss / (n - 2)), fitEnd = a + b * xs[n - 1];
    const z = sigma ? (ys[n - 1] - fitEnd) / sigma : null;
    const levels = {}; [-2, -1, 0, 1, 2].forEach((k) => (levels[k] = Math.exp(fitEnd + k * sigma)));
    return { start: series[0][0], end: series[n - 1][0], years: xs[n - 1], n, a, b, sigma,
             trend_cagr: Math.exp(b) - 1, sigma_pct: Math.exp(sigma) - 1, z, zone: zone(z), levels, last_close: series[n - 1][1] };
  }

  /** series: [[YYYY-MM-DD, close], ...] ascending weekly closes. Returns the same shape as price_trend in data/<portfolio>.json. */
  function build(series, extra) {
    series = series.filter(([, c]) => c > 0);
    if (series.length < 30) return null;
    const ma = [], W = 40;           // 40 weeks ≈ 200 trading days
    let sum = 0;
    series.forEach(([d, c], i) => { sum += c; if (i >= W) sum -= series[i - W][1]; if (i >= W - 1) ma.push([d, sum / W]); });
    const tEnd = toT(series[series.length - 1][0]), fits = {};
    for (const [key, yrs] of Object.entries(PERIOD_YEARS)) {
      let s = series;
      if (yrs) {
        const cutoff = tEnd - yrs * YEAR_MS;
        if (toT(series[0][0]) > cutoff + 60 * 864e5) continue;   // not enough history for this period
        s = series.filter(([d]) => toT(d) >= cutoff);
      }
      if (s.length >= 26) fits[key] = fit(s);
    }
    const hist = (tEnd - toT(series[0][0])) / YEAR_MS;
    return Object.assign({ weekly: series, ma200: ma, ma_label: "40-week moving average (≈200-day)",
                           fits, history_years: Math.round(hist * 10) / 10 }, extra || {});
  }

  // ---------- market seasonality (index paths from data/mtt.js, built by scripts/build_mtt.py) ----------
  // The index of the market where the listing trades. In order: the Yahoo exchange code saved by
  // update_data.py / lookup.py ({code, name}), the Twelve Data exchange name (a string), then the
  // Yahoo suffix (MC.PA). Nasdaq → Nasdaq Composite; NYSE and other US venues (OTC included) → S&P 500;
  // markets without an index in the data → MSCI World. Returns {key, where, other?}.
  const YAHOO_MKT = { NMS: "IXIC", NGM: "IXIC", NCM: "IXIC", NAS: "IXIC", NYQ: "GSPC", NYS: "GSPC", ASE: "GSPC", PCX: "GSPC", BTS: "GSPC",
                      PNK: "GSPC", OQB: "GSPC", OQX: "GSPC", OEM: "GSPC", PAR: "FCHI", GER: "GDAXI", FRA: "GDAXI", STU: "GDAXI", MUN: "GDAXI",
                      BER: "GDAXI", DUS: "GDAXI", HAM: "GDAXI", JPX: "N225", TYO: "N225", OSA: "N225", HKG: "HSI" };
  const SUFFIX_MKT = { PA: "FCHI", DE: "GDAXI", F: "GDAXI", BE: "GDAXI", MU: "GDAXI", SG: "GDAXI", DU: "GDAXI", HM: "GDAXI", T: "N225", HK: "HSI" };
  function homeMarket(sym, exch) {
    const s = String(sym || "").toUpperCase();
    if (exch && typeof exch === "object" && exch.code === "CCC") return { key: "WORLD", where: "crypto", other: "crypto" };
    if (exch && typeof exch === "object" && exch.code) {
      const where = exch.name || exch.code, k = YAHOO_MKT[String(exch.code).toUpperCase()];
      return k ? { key: k, where } : { key: "WORLD", where, other: where };
    }
    const x = String(exch || "").toUpperCase();
    if (x) {
      if (/NASDAQ|XNAS/.test(x)) return { key: "IXIC", where: exch };
      if (/NYSE|AMEX|OTC|CBOE|BATS|ARCA|XNYS/.test(x)) return { key: "GSPC", where: exch };
      if (/EURONEXT|XPAR|PARIS/.test(x)) return { key: "FCHI", where: exch };
      if (/XETR|XETRA|FSX|XFRA|FRANKFURT|GER/.test(x)) return { key: "GDAXI", where: exch };
      if (/^TSE$|XTKS|TOKYO|JPX/.test(x)) return { key: "N225", where: exch };
      if (/HKEX|XHKG|HONG KONG/.test(x)) return { key: "HSI", where: exch };
      return { key: "WORLD", where: exch, other: exch };
    }
    if (/-USD$/.test(s)) return { key: "WORLD", where: "crypto", other: "crypto" };
    const m = s.match(/\.([A-Z]{1,3})$/);
    if (!m) return { key: "GSPC", where: "a US exchange" };
    return SUFFIX_MKT[m[1]] ? { key: SUFFIX_MKT[m[1]], where: "." + m[1] } : { key: "WORLD", where: "." + m[1], other: "." + m[1] };
  }
  let mttLoad = null;
  function loadMTT() {
    if (window.MTT) return Promise.resolve(window.MTT);
    if (!mttLoad) mttLoad = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "data/mtt.js?v=" + Math.floor(Date.now() / 3600000);
      s.onload = () => (window.MTT ? ok(window.MTT) : fail(new Error("no data")));
      s.onerror = () => { mttLoad = null; fail(new Error("download failed")); };
      document.body.appendChild(s);
    });
    return mttLoad;
  }
  // Calendar day 0..364 of a UTC time (29 Feb counts as 28 Feb, as in the stored paths).
  function dayOfYear(t) {
    const d = new Date(t), y = d.getUTCFullYear();
    let k = Math.round((Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, 0, 1)) / 864e5);
    if (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) && k >= 59) k -= 1;
    return Math.min(364, k);
  }
  function pathAt(s, p, d) {
    const x = s.x;
    if (d <= x[0]) return p[0];
    let lo = 0, hi = x.length - 1;
    if (d >= x[hi]) return p[hi];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (x[mid] <= d) lo = mid; else hi = mid; }
    return p[lo] + ((p[hi] - p[lo]) * (d - x[lo])) / (x[hi] - x[lo]);
  }
  const SEAS_K = []; for (let k = 0; k <= 365; k += 5) SEAS_K.push(k);
  /** Average path of the index over the 12 months starting on calendar day d0, at 1 on that day.
      Uses the last `nYears` complete windows (0 = all). Returns {avg:[ratio per SEAS_K], y0, y1, n}. */
  function seasonPath(s, d0, nYears) {
    const wins = [];
    for (let i = 0; i < s.paths.length; i++) {
      const P = s.paths[i], Q = d0 ? s.paths[i + 1] : P;
      if (!P || !Q) continue;
      const base = pathAt(s, P, d0), end = P[P.length - 1];
      wins.push({ y: s.first_year + i, w: SEAS_K.map((k) => { const d = d0 + k; return d <= 364 ? pathAt(s, P, d) / base : (end / base) * (pathAt(s, Q, d - 365) / 100); }) });
    }
    const use = nYears ? wins.slice(-nYears) : wins;
    if (!use.length) return null;
    return { avg: SEAS_K.map((_, j) => use.reduce((t, x) => t + x.w[j], 0) / use.length),
             y0: use[0].y, y1: use[use.length - 1].y, n: use.length };
  }

  // The index level through time, rebuilt from the yearly paths (each at 100 on the previous year's
  // last close): [[time, level], ...] ascending, at 100 before the first year. Cached per index.
  const levelCache = new Map();
  function indexLevels(s) {
    if (levelCache.has(s)) return levelCache.get(s);
    const out = [];
    let L = 100;
    s.paths.forEach((P, i) => {
      const y = s.first_year + i, t0 = Date.UTC(y, 0, 1);
      if (!P) return;
      s.x.forEach((d, j) => out.push([t0 + d * 864e5, (L * P[j]) / 100]));
      L = (L * P[P.length - 1]) / 100;
    });
    if (s.current) {
      const t0 = Date.UTC(s.current.year, 0, 1);
      s.current.path.forEach((v, d) => out.push([t0 + d * 864e5, (L * v) / 100]));
    }
    levelCache.set(s, out);
    return out;
  }
  // Level at time t by linear interpolation; null outside the series.
  function levelAt(series, t) {
    if (!series.length || t < series[0][0] - 7 * 864e5 || t > series[series.length - 1][0] + 10 * 864e5) return null;
    let lo = 0, hi = series.length - 1;
    if (t <= series[0][0]) return series[0][1];
    if (t >= series[hi][0]) return series[hi][1];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (series[mid][0] <= t) lo = mid; else hi = mid; }
    return series[lo][1] + ((series[hi][1] - series[lo][1]) * (t - series[lo][0])) / (series[hi][0] - series[lo][0]);
  }
  // The average calendar year (from 1 January) repeated year after year: a cumulative factor at
  // time t, i.e. G^(years since y0) × the average path at that calendar day, G = average yearly gain.
  function repeatedSeason(sp, y0) {
    const G = sp.avg[sp.avg.length - 1];
    return (t) => {
      const d = dayOfYear(t), y = new Date(t).getUTCFullYear();
      const j = Math.min(SEAS_K.length - 2, Math.floor(d / 5));
      const a = sp.avg[j] + ((sp.avg[j + 1] - sp.avg[j]) * (d - SEAS_K[j])) / 5;
      return Math.pow(G, y - y0) * a;
    };
  }

  // ---------- rendering ----------
  /** Renders the whole card into `host`. opts: {currency, ticker, note}. Returns {redraw}. */
  function mount(host, PT, opts) {
    opts = opts || {};
    const id = "ch" + ++uid;
    if (!PT || !PT.fits || !PT.fits.max) {
      host.innerHTML = `<section class="card"><h2>Regression channel</h2><p class="muted">No price history available.</p></section>` +
        (opts.about !== undefined ? aboutCard(opts.about, opts.aboutName) : "");
      bindAbout(host);
      return { redraw() {} };
    }
    // The series in use: PT itself (dividends not reinvested) or its with-dividends version.
    // D = {weekly, ma200, fits}. WK/N follow D.
    let D = PT, WK = PT.weekly, N = WK.length, MIN_GAP = Math.min(26, N - 1);   // at least ~6 months selected
    // i0/i1: first/last weekly point of the selected period. preset: which button produced it (if any).
    const state = { i0: 0, i1: N - 1, preset: "max", sync: true, divs: false };
    const canDivs = !!(PT.with_dividends || opts.loadDividends);
    const TC = PT.currency || opts.currency || "";
    const dfmt = (s) => new Date(toT(s)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    const btns = Object.keys(PERIOD_YEARS).filter((k) => k === "max" || PT.fits[k])
      .map((k) => `<button type="button" class="seg${k === state.preset ? " on" : ""}" data-p="${k}">${k === "max" ? "All (" + PT.history_years + "y)" : k}</button>`).join("");
    host.innerHTML = `<section class="card">
      <div class="detail-head"><div><h2>Regression channel${opts.title ? " · " + esc(opts.title) : ""} <span class="muted small">log scale · regression line with ±1σ and ±2σ bands · <span class="pbasis">price without dividends</span></span></h2></div>
        <div class="controls"><span class="segs">${btns}</span>
          <label class="small divs-lbl" title="${canDivs ? "Total return: dividends reinvested in the stock" : "This stock paid no dividends over its history"}"><input type="checkbox" class="divs-cb" ${canDivs ? "" : "disabled"}> Include dividends</label></div></div>
      <div class="trend-wrap">
        <div><div class="chart plot"></div>
          <p class="legend-line small muted"><span class="sw price"></span><span class="wlabel">Weekly close</span> <span class="sw ma"></span>${esc(PT.ma_label || "200-day moving average")} <span class="sw trend"></span>Regression line <span class="sw sigma"></span>±1σ / ±2σ<span class="seas-leg" data-k="idx" hidden> <span class="sw idx"></span><span class="idx-name">Index</span></span><span class="seas-leg" data-k="rep" hidden> <span class="sw seas"></span>Index seasonality</span><span class="seas-leg" data-k="fwd" hidden> <span class="sw seas"></span>Next 12 months</span></p>
          <div class="chstrip" ${opts.side ? "" : "hidden"}></div>
          <div class="period">
            <div class="small">Period: <b class="plabel"></b> <span class="muted pyears"></span></div>
            <div class="range" aria-label="Select the period">
              <div class="rtrack"><div class="rfill"></div></div>
              <input type="range" class="r0" min="0" max="${N - 1}" step="1" value="0" aria-label="Start of period">
              <input type="range" class="r1" min="0" max="${N - 1}" step="1" value="${N - 1}" aria-label="End of period">
            </div>
            <div class="rends small muted"><span>${esc(dfmt(WK[0][0]))}</span><span>${esc(dfmt(WK[N - 1][0]))}</span></div>
            <label class="small"><input type="checkbox" class="sync" checked> Fit the line on the selected period</label>
            <div class="seas-row small">
              <label title="The index's real history over the period shown, rescaled to start at the stock's price"><input type="checkbox" class="seas-cb" data-k="idx"> Index price from the start of the graph</label>
              <label title="The index's average calendar year, repeated year after year from the start of the graph, starting at the stock's price"><input type="checkbox" class="seas-cb" data-k="rep"> Index seasonality from the start of the graph</label>
              <label title="The index's average calendar path for the 12 months after the end of the period, from that close"><input type="checkbox" class="seas-cb" data-k="fwd"> Index seasonality for the next 12 months</label></div>
            <div class="seas-opts small" hidden>Index <select class="seas-mkt" aria-label="Market index"></select>
              seasonality averaged over <select class="seas-yrs" aria-label="Years averaged"><option value="0">all years</option><option value="30">the last 30 years</option><option value="20">the last 20 years</option><option value="10">the last 10 years</option></select></div>
            <p class="seas-cap small muted" hidden></p>
          </div></div>
        <div class="stats"></div>
      </div>
      ${opts.note ? `<p class="muted small">${opts.note}</p>` : ""}
      <p class="muted small">How to read it: the line is a least-squares fit of log(price) against time, so it shows the long-run compound trend. The bands sit 1 and 2 standard deviations of the residuals above and below it; about 95% of past closes sit inside ±2σ. A price near −2σ is cheap against its own history, near +2σ expensive. Like the Quotient, this is a screen, not a verdict: a broken business can break its trend.</p>
    </section>
    ${opts.about !== undefined ? aboutCard(opts.about, opts.aboutName) : ""}`;
    bindAbout(host);
    const plot = host.querySelector(".plot"), stats = host.querySelector(".stats"), strip = host.querySelector(".chstrip");
    // opts.side: HTML for the right-hand panel (EPS, dividends, cash flow). The graph's own readings
    // then move to one line under the graph.
    if (opts.side) stats.innerHTML = opts.side;
    const r0 = host.querySelector(".r0"), r1 = host.querySelector(".r1"), fill = host.querySelector(".rfill");
    function syncControls() {
      r0.value = state.i0; r1.value = state.i1;
      const pc = (i) => (N > 1 ? (i / (N - 1)) * 100 : 0);
      fill.style.left = pc(state.i0) + "%"; fill.style.width = (pc(state.i1) - pc(state.i0)) + "%";
      host.querySelector(".plabel").textContent = dfmt(WK[state.i0][0]) + " – " + dfmt(WK[state.i1][0]);
      host.querySelector(".pyears").textContent = "(" + ((toT(WK[state.i1][0]) - toT(WK[state.i0][0])) / YEAR_MS).toFixed(1) + " years)";
      host.querySelectorAll(".seg").forEach((x) => x.classList.toggle("on", x.dataset.p === state.preset));
    }
    host.querySelectorAll(".seg").forEach((b) => b.addEventListener("click", () => {
      const yrs = PERIOD_YEARS[b.dataset.p];
      const cutoff = toT(WK[N - 1][0]) - (yrs || 0) * YEAR_MS;
      state.i0 = yrs ? Math.max(0, WK.findIndex(([d]) => toT(d) >= cutoff)) : 0;
      state.i1 = N - 1; state.preset = b.dataset.p;
      syncControls(); draw();
    }));
    // Two overlapping range inputs form one slider; the handles can't cross or come closer than MIN_GAP weeks.
    r0.addEventListener("input", () => { state.i0 = Math.min(+r0.value, state.i1 - MIN_GAP); state.preset = null; syncControls(); draw(); });
    r1.addEventListener("input", () => { state.i1 = Math.max(+r1.value, state.i0 + MIN_GAP); state.preset = null; syncControls(); draw(); });
    host.querySelector(".sync").addEventListener("change", (e) => { state.sync = e.target.checked; draw(); });

    // Include dividends: switch to the total-return series, keeping the selected dates.
    const divsCb = host.querySelector(".divs-cb");
    divsCb.addEventListener("change", async () => {
      let next = PT;
      if (divsCb.checked) {
        next = PT.with_dividends;
        if (!next && opts.loadDividends) {
          divsCb.disabled = true; host.querySelector(".pbasis").textContent = "loading dividend-adjusted prices…";
          try { next = PT.with_dividends = await opts.loadDividends(); } catch (e) { next = null; }
          divsCb.disabled = false;
        }
        if (!next || !next.fits || !next.fits.max) {
          divsCb.checked = false; host.querySelector(".pbasis").textContent = "price without dividends (dividend-adjusted prices unavailable)";
          return;
        }
      }
      const d0 = toT(WK[state.i0][0]), d1 = toT(WK[state.i1][0]);
      D = next; WK = D.weekly; N = WK.length; MIN_GAP = Math.min(26, N - 1); state.divs = divsCb.checked;
      const near = (t) => WK.reduce((b, p, i) => (Math.abs(toT(p[0]) - t) < Math.abs(toT(WK[b][0]) - t) ? i : b), 0);
      state.i0 = near(d0); state.i1 = near(d1);
      if (state.i1 - state.i0 < MIN_GAP) { state.i0 = 0; state.i1 = N - 1; state.preset = "max"; }
      r0.max = r1.max = String(N - 1);
      host.querySelector(".pbasis").textContent = state.divs ? "dividends reinvested (total return)" : "price without dividends";
      host.querySelector(".wlabel").textContent = state.divs ? "Weekly close, dividends reinvested" : "Weekly close";
      syncControls(); draw();
    });

    // Market index lines (data/mtt.js), each with its own checkbox, remembered between visits:
    //   idx: the index's real history over the period shown, at the stock's price on the first date;
    //   rep: the index's average calendar year repeated from the first date, at the same price;
    //   fwd: the average calendar path over the 12 months after the period end, from that close.
    // The index defaults to the market where the stock trades.
    const home = homeMarket(PT.symbol || opts.ticker, opts.exchange || PT.exchange);
    const LS = { idx: "garpSeasIdx", rep: "garpSeasRep", fwd: "garpSeas" };
    const seas = { idx: false, rep: false, fwd: false, key: home.key, years: 0 };
    try { for (const k in LS) seas[k] = localStorage.getItem(LS[k]) === "1"; seas.years = +(localStorage.getItem("garpSeasYears") || 0); } catch (e) {}
    const seasCbs = host.querySelectorAll(".seas-cb"), seasOpts = host.querySelector(".seas-opts"), seasCap = host.querySelector(".seas-cap");
    const seasMkt = host.querySelector(".seas-mkt"), seasYrs = host.querySelector(".seas-yrs");
    seasYrs.value = String(seas.years);
    const anyOn = () => seas.idx || seas.rep || seas.fwd;
    function seasOn() {
      seasCbs.forEach((c) => (c.checked = seas[c.dataset.k]));
      host.querySelectorAll(".seas-leg").forEach((l) => (l.hidden = !seas[l.dataset.k]));
      seasOpts.hidden = seasCap.hidden = !anyOn();
      if (!anyOn()) { draw(); return; }
      if (window.MTT) { fillMkts(); draw(); return; }
      seasCap.textContent = "Loading the index seasonality…";
      loadMTT().then(() => { fillMkts(); draw(); })
        .catch(() => { seasCap.textContent = "The index seasonality data could not be loaded."; });
    }
    function fillMkts() {
      if (seasMkt.options.length) return;
      const S = window.MTT.seasonality || {};
      if (!S[seas.key]) seas.key = S.GSPC ? "GSPC" : Object.keys(S)[0];
      seasMkt.innerHTML = Object.keys(S).map((k) => `<option value="${esc(k)}"${k === seas.key ? " selected" : ""}>${esc(S[k].label || k)}${k === home.key && !home.other ? " (where it trades)" : ""}</option>`).join("");
    }
    seasCbs.forEach((c) => c.addEventListener("change", () => {
      seas[c.dataset.k] = c.checked;
      try { localStorage.setItem(LS[c.dataset.k], c.checked ? "1" : "0"); } catch (e) {}
      seasOn();
    }));
    seasMkt.addEventListener("change", () => { seas.key = seasMkt.value; draw(); });
    seasYrs.addEventListener("change", () => { seas.years = +seasYrs.value; try { localStorage.setItem("garpSeasYears", String(seas.years)); } catch (e) {} draw(); });
    const curIndex = () => (window.MTT && (window.MTT.seasonality || {})[seas.key]) || null;
    // 12 months after the period end, from that close; null when off / not loaded.
    function seasProjection(tEnd, endClose) {
      const s = seas.fwd && curIndex();
      if (!s) return null;
      const sp = seasonPath(s, dayOfYear(tEnd), seas.years);
      if (!sp) return null;
      return Object.assign(sp, { label: s.label || seas.key, pts: SEAS_K.map((k, j) => [tEnd + k * 864e5, endClose * sp.avg[j]]) });
    }
    // The index's real level at each weekly date of the period, at the stock's close on the first date
    // the index covers. {pts, from, chg} or null.
    function indexLine(pts) {
      const s = seas.idx && curIndex();
      if (!s) return null;
      const L = indexLevels(s);
      const first = pts.findIndex(([d]) => levelAt(L, toT(d)) != null);
      if (first < 0) return null;
      const base = levelAt(L, toT(pts[first][0])), p0 = pts[first][1];
      const out = pts.slice(first).map(([d]) => { const v = levelAt(L, toT(d)); return v == null ? null : [toT(d), (p0 * v) / base]; }).filter(Boolean);
      return out.length > 1 ? { pts: out, from: pts[first][0], label: s.label || seas.key,
        chg: out[out.length - 1][1] / p0 - 1, stock: pts[pts.length - 1][1] / p0 - 1 } : null;
    }
    // The average calendar year repeated from the first date, at the stock's first close.
    function repeatedLine(pts) {
      const s = seas.rep && curIndex();
      if (!s) return null;
      const sp = seasonPath(s, 0, seas.years);
      if (!sp) return null;
      const t0 = toT(pts[0][0]), f = repeatedSeason(sp, new Date(t0).getUTCFullYear()), c0 = f(t0);
      return Object.assign(sp, { label: s.label || seas.key, gain: sp.avg[sp.avg.length - 1] - 1,
        pts: pts.map(([d]) => [toT(d), (pts[0][1] * f(toT(d))) / c0]) });
    }

    // The line in use: the precomputed fit when the period matches one (daily closes for watchlist
    // names), otherwise a fit on the selected weekly closes. Unsynced: always the full-history fit.
    function currentFit() {
      if (!state.sync) return D.fits.max;
      const full = state.i0 === 0 && state.i1 === N - 1;
      if (full) return D.fits.max;
      if (state.preset && state.i1 === N - 1 && D.fits[state.preset]) return D.fits[state.preset];
      return fit(WK.slice(state.i0, state.i1 + 1));
    }

    function draw() {
      plot.innerHTML = "";
      const f = currentFit();
      const tStart = toT(WK[state.i0][0]), tEnd = toT(WK[state.i1][0]);
      const pts = WK.slice(state.i0, state.i1 + 1);
      const ma = (D.ma200 || []).filter(([d]) => { const t = toT(d); return t >= tStart && t <= tEnd; });
      const fitT0 = toT(f.start);
      const lineAt = (t, k) => Math.exp(f.a + f.b * ((t - fitT0) / YEAR_MS) + k * f.sigma);
      const lineFrom = Math.max(tStart, fitT0);
      // Readings at the end of the selected period (today, unless the end handle was moved).
      const endClose = pts[pts.length - 1][1];
      const zEnd = (Math.log(endClose) - Math.log(lineAt(tEnd, 0))) / f.sigma;
      const levels = {}; [-2, -1, 0, 1, 2].forEach((k) => (levels[k] = lineAt(tEnd, k)));
      const atLatest = state.i1 === N - 1;
      const proj = seasProjection(tEnd, endClose);
      const tAxis = proj ? proj.pts[proj.pts.length - 1][0] : tEnd;   // the x axis runs 12 months further with the forward path on
      const idxL = indexLine(pts), repL = repeatedLine(pts);

      const W = 760, H = 380, m = { l: 52, r: 64, t: 14, b: 34 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const vals = pts.map((p) => p[1]).concat([-2, 2].flatMap((k) => [lineAt(lineFrom, k), lineAt(tEnd, k)]),
        ...[proj, idxL, repL].filter(Boolean).map((o) => o.pts.map((p) => p[1])));
      const vMin = Math.min(...vals) * 0.85, vMax = Math.max(...vals) * 1.15;
      const X = (t) => m.l + ((t - tStart) / (tAxis - tStart)) * iw;
      const Y = (v) => m.t + ih - ((Math.log(v) - Math.log(vMin)) / (Math.log(vMax) - Math.log(vMin))) * ih;
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Price on a log scale with regression line and ±1σ / ±2σ bands" }, plot);

      logTicks(vMin, vMax).forEach((v) => {
        el("line", { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: "gridline" }, svg);
        text(svg, m.l - 6, Y(v) + 4, priceFmt(v), { "text-anchor": "end" });
      });
      const y0 = new Date(tStart).getUTCFullYear(), y1 = new Date(tAxis).getUTCFullYear();
      const every = Math.max(1, Math.ceil((y1 - y0) / 8));
      for (let y = y0 + 1; y <= y1; y++) {
        if ((y - y0 - 1) % every) continue;
        const t = Date.UTC(y, 0, 1);
        el("line", { x1: X(t), x2: X(t), y1: m.t + ih, y2: m.t + ih + 4, class: "axisline" }, svg);
        text(svg, X(t), m.t + ih + 17, String(y), { "text-anchor": "middle" });
      }
      el("line", { x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih, class: "axisline" }, svg);

      const clipId = id + "clip";
      el("rect", { x: m.l, y: m.t, width: iw, height: ih }, el("clipPath", { id: clipId }, el("defs", {}, svg)));
      const g = el("g", { "clip-path": `url(#${clipId})` }, svg);
      el("polygon", { points: [[lineFrom, -2], [tEnd, -2], [tEnd, 2], [lineFrom, 2]].map(([t, k]) => `${X(t)},${Y(lineAt(t, k))}`).join(" "), fill: cssVar("--band-trend") }, g);
      [-2, -1, 1, 2].forEach((k) => el("line", { x1: X(lineFrom), y1: Y(lineAt(lineFrom, k)), x2: X(tEnd), y2: Y(lineAt(tEnd, k)), class: "sigma" }, g));
      const path = (arr) => arr.map(([d, v], i) => `${i ? "L" : "M"}${X(toT(d)).toFixed(1)},${Y(v).toFixed(1)}`).join("");
      if (ma.length) el("path", { d: path(ma), class: "ma" }, g);
      el("path", { d: path(pts), class: "price" }, g);
      el("line", { x1: X(lineFrom), y1: Y(lineAt(lineFrom, 0)), x2: X(tEnd), y2: Y(lineAt(tEnd, 0)), class: "trend" }, g);
      const tpath = (arr) => arr.map(([t, v], i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join("");
      if (idxL) el("path", { d: tpath(idxL.pts), class: "idx" }, g);
      if (repL) el("path", { d: tpath(repL.pts), class: "seas" }, g);
      if (proj) {
        el("rect", { x: X(tEnd), y: m.t, width: X(tAxis) - X(tEnd), height: ih, class: "seas-zone" }, g);
        el("path", { d: proj.pts.map(([t, v], i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join(""), class: "seas" }, g);
        const pl = proj.pts[proj.pts.length - 1];
        text(svg, X(pl[0]) + 4, Y(pl[1]) + 4, priceFmt(pl[1]), { class: "seaslbl" });
      }

      // right-edge level labels, nudged apart so they never overlap
      const labels = [2, 1, 0, -1, -2].map((k) => ({ k, v: lineAt(tEnd, k), y: Y(lineAt(tEnd, k)) }));
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 13) labels[i].y = labels[i - 1].y + 13;
      labels.forEach((l) => {
        el("circle", { cx: X(tEnd), cy: Y(l.v), r: 2.5, fill: l.k === 0 ? cssVar("--trend") : cssVar("--muted") }, svg);
        text(svg, X(tEnd) + 6, l.y + 4, priceFmt(l.v), { class: l.k === 0 ? "lbl trendlbl" : "val" });
      });
      const last = pts[pts.length - 1];
      el("circle", { cx: X(toT(last[0])), cy: Y(last[1]), r: 4, fill: cssVar("--accent"), stroke: cssVar("--surface"), "stroke-width": 2 }, svg);

      // hover: date, price, trend, distance in σ
      const cross = el("line", { y1: m.t, y2: m.t + ih, class: "cross", visibility: "hidden" }, svg);
      const hit = el("rect", { x: m.l, y: m.t, width: iw, height: ih, class: "hit", style: "cursor:crosshair" }, svg);
      hit.addEventListener("mousemove", (e) => {
        const bb = svg.getBoundingClientRect();
        const t = tStart + ((e.clientX - bb.left) * (W / bb.width) - m.l) / iw * (tAxis - tStart);
        if (proj && t > tEnd) {
          let j = 0;
          for (let i = 1; i < proj.pts.length; i++) if (Math.abs(proj.pts[i][0] - t) < Math.abs(proj.pts[j][0] - t)) j = i;
          const [tp, vp] = proj.pts[j];
          cross.setAttribute("x1", X(tp)); cross.setAttribute("x2", X(tp)); cross.setAttribute("visibility", "visible");
          showTip(e, `<b>${esc(dfmt(new Date(tp).toISOString().slice(0, 10)))}</b>${esc(proj.label)} seasonality: ${spct(proj.avg[j] - 1, 1)} since ${esc(dfmt(pts[pts.length - 1][0]))}<br>Applied to the close: ${priceFmt(vp)} ${esc(TC)}`);
          return;
        }
        let best = pts[0];
        for (const p of pts) if (Math.abs(toT(p[0]) - t) < Math.abs(toT(best[0]) - t)) best = p;
        const tt = toT(best[0]);
        cross.setAttribute("x1", X(tt)); cross.setAttribute("x2", X(tt)); cross.setAttribute("visibility", "visible");
        const onLine = tt >= fitT0;
        const z = onLine ? (Math.log(best[1]) - Math.log(lineAt(tt, 0))) / f.sigma : null;
        const near = (o) => { const p = o && o.pts.find(([t]) => t === tt); return p ? p[1] : null; };
        const iv = near(idxL), rv = near(repL);
        showTip(e, `<b>Week of ${esc(best[0])}</b>Close ${priceFmt(best[1])} ${esc(TC)}` +
          (onLine ? `<br>Trend ${priceFmt(lineAt(tt, 0))} · ${z >= 0 ? "+" : ""}${z.toFixed(2)}σ` : "") +
          (iv != null ? `<br>${esc(idxL.label)}: ${priceFmt(iv)}` : "") +
          (rv != null ? `<br>${esc(repL.label)} seasonality: ${priceFmt(rv)}` : ""));
      });
      hit.addEventListener("mouseleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); });

      if (anyOn() && window.MTT) {
        const s = curIndex(), name = esc((s && s.label) || seas.key), lines = [];
        host.querySelector(".idx-name").textContent = (s && s.label) || seas.key;
        const picked = seas.key === home.key && !home.other ? `Trades on ${esc(home.where)}: <b>${name}</b>.` : `<b>${name}</b>.`;
        lines.push(picked + (home.other && seas.key === "WORLD" ? ` No index for this market (${esc(home.other)}) in the data, so MSCI World is shown.` : ""));
        if (seas.idx) lines.push(idxL
          ? `<span class="sw idx"></span> Index price from ${esc(dfmt(idxL.from))}, at the stock's price that day: index <b>${spct(idxL.chg, 1)}</b>, stock <b>${spct(idxL.stock, 1)}</b> over the same weeks (prices without dividends).`
          : `Index price: no ${name} history for this period.`);
        if (seas.rep) lines.push(repL
          ? `<span class="sw seas"></span> Index seasonality from ${esc(dfmt(pts[0][0]))}: the average calendar year of ${repL.n} years (${repL.y0}–${repL.y1}) repeated, including its average gain of <b>${spct(repL.gain, 1)}</b> a year.`
          : `Index seasonality: no complete years to average.`);
        if (seas.fwd) {
          if (proj) {
            const at = (days) => spct(proj.avg[SEAS_K.indexOf(days)] - 1, 1);
            lines.push(`<span class="sw seas"></span> Next 12 months from the ${atLatest ? "last" : "period-end"} close (${esc(dfmt(pts[pts.length - 1][0]))}), average of ${proj.n} years: ` +
              `3 months <b>${at(90)}</b>, 6 months <b>${at(180)}</b>, 12 months <b>${at(365)}</b>.`);
          } else lines.push("Next 12 months: no complete years to average.");
        }
        lines.push("Seasonality is the market's typical calendar pattern, not a forecast for this stock.");
        seasCap.innerHTML = lines.join("<br>");
      }

      const rel = PT.history_years >= 20 ? "More than 20 years of history: the line is reliable."
        : PT.history_years >= 10 ? "10–20 years of history: usable, but less reliable than with 20+ years."
        : `Only ${PT.history_years} years of history: treat the line with caution (a young listing rarely has a stable trend).`;
      const fitYears = (toT(f.end) - toT(f.start)) / YEAR_MS;
      const fitNote = fitYears + 0.5 < PT.history_years ? `Line fitted on ${fitYears.toFixed(1)} years (${esc(f.start)} → ${esc(f.end)}).` : `Line fitted on the full history (${esc(f.start)} → ${esc(f.end)}).`;
      const when = atLatest ? "Last close" : `Close at the end of the period (${esc(pts[pts.length - 1][0])})`;
      if (opts.side) {
        strip.innerHTML = `<span><span class="muted">Trend</span> <b>${spct(f.trend_cagr, 1)}</b>/yr</span>
          <span><span class="muted">1σ</span> <b>±${(f.sigma_pct * 100).toFixed(0)}%</b></span>
          <span><span class="muted">Distance${atLatest ? "" : " at period end"}</span> <b>${zEnd >= 0 ? "+" : ""}${fx(zEnd, 2)}σ</b></span>
          <span class="zone ${zEnd >= 1 ? "hi" : zEnd <= -1 ? "lo" : ""}">${esc(zone(zEnd))}</span>
          <span class="muted small" title="${esc(fitNote + " " + rel)}">${when}: ${priceFmt(endClose)} ${esc(TC)} · trend line ${priceFmt(levels[0])}</span>`;
        return;
      }
      stats.innerHTML = `<dl class="kv">
          <dt>Trend growth per year</dt><dd>${spct(f.trend_cagr, 1)}</dd>
          <dt>Standard deviation (1σ)</dt><dd>±${(f.sigma_pct * 100).toFixed(1)}%</dd>
          <dt>Distance from the line${atLatest ? "" : " (end of period)"}</dt><dd><b>${zEnd >= 0 ? "+" : ""}${fx(zEnd, 2)}σ</b></dd>
        </dl>
        <p class="zone ${zEnd >= 1 ? "hi" : zEnd <= -1 ? "lo" : ""}">${esc(zone(zEnd))}</p>
        <table class="grid levels"><tbody>
          ${[2, 1, 0, -1, -2].map((k) => `<tr class="${k === 0 ? "total" : ""}"><td>${k === 0 ? "Trend line" : (k > 0 ? "+" : "−") + Math.abs(k) + "σ"}</td><td class="num">${priceFmt(levels[k])} ${esc(TC)}</td><td class="num muted">${spct(levels[k] / endClose - 1)}</td></tr>`).join("")}
        </tbody></table>
        <p class="muted small">${when}: ${priceFmt(endClose)} ${esc(TC)}${PT.symbol && PT.symbol !== opts.ticker ? ` (charted listing: ${esc(PT.symbol)})` : ""}. Percentages: move from that close to each level. ${fitNote} ${rel}</p>`;
    }
    syncControls();
    seasOn();
    return { redraw: draw };
  }

  // ---------- "About the company": business description under the graph ----------
  /** b: {summary, website, employees, city, country, source} or null. */
  function aboutCard(b, name) {
    const isNum = (x) => typeof x === "number" && isFinite(x);
    if (!b || !b.summary) {
      return `<section class="card about"><h2>About ${esc(name || "the company")}</h2>
        <p class="muted">${esc((b && b.message) || "No business description available.")}</p></section>`;
    }
    const site = b.website && /^https?:\/\//i.test(b.website) ? b.website : null;
    const facts = [
      [b.city, b.country].filter(Boolean).join(", "),
      isNum(b.employees) ? b.employees.toLocaleString("en-US") + " employees" : "",
      site ? `<a href="${esc(site)}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>` : "",
    ].filter(Boolean);
    const paras = String(b.summary).split(/\n+/).map((p) => p.trim()).filter(Boolean);
    return `<section class="card about"><h2>About ${esc(name || "the company")}</h2>
      ${facts.length ? `<p class="about-facts small">${facts.map((f) => (f.startsWith("<a") ? f : esc(f))).join(" · ")}</p>` : ""}
      <div class="about-text clamp">${paras.map((p) => `<p>${esc(p)}</p>`).join("")}</div>
      <button type="button" class="linkbtn about-more" hidden>Show more</button>
      <p class="muted small">Source: ${esc(b.source || "n/a")} (company profile).</p></section>`;
  }
  // Fold long descriptions to a few lines, with a Show more / Show less toggle.
  function bindAbout(root) {
    const txt = root.querySelector(".about-text"), btn = root.querySelector(".about-more");
    if (!txt || !btn) return;
    requestAnimationFrame(() => {
      if (txt.scrollHeight <= txt.clientHeight + 4) { txt.classList.remove("clamp"); return; }
      btn.hidden = false;
      btn.addEventListener("click", () => {
        const open = txt.classList.toggle("clamp") === false;
        btn.textContent = open ? "Show less" : "Show more";
      });
    });
  }

  // ---------- right-hand panel: EPS, dividends, cash flow ----------
  /** f: {currency, div_currency, source, pays_dividends, rows:[{fy,end,eps,dps,ocf,fcf}], ttm:{...}, errors?:{}}.
      Returns HTML. Newest year first, TTM on top. */
  function fundamentalsPanel(f) {
    if (!f || !(f.rows || []).length) {
      return `<h3 class="side-h">Per share & cash flow</h3><p class="muted small">${esc((f && f.message) || "No EPS, dividend or cash-flow data available.")}</p>`;
    }
    const { money } = window.GARP;
    const isNum = (x) => typeof x === "number" && isFinite(x);
    const eps = (x) => (isNum(x) ? `<span class="${x < 0 ? "negtext" : ""}">${x.toFixed(Math.abs(x) < 1 ? 2 : 2)}</span>` : '<span class="muted">n/a</span>');
    const dps = (x) => (isNum(x) && x > 0 ? x.toFixed(2) : '<span class="muted">–</span>');
    const cf = (x) => (isNum(x) ? `<span class="${x < 0 ? "negtext" : ""}">${money(x).replace(/^-?\$/, (m) => (m.startsWith("-") ? "-" : ""))}</span>` : '<span class="muted">n/a</span>');
    const pct = (x) => (isNum(x) ? `<span class="${x < 0 ? "negtext" : ""}">${(x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0)}%</span>` : '<span class="muted">n/a</span>');
    const rows = f.rows.slice().reverse();
    const t = f.ttm || {};
    const hasTtm = [t.eps, t.bvps, t.roe, t.ocf, t.fcf, t.fcf_ps].some(isNum) || (isNum(t.dps) && t.dps > 0);
    const cells = (r) => `<td class="num">${eps(r.eps)}</td><td class="num">${eps(r.bvps)}</td><td class="num">${pct(r.roe)}</td><td class="num">${dps(r.dps)}</td><td class="num">${cf(r.ocf)}</td><td class="num">${cf(r.fcf)}</td><td class="num">${eps(r.fcf_ps)}</td>`;
    const err = f.errors || {};
    const ccyNote = f.div_currency && f.div_currency !== f.currency
      ? `EPS, equity/share, FCF/share and cash flow in ${esc(f.currency)}, dividends in ${esc(f.div_currency)} (as paid on this listing). Per-share figures are per listed unit (per ADR for ADRs).`
      : `In ${esc(f.currency || "USD")}.`;
    return `<h3 class="side-h">Per share & cash flow</h3>
      <div class="table-wrap"><table class="grid fund"><thead><tr>
        <th>FY</th><th class="num">EPS</th><th class="num" title="Shareholders' equity (book value) per share at the period end">Equity/sh</th><th class="num" title="Return on equity = net income ÷ average shareholders' equity">ROE</th><th class="num">Dividend</th><th class="num" title="Operating cash flow">Op. CF</th><th class="num" title="Free cash flow = operating cash flow − capital expenditure">FCF</th><th class="num" title="Free cash flow per diluted share">FCF/sh</th>
      </tr></thead><tbody>
        ${hasTtm ? `<tr class="total"><td title="Trailing twelve months${t.bvps_end ? "; equity/share at " + esc(t.bvps_end) : ""}">TTM</td>${cells(t)}</tr>` : ""}
        ${rows.map((r) => `<tr><td title="Fiscal year ended ${esc(r.end)}">${esc(r.fy.replace("FY20", "FY"))}</td>${cells(r)}</tr>`).join("")}
      </tbody></table></div>
      <p class="muted small">Diluted EPS · Equity/sh = shareholders' equity per share at the period end (latest quarter on the TTM line) · ROE = net income to common shareholders ÷ average equity over the year (n/a when equity is negative) · dividends per share by ex-date · Op. CF = operating cash flow · FCF = free cash flow (after capex) · FCF/sh = FCF ÷ diluted average shares. ${ccyNote}
        ${f.pays_dividends === false ? "No dividends paid. " : ""}${f.share_note ? esc(f.share_note) + " " : ""}Source: ${esc(f.source || "n/a")}.${Object.keys(err).length ? " " + Object.values(err).map(esc).join(" ") : ""}</p>`;
  }

  return { build, mount, fit, fundamentalsPanel };
})();
