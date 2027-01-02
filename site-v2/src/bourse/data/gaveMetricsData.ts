// Verbatim data extracted from Bourse/gave-metrics/metrics.js and index.html (zero values altered).
// Refreshed 11 Nov 2026 with October 2026 figures.

export type AnnualRow = readonly [year: number, sp: number, dividend: number, gold: number, oil: number];

export const OZ_TO_G = 31.1035;

export const MA_WIN = 7;
export const MA_YEARS = 30;
export const CUSTOM_DEFAULT = 10;
export const CUSTOM_LOG_AT = 40;
export const CUSTOM_KEY = 'gaveMetricsYears';

export const GAVE_TITLE =
  'Dividend in Gold vs. Gold, S&P 500 & Oil — 30-year average, custom window, 18 months, 7, 15, 25 & 50 year views';

export const GAVE_SUBTITLE =
  "Each panel rebases its own lines to 100 at each window's start; gold bars = grams of gold the S&P 500's annual dividend buys (right axis); purple line = oil ÷ gold, i.e. ounces of gold one barrel of WTI costs (outer right axis).";

export const GAVE_STAMP =
  'Updated through October 2026 · S&P 7,580.07 · gold $3,875/oz · WTI $104.12/bbl';

export const GAVE_NOTE =
  "The 30-year panel at the top is the only one that does not carry the dividend bars: it smooths the annual S&P 500 and gold series on a trailing 7-year mean, indexes both to 100 at the first year of the window, and adds the S&P 500 ÷ gold ratio on the right axis — raw annually as the dashed line, smoothed on the same 7-year mean as the solid teal line. The mean is taken on the ratio itself, not on the two smoothed price lines. It is computed from the annual table at load time, so it carries the same caveats: 2025 gold (~$4,800) is approximate and 2026 is a part-year figure, and the 7-year window damps but does not remove their pull on the last two points. Left axis: S&P 500 (blue), gold (orange), oil (black) indexed to 100 at each window's start. Right axis: grams of gold the S&P 500's annual dividend buys (yellow-gold bars). Outer right axis, every panel: oil ÷ gold — WTI $/bbl divided by gold $/oz, i.e. ounces of gold one barrel costs (purple dashed line; in the 30-year panel it is shown in deep orange instead — faint dashed line raw annual, solid line its 7-year mean). It is a raw ratio, not indexed, and inherits the caveats of the oil and gold series it is built from — in particular the 18-month panel's reconstructed monthly gold and oil. The 18-month panel is monthly; gold and oil there are representative monthly reconstructions anchored to known points, while S&P levels are Multpl monthly averages. The 18-month dividend line is Multpl's TTM series, held at 82.43 since June 2026, its latest published figure (Multpl revised the whole series upward by about 1% in September). The custom-window panel draws the last N years of the annual table, N being the number of years chosen on the card (1 to 50, remembered in this browser); it switches to a log scale from 40 years up. The 50-year panel uses a log scale since the series grow 20–90×. Dividend = S&P's own dividend-per-share series, still carrying a 76.00 placeholder for 2025–26. Gold/oil and nominal dividends before ~1990 are representative; 2025 gold (~$4,800) approximate. Final point is October 2026: S&P 7,580.07 (Oct 30 close) · gold $3,875/oz · WTI $104.12/bbl.";

export const GAVE_SOURCES_NOTE =
  'Sources: Investing.com, Multpl and others, entered by hand once a month (see the note above). Figures may be approximate or wrong; cross-check before acting. Not financial advice.';

export const M18_labels: readonly string[] = [
  "May '25", 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  "Jan '26", 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct',
];

export const M18_sp: readonly number[] = [
  5810.92, 6029.95, 6296.5, 6408.95, 6584.02, 6735.69, 6740.89, 6853.03,
  6929.12, 6893.81, 6654.42, 6957.01, 7412.55, 7450.03, 7481.34, 7711.32, 7669.41, 7726.69,
];

export const M18_div: readonly number[] = [
  80.65, 80.80, 81.07, 81.23, 81.41, 81.65, 81.89, 82.06,
  82.67, 82.57, 82.00, 81.76, 81.70, 82.43, 82.43, 82.43, 82.43, 82.43,
];

export const M18_gold: readonly number[] = [
  3280, 3270, 3350, 3450, 3750, 4250, 4600, 4900,
  5400, 5278, 4170, 4792, 4600, 4087, 4068, 4457, 4157, 3875,
];

export const M18_oil: readonly number[] = [
  64, 68, 70, 68, 67, 65, 64, 65,
  78, 82, 113, 95, 88, 72, 84.67, 85.76, 90.42, 104.12,
];

