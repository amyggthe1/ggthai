// NOT DISPLAYED since 4 Dec 2026 (replaced by the custom N-year card) — data kept for history.
// ---------- daily panel: one month, 22 trading sessions, 12 Oct – 10 Nov 2026 ----------
// Refreshed 11 Nov 2026 — rebuilt to the last complete session (Tue 10 Nov). The 11 Nov rows
// on the gold/WTI tables were live/unfinished and are deliberately excluded.
// Pulled via a rendered browser: the plain fetch of Investing.com returned stale cached tables.
// Overlap check vs. the previous revision (12 – 16 Oct): S&P and gold matched to the cent.
// WTI did NOT match on 15 and 16 Oct (now 96.50 / 99.02, was 97.97 / 101.41): the continuous
// series has rolled from the Nov (X6) to the Dec (Z6) contract and Investing.com re-stated those
// rows. Z6 values used throughout; Oct 23 (103.27) and Oct 29 (102.00) match Newsquawk Z6 settles.
// D_div still flat at 82.43 — Multpl's Jun 2026 TTM, still the latest published.
// --- previous revision notes (kept for history) ---
// (prev. header) daily panel: one month, 20 trading sessions, 21 Sep – 16 Oct 2026
// Refreshed 19 Oct 2026 — rebuilt to the last complete session (Fri 16 Oct). The 18 Oct and
// 19 Oct rows on the gold/WTI tables were live/unfinished and are deliberately excluded.
// 20 sessions only: Investing.com's S&P table stops at 21 Sep in one page (not paged further).
// No overlap with the previous revision (22 Jul – 20 Aug), so no overlap check was possible;
// rows were cross-checked against each table's own Change % column instead.
// D_div is now flat at 82.43 — Multpl's Jun 2026 TTM after its series revision (was 81.03).
// (prev. header) daily panel: one month, 22 trading sessions, 22 Jul – 20 Aug 2026
// Trading days only — weekends are skipped rather than plotted, so the lines stay unbroken.
// (First revision ran 21 calendar days with nulls on weekends; the second ran 15 sessions
//  over 3 weeks; the third ran 22 sessions, 9 Jul – 7 Aug 2026. The helpers below are still
//  null-safe so a market holiday inside the window can simply be left as null.)
// Sources: S&P 500 and WTI closes + XAU/USD spot closes, Investing.com historical tables.
// Refreshed 21 Aug 2026 — rolled forward to the last complete session (Thu 20 Aug); the
// 21 Aug rows on the gold/WTI tables were live and are deliberately excluded.
// Overlap check vs. the previous revision (21 Jul – 7 Aug): all three series matched exactly.
// D_div is the Multpl TTM dividend/share, flat at 81.03 — the Jun 2026 figure, still the
// latest published (Jul and Aug not out yet), and TTM does not move day to day anyway.
const D_labels = ["12 Oct", "13", "14", "15", "16", "19", "20", "21", "22", "23", "26", "27", "28", "29", "30", "2 Nov", "3", "4", "5", "6", "9", "10"];
const D_sp   = [7807.24, 7805.45, 7718.94, 7744.06, 7659.44, 7690.73, 7712.57, 7757.17, 7663.43, 7623.68, 7676.77, 7722.60, 7743.98, 7720.39, 7580.07, 7541.40, 7568.92, 7688.62, 7353.73, 7376.86, 7549.94, 7520.93];
const D_div  = [82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43];
const D_gold = [4171.69, 4157.95, 4105.70, 4170.87, 4165.50, 4140.87, 4124.94, 4140.97, 4024.23, 3995.80, 4017.07, 4060.54, 4067.66, 4021.52, 3875.44, 3947.67, 3928.50, 4060.02, 4087.71, 4066.63, 4139.84, 4031.33];
const D_oil  = [93.74, 94.14, 95.09, 96.50, 99.02, 98.54, 97.82, 97.15, 99.47, 103.27, 101.76, 99.90, 102.78, 102.00, 104.12, 96.46, 96.09, 88.12, 90.52, 90.83, 86.85, 86.04];
// (prev. revision arrays, 21 Sep – 16 Oct 2026, kept for history)
// D_labels = ["21 Sep", "22", "23", "24", "25", "28", "29", "30", "1 Oct", "2", "5", "6", "7", "8", "9", "12", "13", "14", "15", "16"];
// D_sp   = [7764.70, 7764.64, 7706.03, 7704.13, 7743.41, 7683.69, 7670.84, 7651.54, 7666.45, 7722.72, 7773.95, 7818.93, 7801.77, 7765.36, 7811.54, 7807.24, 7805.45, 7718.94, 7744.06, 7659.44];
// D_gold = [4343.56, 4355.48, 4287.51, 4278.52, 4287.25, 4115.27, 4182.80, 4157.34, 4178.86, 4142.96, 4139.89, 4164.35, 4111.05, 4134.93, 4194.46, 4171.69, 4157.95, 4105.70, 4170.87, 4165.50];
// D_oil  = [92.37, 90.52, 92.16, 94.61, 92.41, 92.60, 89.38, 90.42, 92.87, 91.11, 89.43, 89.44, 88.28, 91.49, 91.85, 93.74, 94.14, 95.09, 97.97, 101.41];

