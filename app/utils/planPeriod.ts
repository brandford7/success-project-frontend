import type { Plan } from "~/types/billing";
import { plural } from "./format";

export type PeriodUnit = "day" | "week" | "month" | "year";

/**
 * A plan's period in the words people use. The backend has no "week" interval (its plan interval is a database enum
 * of day/month/year), so the weekly plan is stored as 7 days; show it as "1 week" (and 14 days as "2 weeks").
 */
export function planPeriod(p: Pick<Plan, "interval" | "intervalCount">): { unit: PeriodUnit; count: number } {
  const n = p.intervalCount || 1;
  const unit = String(p.interval) as PeriodUnit;
  if (unit === "day" && n % 7 === 0) return { unit: "week", count: n / 7 };
  return { unit, count: n };
}

/** "a week", "3 months": for "GHS 80 a week" / "GHS 500 for 3 months". */
export function periodPhrase(p: Pick<Plan, "interval" | "intervalCount">): string {
  const { unit, count } = planPeriod(p);
  return count > 1 ? `for ${plural(unit, count)}` : `a ${unit}`;
}

/** Approximate months covered, for sorting plans by length. */
export function periodMonths(p: Pick<Plan, "interval" | "intervalCount">): number {
  const { unit, count } = planPeriod(p);
  return unit === "day" ? count / 30 : unit === "week" ? (count * 7) / 30 : unit === "year" ? count * 12 : count;
}
