/* Type-to-search suggestions for a ticker/company field (used by channel.html and the watchlist's
   "Add stock" box). Local items (watchlist) come first; then Twelve Data's free symbol search
   (no API key needed). Nothing is shown on a plain click, only while typing. */
window.GARP.Search = (function () {
  "use strict";
  const { esc } = window.GARP;

  // Exchange (MIC code) → Yahoo Finance suffix, so a pick can be used by scripts/update_data.py.
  const YAHOO_SUFFIX = {
    XNGS: "", XNAS: "", XNYS: "", XASE: "", ARCX: "", BATS: "", PINX: "", OTCB: "", OTCQ: "", EXPM: "",
    XTSE: ".TO", XTSX: ".V", NEOE: ".NE", XCNQ: ".CN",
    XPAR: ".PA", XAMS: ".AS", XBRU: ".BR", XLIS: ".LS", XMIL: ".MI", XMAD: ".MC", XDUB: ".IR",
    XLON: ".L", XETR: ".DE", XFRA: ".F", XSTU: ".SG", XMUN: ".MU", XSWX: ".SW", XWBO: ".VI",
    XSTO: ".ST", XHEL: ".HE", XCSE: ".CO", XOSL: ".OL", XTAE: ".TA",
    XTKS: ".T", XHKG: ".HK", XASX: ".AX", XKRX: ".KS", XKOS: ".KQ", XSHG: ".SS", XSHE: ".SZ",
    XBOM: ".BO", XNSE: ".NS", XSES: ".SI", XTAI: ".TW", XBKK: ".BK", XNZE: ".NZ", BVMF: ".SA", XMEX: ".MX",
  };
  // Lower rank = shown first: main US exchanges, then home-market exchanges (in this order), then OTC,
  // then the rest. Secondary lines are pushed down: depositary receipts outside the US, and the
  // numbered foreign-share lines of London, Milan and German exchanges (0HAU, 4MC, 2KQ…).
  const HOME = ["XPAR", "XAMS", "XBRU", "XLIS", "XMAD", "XLON", "XETR", "XSWX", "XTSE", "XTSX", "XTAE", "XTKS", "XHKG",
                "XASX", "XSTO", "XHEL", "XCSE", "XOSL", "XMIL", "XKRX", "XSHG", "XSHE", "XNSE", "XSES", "XTAI"];
  function RANK(d) {
    const mic = d.mic_code;
    if (["XNGS", "XNAS", "XNYS", "XASE", "ARCX"].includes(mic)) return 0;
    if (/Depositary/i.test(d.instrument_type || "")) return ["PINX", "OTCB", "OTCQ", "EXPM"].includes(mic) ? 2 : 3;
    if (/^\d/.test(d.symbol) && ["XLON", "XMIL", "XETR", "XFRA", "XSTU", "XMUN"].includes(mic)) return 3;
    const h = HOME.indexOf(mic);
    if (h >= 0) return 1 + h / 100;
    return ["PINX", "OTCB", "OTCQ", "EXPM"].includes(mic) ? 2 : 3;
  }
  const US_MICS = /^(XNGS|XNAS|XNYS|XASE|ARCX|BATS|PINX|OTCB|OTCQ|EXPM|IEXG)$/;

  async function remote(q) {
    const j = await (await fetch("https://api.twelvedata.com/symbol_search?symbol=" + encodeURIComponent(q) + "&outputsize=30")).json();
    const seen = new Set(), out = [];
    (j.data || [])
      .filter((d) => /Common Stock|Depositary Receipt/i.test(d.instrument_type || "") && d.mic_code !== "IEXG")
      .sort((a, b) => RANK(a) - RANK(b))
      .forEach((d) => {
        const key = d.symbol + "|" + d.mic_code;
        if (seen.has(key)) return; seen.add(key);
        const suf = YAHOO_SUFFIX[d.mic_code];
        out.push({ symbol: d.symbol, name: d.instrument_name, exchange: d.exchange, mic: d.mic_code, country: d.country,
                   us: US_MICS.test(d.mic_code || "") || d.country === "United States",
                   yahoo: suf === undefined ? null : d.symbol + suf });
      });
    return out;
  }

  /** Matcher over watchlist records. Rank: exact ticker, ticker prefix, a word of the name starting
      with the text, then anywhere in the name. */
  function watchlistMatcher(records, tag) {
    return (q) => {
      const u = q.toUpperCase(), l = q.toLowerCase();
      const wordStart = new RegExp("(^|[^a-z0-9])" + l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const score = (r) => {
        const name = (r.company || "").toLowerCase();
        if (r.ticker === u) return 0;
        if (r.ticker.startsWith(u)) return 1;
        if (wordStart.test(name)) return 2;
        if (name.includes(l)) return 3;
        return 9;
      };
      return records.map((r) => [score(r), r]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0])
        .slice(0, 6).map(([, r]) => ({ symbol: r.ticker, name: r.company, local: true, tag, record: r }));
    };
  }

  /** opts: { input, list, local(q) -> items, onPick(item), filterRemote(item) -> bool } */
  function attach(opts) {
    const { input, list } = opts;
    let items = [], active = -1, seq = 0, timer = null;

    function render() {
      if (!items.length) { close(); return; }
      list.innerHTML = items.map((it, i) => `<li role="option" id="${list.id}-${i}" class="${i === active ? "on" : ""}" data-i="${i}">
          <b>${esc(it.symbol)}</b> <span class="nm">${esc(it.name || "")}</span>
          <span class="ex">${it.local ? `<span class="wl">${esc(it.tag || "watchlist")}</span>` : esc([it.exchange, it.us ? "" : it.country].filter(Boolean).join(" · "))}</span></li>`).join("");
      list.hidden = false; input.setAttribute("aria-expanded", "true");
      input.setAttribute("aria-activedescendant", active >= 0 ? list.id + "-" + active : "");
    }
    function close() { list.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); }
    const localItems = (q) => (opts.local ? opts.local(q) : []);
    const keep = (it) => (opts.filterRemote ? opts.filterRemote(it) : true);

    input.addEventListener("input", () => {
      const q = input.value.trim();
      clearTimeout(timer);
      const my = ++seq;
      if (!q) { items = []; close(); return; }
      items = localItems(q); active = -1; render();
      if (q.length < 2) return;
      timer = setTimeout(async () => {
        let r = [];
        try { r = (await remote(q)).filter(keep); } catch (e) { /* offline: local suggestions only */ }
        if (my !== seq) return;                     // a newer keystroke won
        const loc = localItems(q), have = new Set(loc.map((x) => x.symbol));
        items = loc.concat(r.filter((x) => !(x.us && have.has(x.symbol)))).slice(0, 10);
        render();
      }, 250);
    });
    input.addEventListener("keydown", (e) => {
      if (list.hidden || !items.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % items.length; render(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
      else if (e.key === "Enter" && active >= 0) { e.preventDefault(); const it = items[active]; close(); opts.onPick(it); }
      else if (e.key === "Escape") { close(); }
    });
    list.addEventListener("mousedown", (e) => {      // mousedown: fires before the input loses focus
      const li = e.target.closest("li"); if (!li) return;
      e.preventDefault(); const it = items[+li.dataset.i]; close(); opts.onPick(it);
    });
    // Close on a click outside the form. Not inside it: pressing Enter makes the browser "click" its submit button.
    const form = input.closest("form");
    document.addEventListener("click", (e) => { if (!(form ? form.contains(e.target) : e.target === input)) close(); });

    return {
      get items() { return items; },
      get active() { return list.hidden ? -1 : active; },
      close,
      cancelPending() { clearTimeout(timer); ++seq; },
    };
  }

  return { attach, remote, watchlistMatcher, YAHOO_SUFFIX };
})();