// auto-extracted from the individual chart files
// 11 Nov 2026: rolled one month to May 2025 – Oct 2026. Multpl re-checked: May–Sep 2026 averages
// and the TTM dividend series unchanged since 19 Oct (still ends Jun 2026 = 82.43, carried to Oct).
// Oct S&P = Multpl Oct average 7,726.69; Oct gold = 3,875 month-end spot (Investing.com 3,875.44,
// pricegold.net 3,875.52); Oct oil = WTI Dec (Z6) close 104.12, Investing.com.
// 19 Oct 2026: rolled two months (Aug + Sep 2026) to Apr 2025 – Sep 2026. M18_sp and M18_div
// re-synced to the current Multpl tables: Multpl now shows Jun 2026 avg 7,450.03 (was 7,361.13)
// and Jul 7,481.34 (was 7,513.50), and has revised its whole TTM dividend series (~+1%).
// Aug/Sep gold = month-end spot (4,457 goldprice.org close; 4,157 Investing.com/Twelve Data);
// Aug/Sep oil = WTI front-month close (85.76; 90.42 Investing.com). Interior gold/oil still
// reconstructions, unchanged.
const M18_labels =["May '25", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan '26", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"];
const M18_sp = [5810.92, 6029.95, 6296.5, 6408.95, 6584.02, 6735.69, 6740.89, 6853.03, 6929.12, 6893.81, 6654.42, 6957.01, 7412.55, 7450.03, 7481.34, 7711.32, 7669.41, 7726.69];
const M18_div = [80.65, 80.80, 81.07, 81.23, 81.41, 81.65, 81.89, 82.06, 82.67, 82.57, 82.00, 81.76, 81.70, 82.43, 82.43, 82.43, 82.43, 82.43];
const M18_gold = [3280, 3270, 3350, 3450, 3750, 4250, 4600, 4900, 5400, 5278, 4170, 4792, 4600, 4087, 4068, 4457, 4157, 3875];
const M18_oil = [64, 68, 70, 68, 67, 65, 64, 65, 78, 82, 113, 95, 88, 72, 84.67, 85.76, 90.42, 104.12];
// (dropped on 11 Nov 2026: Apr '25 — sp 5369.5 · div 80.40 · gold 3300 · oil 65)
const ANN = [
[1976,107.46,4.05,134.5,13.10],[1977,95.10,4.67,164.95,14.40],[1978,96.11,5.07,226,14.95],
[1979,107.94,5.65,512,25.10],[1980,135.76,6.16,589.75,37.42],[1981,122.55,6.63,397.5,35.75],
[1982,140.64,6.87,456.9,31.83],[1983,164.93,7.09,382.4,29.08],[1984,167.24,7.53,309,28.75],
[1985,211.28,7.90,327,26.92],[1986,242.17,8.28,391,14.44],[1987,247.08,8.81,486.5,17.75],
[1988,277.72,9.73,410.15,14.87],[1989,353.40,11.05,401,21.10],[1990,330.22,12.10,391,28.44],
[1991,417.09,12.20,353.15,19.12],[1992,435.71,12.38,332.9,19.41],[1993,466.45,12.58,390.65,14.17],
[1994,459.27,13.18,383.25,17.76],[1995,615.93,13.79,387,19.55],[1996,740.74,14.90,369.25,25.92],
[1997,970.43,15.50,290.2,17.64],[1998,1229.23,16.20,287.8,11.28],[1999,1469.25,16.69,290.25,25.60],
[2000,1320.28,16.27,272.65,26.80],[2001,1148.08,15.74,276.5,19.84],[2002,879.82,16.08,342.75,31.20],
[2003,1111.92,17.39,416.25,32.52],[2004,1211.92,19.41,435.6,43.45],[2005,1248.29,22.38,513,61.04],
[2006,1418.30,24.88,635.7,61.05],[2007,1468.36,27.73,836.5,95.98],[2008,903.25,28.39,869.75,44.60],
[2009,1115.10,22.31,1087.5,79.36],[2010,1257.64,22.73,1405.5,91.38],[2011,1257.60,26.43,1531,98.83],
[2012,1426.19,30.44,1657.5,91.82],[2013,1848.36,34.99,1204.5,98.42],[2014,2058.90,39.44,1206,53.27],
[2015,2043.94,43.16,1060,37.04],[2016,2238.83,45.70,1145.9,53.72],[2017,2673.61,48.93,1296.5,60.42],
[2018,2506.85,53.61,1281.65,45.41],[2019,3230.78,58.50,1517.27,61.06],[2020,3756.07,58.28,1887.6,48.52],
[2021,4766.18,60.40,1820,75.21],[2022,3839.50,66.92,1812,80.26],[2023,4769.83,70.30,2062.4,71.65],
[2024,5881.63,74.00,2624,71.72],[2025,6850,76.00,4800,65.00],[2026,7580.07,76.00,3875,104.12]
];
// 11 Nov 2026: 2026 row updated to Oct 30 closes (was [2026,7651.54,76.00,4157,90.42], Sep 30).

const OZ_TO_G = 31.1035;
const C = { sp:'#2563eb', gold:'#F59E0B', oil:'#000000', bar:'#FFC72C', barEdge:'#E0A100',
            // added 14 Sep 2026 for the 30-year moving-average panel's ratio lines
            ratio:'#0d9488', ratioFaint:'rgba(13,148,136,0.48)',
            // added 2 Oct 2026 — oil ÷ gold ratio ($/bbl ÷ $/oz = oz of gold per barrel), all panels
            oilGold:'#7c3aed', oilGoldFaint:'rgba(124,58,237,0.45)',
            // 2 Oct 2026 (rev. 2) — 30-year panel only: oil ÷ gold in orange at Antoine's request.
            // Deep orange, not the gold line's amber #F59E0B, so the two stay distinguishable.
            oilGoldMA:'#EA580C', oilGoldMAFaint:'rgba(234,88,12,0.45)',
            // added 2 Dec 2026 (Bourse site) — grid colours, so the page can restyle them for dark mode
            grid:'rgba(0,0,0,0.06)', grid100:'#999' };
// Bourse site hook (2 Dec 2026): index.html defines gaveMetricsTheme(C) to adapt the oil line and the
// grid to the light/dark theme. Absent (e.g. in the Node check) the colours above are used as they are.
if (typeof gaveMetricsTheme === 'function') gaveMetricsTheme(C);
// oil ÷ gold ratio — raw, no indexing. Null-safe so the daily panel can carry holiday gaps.
const OG = (oil, gold) => (oil==null||gold==null) ? null : +(oil/gold).toFixed(5);
const ogPct = (a, b) => ((a/b-1)*100>=0?'+':'')+((a/b-1)*100).toFixed(0)+'%';
const idx = a => a.map(v=>+(v/a[0]*100).toFixed(1));
// null-safe variant for the daily panel: base = first non-null point, nulls preserved as gaps
const idxN = a => { const b = a.find(v=>v!=null); return a.map(v=>v==null?null:+(v/b*100).toFixed(1)); };
const last = a => a[a.length-1];
const lastN = a => { for(let i=a.length-1;i>=0;i--) if(a[i]!=null) return a[i]; };
const firstN = a => a.find(v=>v!=null);
const pct = v => (v>=100?'+':'')+(v-100).toFixed(0)+'%';

function datasets(labels, grams, spI, goldI, oilI, tension, og){
  return [
    {type:'bar',  label:'Dividend in gold (grams)', data:grams, yAxisID:'yG',
      backgroundColor:C.bar, borderColor:C.barEdge, borderWidth:0.5, order:4},
    {type:'line', label:'S&P 500', data:spI,   yAxisID:'yI', borderColor:C.sp,   backgroundColor:C.sp,   tension:tension, borderWidth:2.5, pointRadius:0, order:1},
    {type:'line', label:'Gold',    data:goldI, yAxisID:'yI', borderColor:C.gold, backgroundColor:C.gold, tension:tension, borderWidth:2.5, pointRadius:0, order:2},
    {type:'line', label:'Oil',     data:oilI,  yAxisID:'yI', borderColor:C.oil,  backgroundColor:C.oil,  tension:tension, borderWidth:2.5, pointRadius:0, order:3},
    // added 2 Oct 2026 — raw oil ÷ gold on its own outer right axis (yO)
    {type:'line', label:'Oil ÷ gold (oz/bbl)', data:og, yAxisID:'yO', borderColor:C.oilGold, backgroundColor:C.oilGold, tension:tension, borderWidth:2, borderDash:[6,3], pointRadius:0, order:0}
  ];
}

function opts(yTitle, log, maxTicks){
  const yI = {position:'left', title:{display:true, text:yTitle},
              grid:{color:c=>c.tick.value===100?C.grid100:C.grid}};
  if(log) yI.type='logarithmic';
  return { interaction:{mode:'index',intersect:false},
    // legend sorted by dataset position (added 2 Oct 2026) so oil ÷ gold, drawn on top via order:0, is listed last
    plugins:{ legend:{position:'top', labels:{boxWidth:12, font:{size:11}, sort:(a,b)=>a.datasetIndex-b.datasetIndex}},
      tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='yO'
        ? c.dataset.label+': '+c.parsed.y.toFixed(4)
        : c.dataset.label.includes('grams')
        ? c.dataset.label+': '+c.parsed.y.toFixed(2)+' g'
        : c.dataset.label+': '+c.parsed.y.toFixed(0)}}},
    scales:{ yI, yG:{position:'right', beginAtZero:true, title:{display:true,text:'grams / dividend'}, grid:{drawOnChartArea:false}},
             // added 2 Oct 2026 — oil ÷ gold, outer right axis
             yO:{position:'right', beginAtZero:true, title:{display:true,text:'oil ÷ gold (oz/bbl)', color:C.oilGold},
                 ticks:{color:C.oilGold, callback:v=>(+v).toFixed(3)}, grid:{drawOnChartArea:false}},
             x:{ticks:{maxRotation:0, autoSkip:true, maxTicksLimit:maxTicks}} } };
}

