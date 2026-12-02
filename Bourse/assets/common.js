/* Shared helpers for all pages. No dependencies. */
window.GARP = (function () {
  "use strict";
  // Portfolios: data/portfolios.js sets GARP_INDEX; each data/<id>.js adds GARP_PORTFOLIOS[id].
  const INDEX = window.GARP_INDEX || { portfolios: [] };
  const LOADED = window.GARP_PORTFOLIOS || {};
  const ids = INDEX.portfolios.map((p) => p.id);
  const want = (document.body.dataset.portfolio || new URLSearchParams(location.search).get("p") || "").toLowerCase();
  const PID = ids.includes(want) ? want : (ids.find((i) => LOADED[i]) || null);   // this page's portfolio
  const DATA = (PID && LOADED[PID]) || { tickers: [] };
  const portfolioName = (id) => ((INDEX.portfolios.find((p) => p.id === id) || {}).name || (id || "").toUpperCase());
  // Every loaded portfolio's names, one record per ticker (for searches across portfolios).
  const ALL = [];
  Object.entries(LOADED).forEach(([id, d]) => (d.tickers || []).forEach((r) => {
    if (r.status !== "removed" && !ALL.some((x) => x.ticker === r.ticker)) ALL.push(Object.assign({ _pid: id }, r));
  }));
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";

  // ---------- formatting ----------
  const isNum = (x) => typeof x === "number" && isFinite(x);
  const fx = (x, d = 2) => (isNum(x) ? x.toFixed(d) : "n/a");
  const pct = (x, d = 1) => (isNum(x) ? (x * 100).toFixed(d) + "%" : "n/a");
  const spct = (x, d = 0) => (isNum(x) ? (x >= 0 ? "+" : "") + (x * 100).toFixed(d) + "%" : "n/a");
  const money = (x, ccy) => {
    if (!isNum(x)) return "n/a";
    const a = Math.abs(x);
    const s = a >= 1e12 ? (a / 1e12).toFixed(2) + "T" : a >= 1e9 ? (a / 1e9).toFixed(2) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a.toFixed(0);
    return (x < 0 ? "-" : "") + (ccy && ccy !== "USD" ? ccy + " " : "$") + s;
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tierName = { 1: "Caution", 2: "Good", 3: "Great", 4: "Extremely promising" };
  const badge = (t) => (t ? `<span class="tier-badge t${t}">T${t} ${tierName[t]}</span>` : "");
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const stockUrl = (tk, pid) => "stock.html?p=" + encodeURIComponent(pid || PID || "") + "&t=" + encodeURIComponent(tk);
  const portfolioUrl = (pid) => encodeURIComponent(pid || PID) + ".html";
  const fyLabel = (a) => a.fy || "FY" + String(a.end).slice(0, 4);

  // Compact chips for the last 5 fiscal years' YoY growth (oldest → newest).
  function yoyChips(r) {
    const ys = r.yoy_5y || [];
    if (!ys.length) return '<span class="muted">n/a</span>';
    return `<span class="chips">${ys.map((y) =>
      `<span class="chip ${y.yoy < 0 ? "neg" : "pos"}" title="${esc(y.fy)} (ended ${esc(y.end)}): ${spct(y.yoy, 1)}">${spct(y.yoy)}</span>`).join("")}</span>` +
      (ys.length < 5 ? `<span class="co">${ys.length} yr${ys.length > 1 ? "s" : ""} available</span>` : "");
  }

  // ---------- theme ----------
  function initTheme(onChange) {
    try {
      const saved = localStorage.getItem("garp-theme");
      if (saved) document.documentElement.dataset.theme = saved;
    } catch (e) {}
    $("#theme").addEventListener("click", () => {
      const dark = document.documentElement.dataset.theme
        ? document.documentElement.dataset.theme === "dark"
        : matchMedia("(prefers-color-scheme: dark)").matches;
      const next = dark ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("garp-theme", next); } catch (e) {}
      onChange();
    });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", onChange);
  }

  // ---------- clocks: New York and Paris, with exchange open/closed ----------
  // Regular sessions: NYSE 09:30–16:00 New York time, Euronext Paris 09:00–17:30 Paris time,
  // Monday to Friday. Public holidays and early closes are not checked.
  const CLOCKS = [
    { city: "New York", tz: "America/New_York", exch: "NYSE", open: 9 * 60 + 30, close: 16 * 60 },
    { city: "Paris", tz: "Europe/Paris", exch: "Euronext Paris", open: 9 * 60, close: 17 * 60 + 30 },
  ];
  function initClocks() {
    const host = $("#clocks");
    if (!host) return;
    const parts = (tz, d) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
      timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d).map((p) => [p.type, p.value]));
    function tick() {
      const now = new Date();
      host.innerHTML = CLOCKS.map((c) => {
        const p = parts(c.tz, now), mins = +p.hour * 60 + +p.minute;
        const open = !["Sat", "Sun"].includes(p.weekday) && mins >= c.open && mins < c.close;
        return `<span class="clock" title="${c.exch}: ${open ? "open" : "closed"} (regular session; holidays not checked)">
          <span class="dot ${open ? "open" : ""}"></span>${c.city} <b>${p.hour}:${p.minute}</b> <span class="muted">${p.weekday}</span></span>`;
      }).join("");
    }
    tick();
    setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000);  // on the minute
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initClocks); else initClocks();

  // ---------- tooltip ----------
  function showTip(evt, html) {
    const tip = $("#tip");
    tip.innerHTML = html; tip.hidden = false;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > innerHeight - 8) y = evt.clientY - h - pad;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => ($("#tip").hidden = true);

  // ---------- svg helpers ----------
  function el(name, attrs, parent) {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, s, attrs = {}) { const t = el("text", Object.assign({ x, y }, attrs), parent); t.textContent = s; return t; }
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function ticks(max, n = 4) { const out = []; for (let i = 0; i <= n; i++) out.push((max * i) / n); return out; }
  // rounded-top bar path anchored to baseline
  function barPath(x, y, w, h, r = 4) {
    if (h <= 0) return "";
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  // rounded-bottom bar hanging from baseline (negative values)
  function barPathDown(x, y, w, h, r = 4) {
    if (h <= 0) return "";
    r = Math.min(r, w / 2, h);
    return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
  }
  function hbarPath(x, y, w, h, r = 4) {
    if (w <= 0) return "";
    r = Math.min(r, h / 2, w);
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  }

  return { DATA, PID, INDEX, ALL, portfolioName, portfolioUrl, $, isNum, fx, pct, spct, money, esc, tierName, badge, cssVar, stockUrl, fyLabel, yoyChips,
           initTheme, showTip, hideTip, el, text, niceMax, ticks, barPath, barPathDown, hbarPath };
})();
