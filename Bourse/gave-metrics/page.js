/* Bourse shell for the Gave metrics page: theme button, and chart colours that follow the
   light/dark theme. Loaded before metrics.js, which calls gaveMetricsTheme(C) once and exposes
   buildAll(). Nothing here needs editing on a monthly refresh. */
(function () {
  "use strict";
  const { initTheme, cssVar } = window.GARP;

  function apply(C) {
    C.oil = cssVar("--ink");          // "black" oil line: stays visible on a dark background
    C.grid = cssVar("--grid");
    C.grid100 = cssVar("--muted");    // the heavier line at index = 100
    Chart.defaults.color = cssVar("--ink-2");
    Chart.defaults.borderColor = cssVar("--grid");
  }
  window.gaveMetricsTheme = apply;

  initTheme(() => {
    document.querySelectorAll("canvas").forEach((c) => { const ch = Chart.getChart(c); if (ch) ch.destroy(); });
    apply(C);        // C and buildAll come from metrics.js
    buildAll();
  });
})();
