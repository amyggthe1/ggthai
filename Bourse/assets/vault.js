/* The saved GitHub token, for pages other than the portfolio pages (the regression channel tool).
   Same format and method as assets/manage.js: the token is stored only encrypted (assets/github-token.js),
   locked with the site password (AES-256-GCM, key from PBKDF2-SHA256). unlock() decrypts it in memory.
   Kept separate from manage.js, which is tied to a portfolio page, so the watchlist code stays untouched. */
window.GARP.Vault = (function () {
  "use strict";
  const LOCAL_ENC = "garp-gh-encrypted";   // manage.js keeps a copy here until GitHub Pages publishes the token file
  const enc = new TextEncoder(), dec = new TextDecoder();
  const toB64 = (u8) => { let s = ""; u8.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); };
  const fromB64 = (b64) => Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0));
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
  const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

  function encrypted() {
    let local = null;
    try { local = JSON.parse(localStorage.getItem(LOCAL_ENC) || "null"); } catch (e) {}
    const pub = window.GARP_GH || null;
    if (pub && local) return (local.at || 0) > (pub.at || 0) ? local : pub;
    return pub || local;
  }
  async function pbkdf2(pw, salt, rounds) {
    const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, key, 256);
  }
  async function unlock(pw) {
    const e = encrypted();
    if (!e) throw new Error("Saving to GitHub isn't set up yet (a portfolio page → ＋ Add stock → Set up saving).");
    const p = window.GARP_PASS;
    if (!p || hex(await pbkdf2(pw, unhex(p.salt), p.iterations)) !== p.hash) throw new Error("Wrong password.");
    try {
      const bits = await pbkdf2(pw, fromB64(e.salt), e.iterations);
      const key = await crypto.subtle.importKey("raw", bits, "AES-GCM", false, ["decrypt"]);
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(e.iv) }, key, fromB64(e.ct));
      return { owner: e.owner, repo: e.repo, branch: e.branch || "main", token: dec.decode(pt) };
    } catch (err) {
      throw new Error("The saved GitHub token was locked with an older password: set up saving again on a portfolio page.");
    }
  }

  async function gh(s, path, init) {
    const r = await fetch("https://api.github.com/repos/" + encodeURIComponent(s.owner) + "/" + encodeURIComponent(s.repo) + path, Object.assign({}, init, {
      headers: Object.assign({ Accept: "application/vnd.github+json", Authorization: "Bearer " + s.token, "X-GitHub-Api-Version": "2022-11-28" }, (init || {}).headers),
      cache: "no-store",
    }));
    let body = null; try { body = await r.json(); } catch (e) {}
    if (!r.ok) {
      const e = new Error(`GitHub ${r.status}: ${(body && body.message) || r.statusText}`); e.status = r.status; throw e;
    }
    return body;
  }
  async function readFile(s, path) {
    const f = await gh(s, "/contents/" + path + "?ref=" + encodeURIComponent(s.branch));
    return { sha: f.sha, text: dec.decode(fromB64(f.content)) };
  }
  // Files over 1 MB come back without content from /contents: read them as a blob.
  async function readLarge(s, path) {
    const f = await gh(s, "/contents/" + path + "?ref=" + encodeURIComponent(s.branch));
    if (f.content) return dec.decode(fromB64(f.content));
    const b = await gh(s, "/git/blobs/" + f.sha);
    return dec.decode(fromB64(b.content));
  }
  function writeFile(s, path, text, message, sha) {
    const body = { message, content: toB64(enc.encode(text)), branch: s.branch };
    if (sha) body.sha = sha;
    return gh(s, "/contents/" + path, { method: "PUT", body: JSON.stringify(body) });
  }
  const actionsUrl = (s) => `https://github.com/${encodeURIComponent(s.owner)}/${encodeURIComponent(s.repo)}/actions`;

  return { encrypted, unlock, gh, readFile, readLarge, writeFile, actionsUrl };
})();
