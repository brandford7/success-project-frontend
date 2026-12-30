import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { planPeriod, periodPhrase, periodMonths } from "../app/utils/planPeriod";

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");
const plan = (interval: string, intervalCount: number) => ({ interval, intervalCount }) as any;

describe("plan periods", () => {
  it("shows a 7-day plan as one week, and 14 days as two weeks", () => {
    expect(planPeriod(plan("day", 7))).toEqual({ unit: "week", count: 1 });
    expect(planPeriod(plan("day", 14))).toEqual({ unit: "week", count: 2 });
    expect(planPeriod(plan("day", 1))).toEqual({ unit: "day", count: 1 });
    expect(planPeriod(plan("month", 3))).toEqual({ unit: "month", count: 3 });
  });

  it("builds natural price phrases", () => {
    expect(periodPhrase(plan("day", 7))).toBe("a week");
    expect(periodPhrase(plan("day", 1))).toBe("a day");
    expect(periodPhrase(plan("month", 3))).toBe("for 3 months");
    expect(periodPhrase(plan("year", 1))).toBe("a year");
  });

  it("orders plans by length", () => {
    const order = [plan("year", 1), plan("day", 7), plan("month", 3), plan("day", 1), plan("month", 1)].sort((a, b) => periodMonths(a) - periodMonths(b));
    expect(order.map((p) => `${p.interval}${p.intervalCount}`)).toEqual(["day1", "day7", "month1", "month3", "year1"]);
  });

  it("the pricing page headlines daily, weekly, monthly and 3-month", () => {
    const src = read("app/pages/vip/pricing.vue");
    expect(src).toContain('const HEADLINE = [["day", 1], ["week", 1], ["month", 1], ["month", 3]] as const;');
    expect(src).toContain("lg:grid-cols-4");
  });
});
