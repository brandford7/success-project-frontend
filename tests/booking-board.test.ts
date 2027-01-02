import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { activePartnerId, boardPartners, boardTitles, dayPart, mergeSlips, type Slip } from "../app/utils/booking";

const tip = (id: string, hh: number, odds = 1.5) => ({ id, match: `${id} vs X`, league: "L", pick: "Home win", odds, kickoffTime: new Date(2027, 0, 2, hh, 0).toISOString() });
const partner = (id: string) => ({ id, name: id.toUpperCase(), slug: id, logoUrl: null, logoWidth: null, logoHeight: null, promoCode: null });
const slip = (key: string, label: string, tips: ReturnType<typeof tip>[], partners: string[], isVip = false): Slip => ({
  key, label, isVip, totalOdds: null, validUntil: tips[0]!.kickoffTime, tips,
  codes: partners.map((p) => ({ id: `${key}-${p}`, code: `C${key}${p}`.toUpperCase().slice(0, 12), partner: partner(p), clickUrl: `/api/go/${p}?p=booking` })),
});

describe("booking board", () => {
  it("merges a bookmaker's partial code into the full slip with the same label", () => {
    const full = slip("a", "Sat 15:00 slip 1", [tip("t1", 15), tip("t2", 15), tip("t3", 15), tip("t4", 15)], ["x", "m", "b"]);
    const part = slip("b", "Sat 15:00 slip 1", [tip("t1", 15), tip("t2", 15), tip("t3", 15)], ["f"]);
    const out = mergeSlips([part, full]);
    expect(out).toHaveLength(1);
    expect(out[0]!.tips.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(out[0]!.codes.map((c) => c.partner.id)).toEqual(["x", "m", "b", "f"]);
    expect(out[0]!.codes.find((c) => c.partner.id === "f")!.tipIds).toHaveLength(3);
    expect(out[0]!.combinedOdds).toBe(5.06);
  });
  it("keeps different labels, VIP and non-overlapping tips apart, ordered by first kick-off", () => {
    const out = mergeSlips([
      slip("e", "Evening", [tip("t5", 20), tip("t6", 20), tip("t7", 21)], ["x"]),
      slip("a", "Afternoon", [tip("t1", 15), tip("t2", 15), tip("t3", 16)], ["x"]),
      slip("v", "Afternoon", [tip("t1", 15), tip("t2", 15)], ["x"], true),
      slip("o", "Afternoon", [tip("t8", 17), tip("t9", 17), tip("t10", 17)], ["x"]),
    ]);
    expect(out.map((s) => s.key)).toEqual(["a", "v", "o", "e"]);
  });
  it("titles by part of day, numbered when two share one, with the day when not today", () => {
    const now = new Date(2027, 0, 2, 9, 0);
    const mk = (d: number, hh: number) => ({ tips: [{ ...tip("t", hh), kickoffTime: new Date(2027, 0, d, hh, 0).toISOString() }] });
    expect(boardTitles([mk(2, 11), mk(2, 15), mk(2, 16), mk(2, 19), mk(3, 20)], now)).toEqual(["Morning", "Afternoon 1", "Afternoon 2", "Evening", "Tomorrow evening"]);
    expect(boardTitles([mk(4, 15)], now)[0]).toMatch(/^Mon 4 Jan, afternoon$/);
    expect(dayPart(new Date(2027, 0, 2, 22))).toBe("Late");
  });
  it("picker falls back to the first bookmaker when the saved one is not on the board", () => {
    const slips = mergeSlips([slip("a", "A", [tip("t1", 15)], ["x", "m"])]);
    const ps = boardPartners(slips);
    expect(activePartnerId(ps, "m")).toBe("m");
    expect(activePartnerId(ps, "gone")).toBe("x");
    expect(activePartnerId([], null)).toBeNull();
  });
  it("the board shows every slip on home/today/dashboard (no single-slip cap) and states the combined bet honestly", () => {
    const src = readFileSync("app/components/promo/SlipRow.vue", "utf8");
    expect(src).toMatch(/max: 12/);
    expect(src).toMatch(/One combined bet: every tip must win\./);
    expect(src).toMatch(/Code works until/);
    expect(readFileSync("app/components/tips/FixtureRow.vue", "utf8")).toMatch(/In \{\{ inSlip\.title \}\} code/);
  });
});
