// Third QA pass: the client mirror of the API text filter catches the same bypasses, passes the same false positives,
// shows times in GMT until the viewer's zone is known (no hydration mismatch), and shows hidden reasoning honestly.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { displayNameProblem, editLine, handleProblem, stampLabel, textProblem, timeLabel, tipFormProblems, blankTipForm } from "../app/utils/tipsters";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("QA3 bypasses are blocked on the client", () => {
  it.each([
    "Call O244l23456", "024_412_3456", "mytips . com", "mytips(.)com", "mytips[.]com", "mytips,com", "mytips.click", "x.com/johntips",
    "johntips@gmail,com", "johntips at gmail full stop com", "Whats App me", "find me on tele gram", "teIegram channel", "telegarm channel",
    "follow @odds.king", "guaran teed winner", "shure win", "suuure win", "\u0455\u0443r\u0435 win", "100\u066A sure win", "we never lose",
    "lock of the week", "Tip from S S B", "S_S_B pick", "Official pick from Success Secrets",
  ])("blocks %p", (t) => {
    expect(textProblem(t)).not.toBeNull();
  });
});

describe("QA3 false positives pass on the client", () => {
  it.each([
    "Best record of the 2024/2025 season", "Kickoff 15:00 2.10", "Good form.In their last 5 they won 4", "They won.So I back them",
    "St.Pauli vs Hamburg", "Liverpool @ Anfield is a fortress", "Napoli @ Inter tonight", "Saka 100% fit", "Saka is 100 per cent fit again",
    "Not sure, bet small on this", "Not sure. Win for City looks likely", "Vibergs IF", "The Telegraph Cup", "The coach fixed match fitness issues",
    "Low risk, free kicks are their strength", "Atl.MG are strong at home", "1860 Munich vs 1899 Hoffenheim",
  ])("allows %p", (t) => {
    expect(textProblem(t)).toBeNull();
  });
  it.each(["Arsenal Supporter Tips", "Unofficial Picks", "Badminton Ben", "Moderate Mo"])("allows the display name %p", (n) => {
    expect(displayNameProblem(n)).toBeNull();
  });
  it.each(["steamtips", "badmintonpro"])("allows the handle %p", (h) => {
    expect(handleProblem(h)).toBeNull();
  });
});

describe("length and fields read together", () => {
  it("refuses text that grows more than twice when normalised", () => {
    expect(textProblem("\u2177".repeat(300))).toMatch(/special characters/);
  });
  it("finds a phone number split between the league and the reasoning", () => {
    const f = { ...blankTipForm(), match: "Arsenal vs Chelsea", league: "Premier League 0244", reasoning: "412 3456 call" };
    expect(tipFormProblems(f).reasoning).toMatch(/phone numbers/);
  });
});

describe("times: GMT until the viewer's zone is known", () => {
  it("labels the zone", () => {
    expect(stampLabel("Edited", "2027-01-05T23:30:00Z")).toBe("Edited 5 Jan, 23:30 GMT");
    expect(timeLabel("2027-01-05T14:05:00Z")).toBe("14:05 GMT");
  });
  it("tipster pages use no zone-less toLocale formatting", () => {
    for (const f of ["app/pages/tipster.vue", "app/components/tipsters/TipNotes.vue", "app/utils/tipsters.ts"]) expect(read(f)).not.toMatch(/toLocale(?:Time|Date)?String\(/);
  });
});

describe("hidden reasoning", () => {
  it("the log says it was hidden by admin, with no old text", () => {
    expect(editLine({ by: "admin", field: "reasoningHidden", from: false, to: true, at: "2027-01-05T14:05:00Z" })).toEqual({ label: "Reasoning hidden by admin", from: "", to: "" });
  });
  it("the tip notes show the notice and long reasoning wraps", () => {
    const notes = read("app/components/tipsters/TipNotes.vue");
    expect(notes).toContain("Reasoning hidden by admin");
    expect(notes).toMatch(/whitespace-pre-line break-words/);
    expect(read("app/components/admin/TipsterDrawer.vue")).toContain("Hide reasoning");
  });
});
