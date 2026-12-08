/* Password screen. The page content stays hidden and the stock data is not loaded until the
   password matches the hash in assets/password.js (made by scripts/set_password.py).
   This is a privacy screen, not security: the data files themselves are still public. */
(function () {
  "use strict";
  const me = document.currentScript;
  const scripts = (me.dataset.scripts || "").split(/\s+/).filter(Boolean);
  const KEY = "garp-unlock";
  const cfg = window.GARP_PASS;

  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
  async function derive(pw) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(cfg.salt), iterations: cfg.iterations }, key, 256);
    return hex(bits);
  }
  const remembered = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };

  // Which portfolio this page shows: <body data-portfolio="dx">, else ?p=dx in the URL, else the first one.
  function currentPortfolio() {
    const ids = ((window.GARP_INDEX || {}).portfolios || []).map((p) => p.id);
    const want = (document.body.dataset.portfolio || new URLSearchParams(location.search).get("p") || "").toLowerCase();
    return ids.includes(want) ? want : ids[0] || want;
  }
  // Script list tokens, expanded when reached (after data/portfolios.js has loaded):
  //   data/{p}.js -> the current portfolio's data;  data/{all}.js -> every portfolio's data.
  function expand(src) {
    if (src.includes("{all}")) return ((window.GARP_INDEX || {}).portfolios || []).map((p) => src.replace("{all}", p.id));
    if (src.includes("{p}")) return [src.replace("{p}", currentPortfolio())];
    return [src];
  }
  // Version tag: changes every hour, so a new version of a data file or page script is picked up
  // within the hour instead of staying in the browser's cache. Libraries (assets/lib) never change.
  const STAMP = Math.floor(Date.now() / 3600000);
  const tagged = (src) => /\/lib\//.test(src) ? src : src + (src.includes("?") ? "&" : "?") + "v=" + STAMP;
  const loadOne = (src) => new Promise((ok, fail) => {
    const s = document.createElement("script"); s.src = tagged(src); s.onload = ok; s.onerror = fail; document.body.appendChild(s);
  });

  function loadApp() {
    if (me.dataset.title) document.title = me.dataset.title;
    document.body.classList.remove("locked");
    const g = document.getElementById("gate"); if (g) g.remove();
    // Load the data and page scripts one after another, in order.
    scripts.reduce((p, src) => p.then(() => expand(src).reduce((q, s) => q.then(() => loadOne(s)), Promise.resolve())), Promise.resolve())
      .then(addLockButton)
      .catch((e) => {
        // A file failed to download (network hiccup, missing data file): say so instead of a blank page.
        const file = e && e.target && e.target.getAttribute ? e.target.getAttribute("src") : "a file";
        const m = document.querySelector("main") || document.body;
        m.insertAdjacentHTML("afterbegin", `<div class="banner warn" style="margin:16px 0">Couldn't load ${file}. <a href="javascript:location.reload()">Reload the page</a>.</div>`);
        addLockButton();
      });
  }

  function addLockButton() {
    const meta = document.querySelector(".meta");
    if (!meta || document.getElementById("lock")) return;
    const b = document.createElement("button");
    b.id = "lock"; b.type = "button"; b.className = "iconbtn"; b.title = "Lock: forget the password on this device"; b.textContent = "🔒";
    b.addEventListener("click", () => { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); });
    meta.appendChild(b);
  }

  function showGate(msg) {
    const g = document.createElement("div");
    g.id = "gate";
    // Deliberately bare: nothing on this screen says what the site is.
    g.innerHTML = `<form class="gate-card" autocomplete="on">
        ${msg ? `<p class="muted small">${msg}</p>` : ""}
        <input id="gate-pw" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password" ${cfg ? "" : "disabled"}>
        <button type="submit" ${cfg ? "" : "disabled"}>OK</button>
        <p id="gate-err" class="gate-err" role="alert"></p>
      </form>`;
    document.body.appendChild(g);
    const pw = g.querySelector("#gate-pw");
    if (cfg) pw.focus();
    g.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!cfg) return;
      const btn = g.querySelector("button"); btn.disabled = true;
      const h = await derive(pw.value);
      btn.disabled = false;
      if (h === cfg.hash) {
        try { localStorage.setItem(KEY, h); } catch (err) {}   // stays unlocked until 🔒 is pressed
        loadApp();
      } else {
        g.querySelector("#gate-err").textContent = "Wrong password";
        pw.select();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!cfg) return showGate("No password set.");
    if (!(window.crypto && crypto.subtle)) return showGate("Unavailable in this browser.");
    if (remembered() === cfg.hash) loadApp(); else showGate();
  });
})();
