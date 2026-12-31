// Display helpers for the profit record on /results (tested in tests/profit.test.ts). The figures come from the API
// (GET /tips/statistics -> profit): a flat 1-unit stake at the odds shown when each tip was posted.
// Losses are always shown with a minus sign; rates follow the site rule of 30 settled tips (utils/hubs.ts).

export const MIN_RATE_SAMPLE = 30;

const num = (n: number, dp = 2) => new Intl.NumberFormat("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp }).format(Math.abs(n));
const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "\u2212" : "");

/** 1.5 -> "+1.50", -3 -> "−3.00", 0 -> "0.00" (a real minus sign, never hidden). */
export function formatProfitUnits(n: number): string {
  return `${sign(n)}${num(n)}`;
}

/** "+1.50 units", "−1.00 unit" is still "units" except exactly 1. */
export function unitsLabel(n: number): string {
  return `${formatProfitUnits(n)} ${Math.abs(n) === 1 ? "unit" : "units"}`;
}

/** ROI or win rate as "+10.4%" / "−3.2%" (1 dp for reading; the API keeps 2 dp). */
export function formatProfitPct(n: number, signed = true): string {
  return `${signed ? sign(n) : ""}${num(n, 1)}%`;
}

/** A rate is shown only from 30 settled tips (won + lost); null = show a dash. */
export function rateOrNull(value: number, settled: number, signed = true): string | null {
  return settled >= MIN_RATE_SAMPLE ? formatProfitPct(value, signed) : null;
}

/** "2026-12" -> "Dec 2026" */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** One honest summary sentence. */
export function profitLine(s: { tips: number; won: number; lost: number; void: number; settled: number; profit: number; roi: number; avgOdds: number }): string {
  if (!s.tips) return "No settled tips yet.";
  const parts = [`${unitsLabel(s.profit)} from ${s.tips} settled ${s.tips === 1 ? "tip" : "tips"} (${s.won} won, ${s.lost} lost, ${s.void} void)`];
  const roi = rateOrNull(s.roi, s.settled);
  if (roi) parts.push(`ROI ${roi}`);
  if (s.settled) parts.push(`average odds ${s.avgOdds.toFixed(2)}`);
  return `${parts.join(", ")}.`;
}

export const FORM_LETTER = { won: "W", lost: "L", void: "V" } as const;
