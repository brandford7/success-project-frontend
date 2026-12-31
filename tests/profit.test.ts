import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { formatProfitPct, formatProfitUnits, monthLabel, profitLine, rateOrNull, unitsLabel } from "../app/utils/profit";

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");

describe("profit display", () => {
  it("signs units with a real minus and never drops a loss", () => {
    expect(formatProfitUnits(1.5)).toBe("+1.50");
    expect(formatProfitUnits(-3)).toBe("\u22123.00");
    expect(formatProfitUnits(0)).toBe("0.00");
    expect(unitsLabel(-1)).toBe("\u22121.00 unit");
    expect(unitsLabel(12.45)).toBe("+12.45 units");
  });

  it("percentages to 1 dp, rates only from 30 settled tips", () => {
    expect(formatProfitPct(10.44)).toBe("+10.4%");
    expect(formatProfitPct(-36.33)).toBe("\u221236.3%");
    expect(rateOrNull(60, 29)).toBeNull();
    expect(rateOrNull(60, 30, false)).toBe("60.0%");
  });

  it("month labels", () => {
    expect(monthLabel("2026-12")).toBe("Dec 2026");
    expect(monthLabel("2027-01")).toBe("Jan 2027");
  });

  it("summary line matches the numbers, including a losing record", () => {
    expect(profitLine({ tips: 6, won: 3, lost: 2, void: 1, settled: 5, profit: 0.45, roi: 9, avgOdds: 1.96 })).toBe(
      "+0.45 units from 6 settled tips (3 won, 2 lost, 1 void), average odds 1.96.",
    );
    expect(profitLine({ tips: 40, won: 15, lost: 25, void: 0, settled: 40, profit: -6.4, roi: -16, avgOdds: 1.9 })).toBe(
      "\u22126.40 units from 40 settled tips (15 won, 25 lost, 0 void), ROI \u221216.0%, average odds 1.90.",
    );
    expect(profitLine({ tips: 0, won: 0, lost: 0, void: 0, settled: 0, profit: 0, roi: 0, avgOdds: 0 })).toBe("No settled tips yet.");
  });

  it("the results page carries the honest note and no promise words", () => {
    const src = read("app/pages/results.vue");
    expect(src).toContain("Profit is in units at a flat 1-unit stake, using the odds shown when each tip was posted. Past results don't guarantee future results.");
    expect(src).not.toMatch(/\b(sure win|guaranteed|100%)/i);
  });
});