export const ANN: readonly AnnualRow[] = [
  [1976, 107.46, 4.05, 134.5, 13.10],
  [1977, 95.10, 4.67, 164.95, 14.40],
  [1978, 96.11, 5.07, 226, 14.95],
  [1979, 107.94, 5.65, 512, 25.10],
  [1980, 135.76, 6.16, 589.75, 37.42],
  [1981, 122.55, 6.63, 397.5, 35.75],
  [1982, 140.64, 6.87, 456.9, 31.83],
  [1983, 164.93, 7.09, 382.4, 29.08],
  [1984, 167.24, 7.53, 309, 28.75],
  [1985, 211.28, 7.90, 327, 26.92],
  [1986, 242.17, 8.28, 391, 14.44],
  [1987, 247.08, 8.81, 486.5, 17.75],
  [1988, 277.72, 9.73, 410.15, 14.87],
  [1989, 353.40, 11.05, 401, 21.10],
  [1990, 330.22, 12.10, 391, 28.44],
  [1991, 417.09, 12.20, 353.15, 19.12],
  [1992, 435.71, 12.38, 332.9, 19.41],
  [1993, 466.45, 12.58, 390.65, 14.17],
  [1994, 459.27, 13.18, 383.25, 17.76],
  [1995, 615.93, 13.79, 387, 19.55],
  [1996, 740.74, 14.90, 369.25, 25.92],
  [1997, 970.43, 15.50, 290.2, 17.64],
  [1998, 1229.23, 16.20, 287.8, 11.28],
  [1999, 1469.25, 16.69, 290.25, 25.60],
  [2000, 1320.28, 16.27, 272.65, 26.80],
  [2001, 1148.08, 15.74, 276.5, 19.84],
  [2002, 879.82, 16.08, 342.75, 31.20],
  [2003, 1111.92, 17.39, 416.25, 32.52],
  [2004, 1211.92, 19.41, 435.6, 43.45],
  [2005, 1248.29, 22.38, 513, 61.04],
  [2006, 1418.30, 24.88, 635.7, 61.05],
  [2007, 1468.36, 27.73, 836.5, 95.98],
  [2008, 903.25, 28.39, 869.75, 44.60],
  [2009, 1115.10, 22.31, 1087.5, 79.36],
  [2010, 1257.64, 22.73, 1405.5, 91.38],
  [2011, 1257.60, 26.43, 1531, 98.83],
  [2012, 1426.19, 30.44, 1657.5, 91.82],
  [2013, 1848.36, 34.99, 1204.5, 98.42],
  [2014, 2058.90, 39.44, 1206, 53.27],
  [2015, 2043.94, 43.16, 1060, 37.04],
  [2016, 2238.83, 45.70, 1145.9, 53.72],
  [2017, 2673.61, 48.93, 1296.5, 60.42],
  [2018, 2506.85, 53.61, 1281.65, 45.41],
  [2019, 3230.78, 58.50, 1517.27, 61.06],
  [2020, 3756.07, 58.28, 1887.6, 48.52],
  [2021, 4766.18, 60.40, 1820, 75.21],
  [2022, 3839.50, 66.92, 1812, 80.26],
  [2023, 4769.83, 70.30, 2062.4, 71.65],
  [2024, 5881.63, 74.00, 2624, 71.72],
  [2025, 6850, 76.00, 4800, 65.00],
  [2026, 7580.07, 76.00, 3875, 104.12],
];

// Historical retired 1-month daily panel arrays (kept for archival parity with metrics.js)
export const D_labels: readonly string[] = [
  '12 Oct', '13', '14', '15', '16', '19', '20', '21', '22', '23', '26',
  '27', '28', '29', '30', '2 Nov', '3', '4', '5', '6', '9', '10',
];
export const D_sp: readonly number[] = [
  7807.24, 7805.45, 7718.94, 7744.06, 7659.44, 7690.73, 7712.57, 7757.17,
  7663.43, 7623.68, 7676.77, 7722.60, 7743.98, 7720.39, 7580.07, 7541.40,
  7568.92, 7688.62, 7353.73, 7376.86, 7549.94, 7520.93,
];
export const D_div: readonly number[] = [
  82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43,
  82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43, 82.43,
  82.43, 82.43, 82.43, 82.43, 82.43, 82.43,
];
export const D_gold: readonly number[] = [
  4171.69, 4157.95, 4105.70, 4170.87, 4165.50, 4140.87, 4124.94, 4140.97,
  4024.23, 3995.80, 4017.07, 4060.54, 4067.66, 4021.52, 3875.44, 3947.67,
  3928.50, 4060.02, 4087.71, 4066.63, 4139.84, 4031.33,
];
export const D_oil: readonly number[] = [
  93.74, 94.14, 95.09, 96.50, 99.02, 98.54, 97.82, 97.15,
  99.47, 103.27, 101.76, 99.90, 102.78, 102.00, 104.12, 96.46,
  96.09, 88.12, 90.52, 90.83, 86.85, 86.04,
];