function stats(id, rows){
  document.getElementById(id).innerHTML = rows
    .map(s=>`<div class="stat"><div class="label">${s[0]}</div><div class="val">${s[1]}</div></div>`).join('');
}


// ---------- 30-year panel: 7-year trailing moving average ----------
// Added 14 Sep 2026, on top of the stack.
// Derived entirely from ANN at runtime — there is NOTHING to edit here on a monthly
// refresh. Updating the last ANN row, or appending a year in January, rolls this panel
// forward on its own, heading and caption included.
// Left axis  : trailing 7-year mean of the S&P 500 and of gold, each indexed to 100 at the
//              first year of the window (same convention as every other panel).
// Right axis : S&P 500 / gold ($/oz) — raw annual ratio as the faint dashed line, its own
//              trailing 7-year mean as the solid teal line. The mean is taken on the ratio
//              itself, not as maSP/maGold — the two are not the same number.
// The trailing mean needs win-1 years of run-up, so the window can never start earlier
// than the win-th row of ANN. With ANN opening at 1976 a 30-year window has ample history.
const MA_WIN = 7, MA_YEARS = 30;

const trailingMean = (vals, n) => vals.map((_, i) =>
  i < n - 1 ? null : +(vals.slice(i - n + 1, i + 1).reduce((s, v) => s + v, 0) / n).toFixed(4));

