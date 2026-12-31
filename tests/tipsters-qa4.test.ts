// Fourth QA pass: same-kickoff hedging warnings, the 36-hour team window in the rules, and which admin acted (admin
// drawer only; public pages still say "admin").
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editLine, sameKickoffLine, settleFlagLine } from "../app/utils/tipsters";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const at = "2027-01-10T15:00:00Z";

describe("same-kickoff warnings (H1)", () => {
  it("reads N tips at the same kickoff: check for hedging", () => {
    expect(sameKickoffLine(3)).toBe("3 tips at the same kickoff (within 15 minutes): check for hedging");
    expect(settleFlagLine({ kind: "same-kickoff", source: "own", kickoffTime: at, count: 3 })).toMatch(/^3 tips at the same kickoff \(within 15 minutes\): check for hedging \(.+ GMT\)$/);
  });
  it("keeps the other flag lines and names the tipster's own tips", () => {
    expect(settleFlagLine({ kind: "kickoff-differs", source: "house", kickoffTime: at })).toMatch(/^A house tip has this match with a different kickoff: .+ GMT$/);
    expect(settleFlagLine({ kind: "posted-near-kickoff", source: "tipster", kickoffTime: at })).toMatch(/^Another tipster has a kickoff within 2 hours/);
    expect(settleFlagLine({ kind: "posted-near-kickoff", source: "own", kickoffTime: at })).toMatch(/^This tipster's other tip has/);
  });
  it("the settle page and the drawer use them", () => {
    expect(read("app/pages/admin/tips/pending.vue")).toContain("settleFlagLine");
    const drawer = read("app/components/admin/TipsterDrawer.vue");
    expect(drawer).toContain("detail.sameKickoff");
    expect(drawer).toContain("sameKickoffLine(g.count)");
  });
});

describe("36-hour team window (M2)", () => {
  it("the rules and terms say 36 hours", () => {
    expect(read("app/components/tipsters/Rules.vue")).toContain("36 hours");
    expect(read("app/pages/terms.vue")).toContain("one tip per team within 36 hours");
    expect(read("app/components/tipsters/Rules.vue")).not.toContain("60 hours");
  });
});

describe("which admin acted (Low)", () => {
  it("the drawer data names the admin", () => {
    expect(editLine({ by: "admin", field: "odds", from: 2.5, to: 1.85, at, adminName: "ops@example.com" }).label).toBe("Odds changed by ops@example.com");
    expect(editLine({ by: "admin", field: "reasoningHidden", from: false, to: true, at, adminName: "ops@example.com" }).label).toBe("Reasoning hidden by ops@example.com");
    expect(editLine({ by: "admin", field: "strike", from: false, to: true, at, adminName: "ops@example.com" })).toEqual({ label: "Voided with a strike by ops@example.com", from: "", to: "" });
  });
  it("public data has no admin name, so it says admin", () => {
    expect(editLine({ by: "admin", field: "odds", from: 2.5, to: 1.85, at }).label).toBe("Odds changed by admin");
    expect(editLine({ by: "tipster", field: "reasoning", from: "a", to: "b", at }).label).toBe("Reasoning changed by the tipster");
  });
  it("profile decisions in the drawer show who decided", () => {
    expect(read("app/components/admin/TipsterDrawer.vue")).toContain("by {{ e.adminName }}");
  });
});
