/* Add and remove watchlist stocks from the page.
   Changes are committed to config/portfolios/<portfolio>.json in the GitHub repository. The GitHub
   token is stored in the repository only in encrypted form (assets/github-token.js), locked with the
   site password: AES-256-GCM, key from PBKDF2-SHA256 with 600,000 rounds. Each save asks for the
   password, decrypts the token in memory for that request, and forgets it. The commit triggers the
   "Update data" workflow; the page reloads when the new data is published. */
window.GARP.Manage = (function () {
  "use strict";
  const { DATA, PID, portfolioName, $, esc } = window.GARP;
  const LOCAL_ENC = "garp-gh-encrypted";        // copy of the encrypted token until GitHub Pages publishes it
  const PENDING = "garp-pending-change-" + PID;
  const REPO_DIR = "Bourse/";                   // where this dashboard sits inside the GitHub repository
  const PATH = REPO_DIR + "config/portfolios/" + PID + ".json";   // the list of the portfolio this page shows
  const TOKEN_FILE = REPO_DIR + "assets/github-token.js";
  const PF = DATA.name || portfolioName(PID);
  const KDF_ROUNDS = 600000;

  // The old version kept a plain token in this browser: remove it.
  try { localStorage.removeItem("garp-github"); } catch (e) {}

  // ---------- encrypted token ----------
  function encrypted() {
    let local = null;
    try { local = JSON.parse(localStorage.getItem(LOCAL_ENC) || "null"); } catch (e) {}
    const pub = window.GARP_GH || null;
    if (pub && local) return (local.at || 0) > (pub.at || 0) ? local : pub;   // the newer one
    return pub || local;
  }
  function guessRepo() {
    // On GitHub Pages: https://<owner>.github.io/<repo>/
    const h = location.hostname;
    if (!h.endsWith(".github.io")) return { owner: "", repo: "" };
    const owner = h.split(".")[0];
    const seg = location.pathname.split("/").filter(Boolean)[0];
    return { owner, repo: seg && !seg.includes(".") ? seg : owner + ".github.io" };
  }

  const enc = new TextEncoder(), dec = new TextDecoder();
  const toB64 = (u8) => { let s = ""; u8.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
  const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

  async function pbkdf2(pw, salt, rounds, bits) {
    const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, key, bits);
  }
  // Same check as the password screen (assets/password.js).
  async function passwordOk(pw) {
    const p = window.GARP_PASS;
    if (!p) throw new Error("No site password is set (assets/password.js).");
    return hex(await pbkdf2(pw, unhex(p.salt), p.iterations, 256)) === p.hash;
  }
  async function aesKey(pw, salt, rounds) {
    const bits = await pbkdf2(pw, salt, rounds, 256);
    return crypto.subtle.importKey("raw", bits, "AES-GCM", false, ["encrypt", "decrypt"]);
  }
  async function lock(token, pw, where) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(pw, salt, KDF_ROUNDS), enc.encode(token));
    return { v: 1, owner: where.owner, repo: where.repo, branch: where.branch, kdf: "PBKDF2-SHA256", iterations: KDF_ROUNDS,
             salt: toB64(salt), iv: toB64(iv), ct: toB64(new Uint8Array(ct)), at: Date.now() };
  }
  async function unlock(pw) {
    const e = encrypted();
    if (!e) throw new Error("Saving isn't set up yet: open “Set up saving” below.");
    if (!(await passwordOk(pw))) throw new Error("Wrong password.");
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(e.iv) }, await aesKey(pw, fromB64(e.salt), e.iterations), fromB64(e.ct));
      return { owner: e.owner, repo: e.repo, branch: e.branch || "main", token: dec.decode(pt) };
    } catch (err) {
      throw new Error("The saved GitHub token was locked with an older password. Set up saving again (below) with the current password.");
    }
  }

  // ---------- GitHub API ----------
  const b64encode = (str) => toB64(enc.encode(str));
  const b64decode = (b64) => dec.decode(fromB64(b64.replace(/\s/g, "")));

  async function gh(s, path, init) {
    const r = await fetch("https://api.github.com/repos/" + encodeURIComponent(s.owner) + "/" + encodeURIComponent(s.repo) + path, Object.assign({}, init, {
      headers: Object.assign({ Accept: "application/vnd.github+json", Authorization: "Bearer " + s.token, "X-GitHub-Api-Version": "2022-11-28" }, (init || {}).headers),
    }));
    let body = null; try { body = await r.json(); } catch (e) {}
    if (!r.ok) {
      const msg = (body && body.message) || r.statusText;
      const hint = r.status === 401 ? " The GitHub token is invalid or expired: set up saving again with a new token."
        : r.status === 403 ? " The token lacks write access (Contents: Read and write) to this repository."
        : r.status === 404 ? " Repository or file not found: check owner, repository and branch, and that the token covers this repository."
        : r.status === 409 ? " Someone else changed the file at the same moment: try again." : "";
      const e = new Error(`GitHub ${r.status}: ${esc(msg)}.${hint}`); e.status = r.status; throw e;
    }
    return body;
  }
  async function readFile(s, path) {
    const f = await gh(s, "/contents/" + path + "?ref=" + encodeURIComponent(s.branch));
    return { sha: f.sha, text: b64decode(f.content) };
  }
  async function writeFile(s, path, text, message, sha) {
    const body = { message, content: b64encode(text), branch: s.branch };
    if (sha) body.sha = sha;
    return gh(s, "/contents/" + path, { method: "PUT", body: JSON.stringify(body) });
  }

  // Keep the file's layout: top-level keys on their own lines, one stock per line.
  function format(cfg) {
    const line = (o) => "{ " + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ": " + JSON.stringify(v)).join(", ") + " }";
    const top = Object.entries(cfg).filter(([k]) => k !== "tickers").map(([k, v]) => "  " + JSON.stringify(k) + ": " + JSON.stringify(v));
    return "{\n" + top.concat(['  "tickers": [\n' + cfg.tickers.map((t) => "    " + line(t)).join(",\n") + "\n  ]"]).join(",\n") + "\n}\n";
  }

  async function commit(s, mutate, message) {
    const { sha, text } = await readFile(s, PATH);
    const cfg = JSON.parse(text);
    const result = mutate(cfg);                       // throws to cancel
    await writeFile(s, PATH, format(cfg), message, sha);
    return result;
  }

  function addStock(s, ticker, notes) {
    ticker = ticker.trim().toUpperCase();
    return commit(s, (cfg) => {
      const t = cfg.tickers.find((x) => x.ticker.toUpperCase() === ticker);
      if (t && t.status !== "removed") throw new Error(`${esc(ticker)} is already in the watchlist.`);
      if (t) { t.status = "active"; delete t.removed_reason; if (notes) t.notes = notes; return "restored"; }
      cfg.tickers.push({ ticker, status: "active", notes: notes || "", growth_override: null });
      return "added";
    }, `Add ${ticker} to ${PF} (from the dashboard)`);
  }

  function removeStock(s, ticker, reason) {
    return commit(s, (cfg) => {
      const t = cfg.tickers.find((x) => x.ticker.toUpperCase() === ticker.toUpperCase());
      if (!t) throw new Error(`${esc(ticker)} is not in ${PATH}.`);
      t.status = "removed"; t.removed_reason = reason;
    }, `Remove ${ticker} from ${PF}: ${reason} (from the dashboard)`);
  }

  // ---------- password dialog ----------
  /** Asks for the site password (and a reason, for removals). Resolves {password, reason} or null if cancelled.
      `run(answers)` is awaited inside the dialog so a wrong password can be retried without closing it. */
  function askPassword(title, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "pw-dialog";
      d.innerHTML = `<form method="dialog" autocomplete="off">
          <h3>${esc(title)}</h3>
          ${opts.reason ? `<label class="small"><span>Reason <span class="muted">(required, kept in the portfolio file)</span></span>
            <input class="pw-reason" required spellcheck="true" placeholder="e.g. thesis changed"></label>` : ""}
          <label class="small">Site password
            <input class="pw-input" type="password" required autocomplete="current-password"></label>
          <p class="pw-err small" role="alert"></p>
          <div class="keyrow"><button type="submit" class="pw-ok">${esc(opts.okLabel || "Save")}</button><button type="button" class="ghost pw-cancel">Cancel</button></div>
        </form>`;
      document.body.appendChild(d);
      const pw = d.querySelector(".pw-input"), reason = d.querySelector(".pw-reason"), err = d.querySelector(".pw-err"), ok = d.querySelector(".pw-ok");
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.querySelector(".pw-cancel").addEventListener("click", () => done(null));
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
      d.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const a = { password: pw.value, reason: reason ? reason.value.trim() : "" };
        if (reason && !a.reason) { err.textContent = "Enter a reason."; reason.focus(); return; }
        ok.disabled = true; err.textContent = "Checking…";
        try { await opts.run(a); done(a); }
        catch (x) { err.innerHTML = x.message; ok.disabled = false; pw.select(); }
      });
      d.showModal();
      (reason || pw).focus();
    });
  }

  // ---------- waiting for the refreshed data ----------
  const actionsUrl = (s) => `https://github.com/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}/actions`;
  function banner(html, kind) {
    const b = $("#manage-status");
    b.hidden = !html; b.className = "banner" + (kind ? " " + kind : ""); b.innerHTML = html || "";
  }
  function startWaiting(what, s) {
    const p = { what, at: Date.now(), from: DATA.generated_at, owner: s.owner, repo: s.repo };
    try { sessionStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) {}
    watch(p);
  }
  function watch(p) {
    const onPages = location.hostname.endsWith(".github.io");
    const tickMsg = () => {
      const mins = Math.floor((Date.now() - p.at) / 60000);
      banner(`${esc(p.what)} Saved to GitHub. The data refresh is running` +
        ` (<a href="${actionsUrl(p)}" target="_blank" rel="noopener">follow it on GitHub</a>); ` +
        (onPages ? `this page reloads by itself when the new data is published, usually within 2–4 minutes. ${mins ? "(" + mins + " min so far)" : ""}`
                 : `this local copy won't change: open the site on GitHub Pages, or download the new data/ files.`));
    };
    tickMsg();
    if (!onPages) { try { sessionStorage.removeItem(PENDING); } catch (e) {} return; }
    const timer = setInterval(async () => {
      tickMsg();
      if (Date.now() - p.at > 15 * 60000) {
        clearInterval(timer);
        try { sessionStorage.removeItem(PENDING); } catch (e) {}
        banner(`${esc(p.what)} No new data after 15 minutes. <a href="${actionsUrl(p)}" target="_blank" rel="noopener">Check the workflow run on GitHub</a>.`, "warn");
        return;
      }
      try {
        const j = await (await fetch("data/" + PID + ".json?_=" + Date.now(), { cache: "no-store" })).json();
        if (j.generated_at && j.generated_at !== p.from) {
          clearInterval(timer);
          // Refresh the browser's cached copy first, or the reload may show the old data.
          try { await fetch("data/" + PID + ".js", { cache: "reload" }); } catch (e) {}
          p.reloaded = true;
          try { sessionStorage.setItem(PENDING, JSON.stringify(p)); } catch (e) {}
          location.reload();
        }
      } catch (e) { /* keep waiting */ }
    }, 20000);
  }

  // ---------- one-time setup ----------
  function setupHtml() {
    const e = encrypted(), g = guessRepo();
    const w = e || { owner: g.owner, repo: g.repo, branch: "main" };
    return `<details class="keybox gh-settings" ${e ? "" : "open"}>
      <summary class="small">${e ? `Saving is set up <span class="muted">· ${esc(e.owner + "/" + e.repo)} · change token</span>` : "Set up saving (one time)"}</summary>
      <p class="muted small">GitHub needs a token to save changes. Paste it once here with your site password: the page locks it with the password
        and stores only the locked (encrypted) version in the repository. After that, each save just asks for the password.</p>
      <div class="gh-grid">
        <label class="small">Owner <input class="gh-owner" value="${esc(w.owner)}" placeholder="your GitHub user name" spellcheck="false"></label>
        <label class="small">Repository <input class="gh-repo" value="${esc(w.repo)}" placeholder="e.g. dx-watchlist" spellcheck="false"></label>
        <label class="small">Branch <input class="gh-branch" value="${esc(w.branch || "main")}" spellcheck="false"></label>
        <label class="small gh-wide">GitHub token <input class="gh-token" type="password" placeholder="github_pat_…" autocomplete="off" spellcheck="false"></label>
        <label class="small gh-wide">Site password <input class="gh-pw" type="password" autocomplete="current-password"></label>
      </div>
      <div class="keyrow"><button type="button" class="gh-save">Lock and save to GitHub</button></div>
      <p class="muted small">Create the token at <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com → Settings → Developer settings → Fine-grained tokens</a>:
        only this repository, permission <b>Contents: Read and write</b>. Anyone who guesses the site password could edit the repository,
        so use a long password (12+ characters). After changing the site password, set up saving again.</p>
      <p class="small gh-test"></p>
    </details>`;
  }
  function bindSetup(host) {
    const q = (c) => host.querySelector(c);
    q(".gh-save").addEventListener("click", async () => {
      const out = q(".gh-test");
      const s = { owner: q(".gh-owner").value.trim(), repo: q(".gh-repo").value.trim(), branch: q(".gh-branch").value.trim() || "main",
                  token: q(".gh-token").value.trim() };
      const pw = q(".gh-pw").value;
      if (!s.owner || !s.repo || !s.token || !pw) { out.textContent = "Fill in owner, repository, token and password."; return; }
      const btn = q(".gh-save"); btn.disabled = true;
      try {
        out.textContent = "Checking the password…";
        if (!(await passwordOk(pw))) throw new Error("Wrong site password.");
        out.textContent = "Testing the token…";
        const { text } = await readFile(s, PATH);
        const n = JSON.parse(text).tickers.filter((t) => t.status !== "removed").length;
        out.textContent = "Locking the token…";
        const locked = await lock(s.token, pw, s);
        const js = "/* Encrypted GitHub token for saving watchlist changes from the dashboard (assets/manage.js).\n" +
                   "   Locked with the site password: AES-256-GCM, key from PBKDF2-SHA256, " + KDF_ROUNDS + " rounds. */\n" +
                   "window.GARP_GH = " + JSON.stringify(locked) + ";\n";
        let sha = null;
        try { sha = (await readFile(s, TOKEN_FILE)).sha; } catch (e) { if (e.status !== 404) throw e; }
        await writeFile(s, TOKEN_FILE, js, "Set up saving from the dashboard (encrypted token)", sha);
        try { localStorage.setItem(LOCAL_ENC, JSON.stringify(locked)); } catch (e) {}
        q(".gh-token").value = ""; q(".gh-pw").value = "";
        out.innerHTML = `✓ Saving is set up for ${esc(s.owner)}/${esc(s.repo)} (${n} active stocks in <code>${esc(PATH)}</code>). ` +
          `From now on, each save asks only for the site password; it works on any device once GitHub Pages publishes <code>${TOKEN_FILE}</code>.`;
        q(".gh-settings summary").innerHTML = `Saving is set up <span class="muted">· ${esc(s.owner + "/" + s.repo)} · change token</span>`;
      } catch (e) { out.innerHTML = "✗ " + e.message; }
      btn.disabled = false;
    });
  }
  const notSetUp = () => {
    banner("Set up saving first (below): a one-time step with a GitHub token and your site password.", "warn");
    const d = document.querySelector(".gh-settings"); if (d) d.open = true;
  };

  // ---------- UI ----------
  function mount(host) {
    host.innerHTML = `
      <form class="lookup add-form" autocomplete="off">
        <label class="small muted" for="add-tk">Add a stock</label>
        <div class="ac">
          <input id="add-tk" placeholder="Ticker or company, e.g. NVDA, Nvidia" spellcheck="false" autocomplete="off"
                 role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="add-suggest" required>
          <ul id="add-suggest" class="suggest" role="listbox" hidden></ul>
        </div>
        <input id="add-notes" class="notes-in" placeholder="Notes (optional)" spellcheck="true">
        <button type="submit">Add to watchlist</button>
      </form>
      <p class="muted small add-help">Pick a suggestion or type a Yahoo Finance symbol (foreign listings carry a suffix, e.g. BESI.AS, PNG.V). Saving asks for the site password; the stock is added to <b>${esc(PF)}</b> (<code>${PATH}</code>) on GitHub and analysed by the next data refresh.</p>
      ${setupHtml()}`;
    bindSetup(host);

    // Add form with suggestions. Only picks that map to a Yahoo symbol are offered.
    const q = (c) => host.querySelector(c);
    const S = window.GARP.Search;
    const input = q("#add-tk");
    const inWatch = (DATA.tickers || []).filter((r) => r.status !== "removed");
    const ac = S.attach({ input, list: q("#add-suggest"), local: S.watchlistMatcher(inWatch, "already in watchlist"),
      filterRemote: (it) => !!it.yahoo,
      onPick: (it) => {
        if (it.local) { banner(`${esc(it.symbol)} is already in the watchlist.`, "warn"); input.value = ""; return; }
        input.value = it.yahoo;
        banner(`Ready to add <b>${esc(it.yahoo)}</b> · ${esc(it.name)} (${esc(it.exchange)}). Press “Add to watchlist”.`);
      } });

    q(".add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (ac.active >= 0) return;                     // Enter on a suggestion picks it first
      const sym = input.value.trim().toUpperCase();
      if (!sym) return;
      if (!/^[A-Z0-9.\-^=]{1,15}$/.test(sym)) { banner("Pick a suggestion, or type a ticker symbol (letters, digits, dots).", "warn"); return; }
      if (inWatch.some((r) => r.ticker === sym)) { banner(`${esc(sym)} is already in the watchlist.`, "warn"); return; }
      if (!encrypted()) return notSetUp();
      const notes = q("#add-notes").value.trim();
      let how = null, s = null;
      const ok = await askPassword(`Add ${sym} to ${PF}`, { okLabel: "Add", run: async (a) => {
        s = await unlock(a.password);
        how = await addStock(s, sym, notes);
      } });
      if (!ok) return;
      input.value = ""; q("#add-notes").value = "";
      startWaiting(`${esc(sym)} ${how === "restored" ? "restored to" : "added to"} ${esc(PF)}.`, s);
    });

    // Resume waiting after a reload.
    try {
      const p = JSON.parse(sessionStorage.getItem(PENDING) || "null");
      if (p && p.reloaded && p.from === DATA.generated_at) {
        sessionStorage.removeItem(PENDING);       // reloaded once but the browser still shows old data
        banner(`${esc(p.what)} New data is published; press Ctrl+F5 to load it.`, "warn");
      } else if (p && p.from === DATA.generated_at && Date.now() - p.at < 15 * 60000) watch(p);
      else if (p) { sessionStorage.removeItem(PENDING); banner(`Done: ${esc(p.what)} The watchlist below includes the change.`); }
    } catch (e) {}
  }

  /** Small ✕ button for a table row. */
  function removeButton(ticker) {
    return `<button type="button" class="rm" data-rm="${esc(ticker)}" title="Remove ${esc(ticker)} from the watchlist" aria-label="Remove ${esc(ticker)}">✕</button>`;
  }
  function bindRemove(root) {
    root.querySelectorAll("button.rm").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const tk = b.dataset.rm;
      if (!encrypted()) return notSetUp();
      let s = null, reason = "";
      const ok = await askPassword(`Remove ${tk} from ${PF}`, { reason: true, okLabel: "Remove", run: async (a) => {
        s = await unlock(a.password);
        reason = a.reason;
        await removeStock(s, tk, a.reason);
      } });
      if (!ok) return;
      b.disabled = true;
      startWaiting(`${esc(tk)} removed from ${esc(PF)} (${esc(reason)}).`, s);
    }));
  }

  return { mount, removeButton, bindRemove, format };
})();