function ma30(cid, sid, hid, csid, rows, win, years){
  const maSp    = trailingMean(rows.map(r => r[1]), win);
  const maGold  = trailingMean(rows.map(r => r[3]), win);
  const ratio   = rows.map(r => +(r[1] / r[3]).toFixed(4));
  const maRatio = trailingMean(ratio, win);
  // added 2 Oct 2026 — oil ÷ gold, raw annual + its own trailing mean (mean of the ratio)
  const ogRaw   = rows.map(r => OG(r[4], r[3]));
  const maOG    = trailingMean(ogRaw, win);

  const first  = Math.max(rows.length - years, win - 1);   // never cut into the run-up
  const cut    = a => a.slice(first);
  const labels = cut(rows.map(r => r[0]));
  const spI    = idx(cut(maSp)), goldI = idx(cut(maGold));
  const rRaw   = cut(ratio),     rMa   = cut(maRatio);
  const oRaw   = cut(ogRaw),     oMa   = cut(maOG);

  new Chart(document.getElementById(cid), {
    data:{labels, datasets:[
      {type:'line', label:'S&P 500 ÷ gold (raw annual)', data:rRaw, yAxisID:'yR',
        borderColor:C.ratioFaint, backgroundColor:C.ratioFaint, borderWidth:1.5,
        borderDash:[4,3], pointRadius:0, tension:.25, order:4},
      {type:'line', label:'S&P 500 ÷ gold · 7-yr avg', data:rMa, yAxisID:'yR',
        borderColor:C.ratio, backgroundColor:C.ratio, borderWidth:2.5,
        pointRadius:0, tension:.25, order:3},
      {type:'line', label:'S&P 500 · 7-yr avg', data:spI, yAxisID:'yI',
        borderColor:C.sp, backgroundColor:C.sp, borderWidth:2.5,
        pointRadius:0, tension:.25, order:1},
      {type:'line', label:'Gold · 7-yr avg', data:goldI, yAxisID:'yI',
        borderColor:C.gold, backgroundColor:C.gold, borderWidth:2.5,
        pointRadius:0, tension:.25, order:2},
      // added 2 Oct 2026 — oil ÷ gold on the outer right axis (yO)
      {type:'line', label:'Oil ÷ gold (raw annual)', data:oRaw, yAxisID:'yO',
        borderColor:C.oilGoldMAFaint, backgroundColor:C.oilGoldMAFaint, borderWidth:1.5,
        borderDash:[4,3], pointRadius:0, tension:.25, order:6},
      {type:'line', label:'Oil ÷ gold · 7-yr avg', data:oMa, yAxisID:'yO',
        borderColor:C.oilGoldMA, backgroundColor:C.oilGoldMA, borderWidth:2.5,
        pointRadius:0, tension:.25, order:5}
    ]},
    options:{ interaction:{mode:'index',intersect:false},
      plugins:{ legend:{position:'top', labels:{boxWidth:12, font:{size:11}}},
        tooltip:{callbacks:{label:c => c.dataset.yAxisID === 'yO'
          ? c.dataset.label+': '+c.parsed.y.toFixed(4)
          : c.dataset.yAxisID === 'yR'
          ? c.dataset.label+': '+c.parsed.y.toFixed(2)
          : c.dataset.label+': '+c.parsed.y.toFixed(0)}}},
      scales:{
        yI:{position:'left', title:{display:true, text:'index (7-yr avg, '+labels[0]+' = 100)'},
            grid:{color:c=>c.tick.value===100?C.grid100:C.grid}},
        yR:{position:'right', beginAtZero:true, grid:{drawOnChartArea:false},
            title:{display:true, text:'S&P 500 / gold ($/oz)'}},
        // added 2 Oct 2026 — oil ÷ gold, outer right axis
        yO:{position:'right', beginAtZero:true, grid:{drawOnChartArea:false},
            title:{display:true, text:'oil ÷ gold (oz/bbl)', color:C.oilGoldMA},
            ticks:{color:C.oilGoldMA, callback:v=>(+v).toFixed(3)}},
        x:{ticks:{maxRotation:0, autoSkip:true, maxTicksLimit:11}} }}});

  const lo = rMa.indexOf(Math.min(...rMa)), hi = rMa.indexOf(Math.max(...rMa));
  stats(sid, [
    ['S&P 500 7-yr avg · '+labels.length+' yr', pct(last(spI))],
    ['Gold 7-yr avg · '+labels.length+' yr',    pct(last(goldI))],
    ['S&P/gold · 7-yr avg now', last(rMa).toFixed(2)+' (raw '+last(rRaw).toFixed(2)+')'],
    ['S&P/gold · 7-yr avg range', rMa[lo].toFixed(2)+' ('+labels[lo]+') to '+rMa[hi].toFixed(2)+' ('+labels[hi]+')'],
    ['Oil/gold · 7-yr avg now', last(oMa).toFixed(4)+' (raw '+last(oRaw).toFixed(4)+')']
  ]);

  document.getElementById(hid).innerHTML =
    labels.length+' years &mdash; '+win+'-year moving average, '+labels[0]+' to '+last(labels);
  document.getElementById(csid).innerHTML =
    'Annual data, trailing '+win+'-year mean &middot; S&amp;P 500 and gold indexed to 100 at '+labels[0]+
    ' &middot; right axes: S&amp;P 500 &divide; gold ($/oz) and oil &divide; gold (oz/bbl, orange), dashed lines = raw annual ratios';
}

