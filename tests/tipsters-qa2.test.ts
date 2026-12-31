import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fixtureKey, normalizeText } from "../app/utils/tipster-text";
import {
  RANKED_MIN_SETTLED, SORT_OPTIONS, canWithdraw, displayNameProblem, editLine, handleProblem, textProblem, withdrawableUntil,
} from "../app/utils/tipsters";

// The second QA pass (tipsters-qa2): the client mirror of the API text checks blocks the same bypasses and lets the
// same false positives through; the API runs the full list again (backend tipster-text-qa2.spec.ts).
const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("QA2 bypasses are blocked on the client too", () => {
  it.each([
    "sure\u2062win", "sure \u034Fwin", "sure\u180Ewin", "sure\u3164win", "SURE W\u0399N", "\uA731ure win", "su\u0336re win",
    "\u202Eniw erus", "guarant\u00E9ed result", "garanteed result", "gauranteed", "1OO% safe", "hundred percent safe", "100pc sure",
    "\u{1F4AF} pick", "this cannot loose", "sure odd of the day", "dead cert", "fix match today", "surest win", "sure-win", "\u0455\u0443r\u0435 win",
    "call 0 2 4 4 1 2 3 4 5 6", "02-44-12-34-56", "024 four one two 3456", "\u0660\u0662\u0664\u0664\u0661\u0662\u0663\u0664\u0665\u0666",
    "\u0966\u0968\u096A\u096A\u0967\u0968\u0969\u096A\u096B\u096C", "john at gmail dot com", "mytips dot com", "t\u3002me/mytips", "mytips\u3002com",
    "mytips.c0m", "linktr.ee/mytips", "goo.gl/abc12", "mytips.africa", "tg: mytipsgroup", "join my telegrams", "telegram_vip",
    "T E L E G R A M", "watsap me", "IG: john_tips", "@ john_tips", "\u202Emoc.liamg@nhoj", "\u202Emoc.spitym", "hxxps://mytips",
    "Official Success Secrets Bet VIP pick", "S.S.B official", "SSBTips",
  ])("blocks %j", (t) => expect(textProblem(t)).not.toBeNull());
});

describe("QA2 false positives pass", () => {
  it.each([
    "Over 2.5 goals looks likely, both sides average 3.1 per game", "They won 2-1 last week and 3-0 at home", "Kickoff 2027-01-02 at 15:00",
    "Last met on 12/11/2026", "I am not sure, but the win looks fair value", "They score in 80% of home games", "After 100 games in charge",
    "xG 1.85 vs 0.92 over the last 5, 7 clean sheets in 12", "Bankers Row FC", "Some risk, free kicks are their strength",
    "No loss in their last 5 away games", "Kickoff 19.45 GMT", "Goals in minutes 75-90: 12 of 20", "Record 10-4-3-12-5-9 over seasons",
    "Attendance 54,123 at Emirates", "Last three: 3-1 2-0 1-1", "Arsenal @ home",
  ])("allows %j", (t) => expect(textProblem(t)).toBeNull());
});

describe("names and handles that look like the site", () => {
  it.each(["Success Bet King", "S.S.B Tips", "Succes Secret Bet"])("display name %j", (n) => expect(displayNameProblem(n)).not.toBeNull());
  it.each(["successbet_gh", "ssbtips", "sucesssecretsbet"])("handle %j", (h) => expect(handleProblem(h)).not.toBeNull());
  it("ordinary names pass", () => expect(displayNameProblem("Kofi Mensah")).toBeNull());
});

describe("normaliser and fixture key", () => {
  it("maps digits, strips invisibles, reads Greek capitals", () => {
    expect(normalizeText("\u0660\u0661 a\u200Bb SURE W\u0399N")).toBe("01 ab sure win");
  });
  it("one key per match, whatever the order or affixes", () => {
    expect(fixtureKey("Arsenal FC vs Chelsea")).toBe(fixtureKey("Chelsea v Arsenal"));
    expect(fixtureKey("Arsenal vs Chelsea")).not.toBe(fixtureKey("Arsenal vs Spurs"));
  });
});

describe("withdrawing, ranking and the edit log", () => {
  const posted = "2027-03-10T12:00:00Z";
  const kickoff = "2027-03-10T18:00:00Z";
  it("a tip can be withdrawn for 10 minutes after posting, never after the lock", () => {
    expect(withdrawableUntil(posted, kickoff).toISOString()).toBe("2027-03-10T12:10:00.000Z");
    expect(withdrawableUntil(posted, "2027-03-10T12:08:00Z").toISOString()).toBe("2027-03-10T12:03:00.000Z");
    const t = { postedAt: posted, kickoffTime: kickoff, status: "pending" };
    expect(canWithdraw(t, Date.parse("2027-03-10T12:09:00Z"))).toBe(true);
    expect(canWithdraw(t, Date.parse("2027-03-10T12:11:00Z"))).toBe(false);
    expect(canWithdraw({ ...t, status: "won" }, Date.parse("2027-03-10T12:01:00Z"))).toBe(false);
  });
  it("ranking needs 20 settled tips; win rate is the default sort", () => {
    expect(RANKED_MIN_SETTLED).toBe(20);
    expect(SORT_OPTIONS[0].value).toBe("winRate");
    expect(read("app/pages/tipsters/index.vue")).toContain(': "winRate"));');
    expect(read("app/components/tipsters/Row.vue")).toContain("Not ranked yet:");
  });
  it("edit log lines say who changed what", () => {
    expect(editLine({ by: "admin", field: "odds", from: 2.5, to: 1.85, at: posted })).toEqual({ label: "Odds changed by admin", from: "2.50", to: "1.85" });
    expect(editLine({ by: "tipster", field: "reasoning", from: null, to: "Form", at: posted }).from).toBe("(none)");
  });
  it("the profile shows withdrawn tips, admin odds corrections and the change log", () => {
    expect(read("app/pages/tipsters/[handle].vue")).toContain("Withdrawn tips:");
    const notes = read("app/components/tipsters/TipNotes.vue");
    expect(notes).toContain("Odds corrected by admin");
    expect(notes).toContain("Changes after posting");
    expect(notes).toContain("t.reasoning");
  });
  it("the dashboard withdraws instead of deleting", () => {
    const src = read("app/pages/tipster.vue");
    expect(src).toContain("api.tipsters.withdrawTip");
    expect(src).not.toContain("deleteTip");
  });
  it("the settle page asks for the kickoff check, shows warnings and can correct odds", () => {
    const src = read("app/pages/admin/tips/pending.vue");
    expect(src).toContain("Real kickoff was after posting");
    expect(src).toContain("Posted after the match started");
    expect(src).toContain("kickoffConfirmed: true");
    expect(src).toContain("api.adminTipsters.settleChecks");
    expect(src).toContain("api.adminTipsters.correctOdds");
  });
  it("the admin drawer reviews name, bio and league changes together", () => {
    const src = read("app/components/admin/TipsterDrawer.vue");
    expect(src).toContain("api.adminTipsters.approveChanges");
    expect(src).toContain("Waiting profile changes");
  });
});
