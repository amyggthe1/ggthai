/* Home page (index.html): one card per portfolio, from data/portfolios.js. */
(function () {
  "use strict";
  const { INDEX, $, esc, initTheme, portfolioUrl } = window.GARP;
  const TIER = { 4: "T4", 3: "T3", 2: "T2", 1: "T1" };

  $("#pf-grid").innerHTML = INDEX.portfolios.length ? INDEX.portfolios.map((p) => {
    const t = p.tiers || {};
    const parts = [["4", "s4"], ["3", "s3"], ["2", "s2"], ["1", "s1"]].map(([k, c]) => [c, +t[k] || 0, TIER[k]]);
    parts.push(["sn", p.not_scorable || 0, "Not scorable"]);
    const total = parts.reduce((s, x) => s + x[1], 0) || 1;
    return `<a class="card pf-card" href="${portfolioUrl(p.id)}">
        <h2>${esc(p.name)}</h2>
        <div class="count">${p.count} stock${p.count === 1 ? "" : "s"}</div>
        <div class="tierbar" role="img" aria-label="${parts.filter((x) => x[1]).map((x) => x[1] + " " + x[2]).join(", ")}">
          ${parts.filter((x) => x[1]).map(([c, n]) => `<span class="${c}" style="width:${(n / total) * 100}%"></span>`).join("")}
        </div>
        <div class="tierkey">${parts.filter((x) => x[1]).map(([c, n, l]) => `<span><i class="${c}" style="background:var(--${c === "sn" ? "axis" : "t" + c.slice(1)})"></i>${n} ${esc(l)}</span>`).join("")}</div>
        ${(p.top || []).length ? `<div class="top5">Lowest GARP Q: <b>${p.top.map(esc).join(" · ")}</b></div>` : ""}
      </a>`;
  }).join("") : '<p class="muted">No portfolios yet. Add one in <code>config/portfolios/</code> and run the update.</p>';

  initTheme(() => {});
})();