// ---------- annual panels ----------
function annual(cid, sid, rows, tag, log){
  const labels = rows.map(r=>r[0]);
  const grams  = rows.map(r=>+(r[2]/(r[3]/OZ_TO_G)).toFixed(3));
  const spI=idx(rows.map(r=>r[1])), goldI=idx(rows.map(r=>r[3])), oilI=idx(rows.map(r=>r[4]));
  const og = rows.map(r=>OG(r[4], r[3]));   // added 2 Oct 2026
  new Chart(document.getElementById(cid), {
    data:{labels, datasets:datasets(labels, grams, spI, goldI, oilI, .25, og)},
    options:opts('index (start = 100'+(log?', log':'')+')', log, 11)});
  stats(sid, [
    ['S&P 500 · '+tag, pct(last(spI))],
    ['Gold · '+tag,    pct(last(goldI))],
    ['Oil · '+tag,     pct(last(oilI))],
    ['Dividend in gold · '+tag, last(grams).toFixed(2)+' g ('+((last(grams)/grams[0]-1)*100).toFixed(0)+'%)'],
    ['Oil ÷ gold · '+tag, last(og).toFixed(4)+' oz/bbl ('+ogPct(last(og), og[0])+')']
  ]);
}


// ---------- monthly panel ----------
function monthly(cid, sid, labels, sp, div, gold, oil, tag){
  const grams = sp.map((_,i)=>+(div[i]/(gold[i]/OZ_TO_G)).toFixed(3));
  const spI=idx(sp), goldI=idx(gold), oilI=idx(oil);
  const og = oil.map((v,i)=>OG(v, gold[i]));   // added 2 Oct 2026
  new Chart(document.getElementById(cid), {
    data:{labels, datasets:datasets(labels, grams, spI, goldI, oilI, .3, og)},
    options:opts('index (start = 100)', false, 10)});
  stats(sid, [
    ['S&P 500 · '+tag, pct(last(spI))],
    ['Gold · '+tag,    pct(last(goldI))],
    ['Oil · '+tag,     pct(last(oilI))],
    ['Dividend in gold · '+tag, last(grams).toFixed(2)+' g ('+((last(grams)/grams[0]-1)*100).toFixed(0)+'%)'],
    ['Oil ÷ gold · '+tag, last(og).toFixed(4)+' oz/bbl ('+ogPct(last(og), og[0])+')']
  ]);
}

