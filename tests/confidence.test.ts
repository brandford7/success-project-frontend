import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isLowerConfidence } from "../app/utils/confidence";

describe("lower confidence label", () => {
  it("free house tips whose write-up starts with the prefix", () => {
    expect(isLowerConfidence({ reasoning: "Lower confidence pick. Sakhnin have...", isVip: false })).toBe(true);
    expect(isLowerConfidence({ reasoning: "  Lower confidence pick. x" })).toBe(true);
  });
  it("not for normal write-ups, VIP tips, missing text or the phrase mid-text", () => {
    expect(isLowerConfidence({ reasoning: "Brighton have scored 21 at home.", isVip: false })).toBe(false);
    expect(isLowerConfidence({ reasoning: "Lower confidence pick. x", isVip: true })).toBe(false);
    expect(isLowerConfidence({ reasoning: null })).toBe(false);
    expect(isLowerConfidence(null)).toBe(false);
    expect(isLowerConfidence({ reasoning: "Strong pick, not a Lower confidence pick." })).toBe(false);
  });
  it("is shown in the fixture row and on the tip page", () => {
    const row = fs.readFileSync(path.resolve(__dirname, "../app/components/tips/FixtureRow.vue"), "utf8");
    const page = fs.readFileSync(path.resolve(__dirname, "../app/pages/tips/[id].vue"), "utf8");
    expect(row).toMatch(/v-if="lower"[^>]*>Lower confidence</);
    expect(page).toMatch(/isLowerConfidence\(tip\)/);
  });
});
