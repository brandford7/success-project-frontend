// Fifth QA pass: kickoffs on a 5-minute mark, near-identical kickoffs grouped, hidden reasoning labelled for admins.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KICKOFF_STEP_MSG, blankTipForm, tipFormProblems } from "../app/utils/tipsters";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pad = (n: number) => String(n).padStart(2, "0");
/** a local datetime-local value 2 days ahead at the given minute */
function localAt(minute: number) {
  const d = new Date(Date.now() + 2 * 86_400_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T17:${pad(minute)}`;
}

describe("kickoff on a 5-minute mark (M1)", () => {
  it.each([1, 2, 7, 59])("17:%i is refused with a clear message", (m) => {
    expect(tipFormProblems({ ...blankTipForm(), kickoffLocal: localAt(m) }).kickoffLocal).toBe(KICKOFF_STEP_MSG);
  });
  it.each([0, 5, 30, 55])("17:%i is fine", (m) => {
    expect(tipFormProblems({ ...blankTipForm(), kickoffLocal: localAt(m) }).kickoffLocal).toBeUndefined();
  });
  it("the form hint says so", () => {
    expect(read("app/components/tipsters/TipForm.vue")).toContain("on a 5-minute mark such as 17:00 or 17:05");
  });
});

describe("drawer groups and hidden text (M1, L2)", () => {
  it("the drawer shows the first and last kickoff of a group", () => {
    expect(read("app/components/admin/TipsterDrawer.vue")).toContain("g.lastKickoffTime");
  });
  it("the settle page labels hidden reasoning for admins", () => {
    expect(read("app/pages/admin/tips/pending.vue")).toContain("t.reasoningHiddenAt");
  });
});

describe("dashboard: post form first (owner request)", () => {
  const page = read("app/pages/tipster.vue");
  it("the post section comes before the record and the open tips", () => {
    const post = page.indexOf('aria-labelledby="post-h"');
    expect(post).toBeGreaterThan(0);
    expect(post).toBeLessThan(page.indexOf('aria-labelledby="my-record-h"'));
    expect(post).toBeLessThan(page.indexOf('aria-labelledby="open-h"'));
  });
  it("phones get one collapsed Post a tip button that expands; the rules stay next to the form", () => {
    expect(page).toContain(':aria-expanded="postOpen"');
    expect(page).toContain('aria-controls="post-panel"');
    expect(page).toContain("const postOpen = ref(false)");
    expect(page).toContain("All tipster rules");
  });
});