// ---------- daily panel ----------
// Same shape as monthly(), but every series may contain nulls (weekends / market holidays).
function daily(cid, sid, labels, sp, div, gold, oil, tag){
  const grams = sp.map((_,i)=> (gold[i]==null||div[i]==null) ? null : +(div[i]/(gold[i]/OZ_TO_G)).toFixed(3));
  const spI=idxN(sp), goldI=idxN(gold), oilI=idxN(oil);
  const og = oil.map((v,i)=>OG(v, gold[i]));   // added 2 Oct 2026, null-safe
  new Chart(document.getElementById(cid), {
    data:{labels, datasets:datasets(labels, grams, spI, goldI, oilI, .2, og)},
    options:opts('index (first session = 100)', false, 15)});
  stats(sid, [
    ['S&P 500 · '+tag, pct(lastN(spI))],
    ['Gold · '+tag,    pct(lastN(goldI))],
    ['Oil · '+tag,     pct(lastN(oilI))],
    ['Dividend in gold · '+tag, lastN(grams).toFixed(2)+' g ('+((lastN(grams)/firstN(grams)-1)*100).toFixed(0)+'%)'],
    ['Oil ÷ gold · '+tag, lastN(og).toFixed(4)+' oz/bbl ('+ogPct(lastN(og), firstN(og))+')']
  ]);
}

// ---------- custom panel: N years, chosen on the page ----------
// Added 4 Dec 2026, in place of the 1-month daily card. Same chart as the fixed annual panels,
// over the last N years of ANN (N+1 rows, like "7 years — 2019 to 2026"). N comes from the number
// box / slider on the card and is remembered in the browser. Nothing to edit on a refresh: the
// heading, caption and the slider's maximum all follow ANN.
const CUSTOM_DEFAULT = 10, CUSTOM_LOG_AT = 40, CUSTOM_KEY = 'gaveMetricsYears';
let customYears = null, customWired = false;
const clampYears = n => Math.min(ANN.length - 1, Math.max(1, Math.round(n) || CUSTOM_DEFAULT));

function setCustomYears(v){
  customYears = clampYears(+v);
  try { localStorage.setItem(CUSTOM_KEY, customYears); } catch (e) {}
  custom();
}

function custom(){
  const el = id => document.getElementById(id);
  if (customYears == null) {
    let saved = 0;
    try { saved = +localStorage.getItem(CUSTOM_KEY); } catch (e) {}
    customYears = clampYears(saved);
  }
  const n = customYears, rows = ANN.slice(-(n + 1)), log = n >= CUSTOM_LOG_AT;
  const from = rows[0][0], to = rows[rows.length - 1][0];

  const old = typeof Chart.getChart === 'function' && Chart.getChart(el('cC'));
  if (old) old.destroy();
  annual('cC', 'sC', rows, n + ' yr', log);

  el('hC').innerHTML = n + (n === 1 ? ' year' : ' years') + ' &mdash; ' + from + ' to ' + to;
  el('csC').innerHTML = 'Annual &middot; indexed to 100 at year-end ' + from +
    (log ? ' &middot; log scale (used from ' + CUSTOM_LOG_AT + ' years up)' : '');

  const num = el('nC'), rng = el('rC');
  [num, rng].forEach(i => { if (i) { i.max = ANN.length - 1; i.value = n; } });
  if (!customWired && num && typeof num.addEventListener === 'function') {
    customWired = true;
    num.addEventListener('change', () => setCustomYears(num.value));
    rng.addEventListener('input',  () => setCustomYears(rng.value));
  }
}

// ================= build =================
// Wrapped in buildAll() on 2 Dec 2026 so the Bourse page can redraw the panels when the
// light/dark theme changes. The calls themselves are unchanged.
function buildAll(){
ma30('cMA','sMA','hMA','csMA', ANN, MA_WIN, MA_YEARS);
// 4 Dec 2026: the 1-month daily card was replaced by the custom N-year card. daily() and the
// D_* arrays are kept above, unused; to bring the daily card back, restore its markup and this call:
// daily('cD','sD', D_labels, D_sp, D_div, D_gold, D_oil, '1 mo');
custom();
monthly('c18','s18', M18_labels, M18_sp, M18_div, M18_gold, M18_oil, '18 mo');
annual('c7','s7',   ANN.filter(r=>r[0]>=2019), '7 yr',  false);
annual('c15','s15', ANN.filter(r=>r[0]>=2011), '15 yr', false);
annual('c25','s25', ANN.filter(r=>r[0]>=2001), '25 yr', false);
annual('c50','s50', ANN.filter(r=>r[0]>=1976), '50 yr', true);
}
buildAll();
