import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  addLeague, applicationProblems, asFixtureTip, bannedPhrase, formResults, formatOdds, formatPct, formatUnits, handleProblem, initials,
  isLocked, isoToLocal, localToIso, lockTime, locksAtLabel, matchProblem, recordLine, streakLabel, suggestHandle, tipBody,
  tipFormProblems, unitsTone, TIPSTER_MARKETS, type TipForm,
} from "../app/utils/tipsters";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const NOW = Date.UTC(2027, 2, 10, 12, 0);
const localIn = (min: number) => isoToLocal(new Date(NOW + min * 60_000).toISOString());
const form = (o: Partial<TipForm> = {}): TipForm => ({ match: "Arsenal vs Chelsea", league: "Premier League", kickoffLocal: localIn(120), category: "Full Time", pick: "Home win", odds: "1.85", reasoning: "", ...o });

describe("banned wording (same list as the API)", () => {
  it.each(["Sure win", "sure-odds", "GUARANTEED", "I guarantee", "100% banker", "100 percent", "fixed match", "fixed matches", "no loss", "risk free", "risk-free", "sure_win"])("refuses %p", (t) => {
    expect(bannedPhrase(t)).not.toBeNull();
  });
  it.each(["Arsenal to win", "100 goals this season", "Guarantor Park"])("allows %p", (t) => expect(bannedPhrase(t)).toBeNull());
  it("checks several texts", () => expect(bannedPhrase("ok", undefined, "a RISK FREE pick")).toBe("risk free"));
});

describe("handles and applications", () => {
  it("handle rules", () => {
    expect(handleProblem("kofi_tips")).toBeNull();
    expect(handleProblem("Kofi")).toMatch(/lowercase/);
    expect(handleProblem("ab")).toMatch(/3 to 24/);
    expect(handleProblem("admin")).toMatch(/reserved/);
    expect(handleProblem("success-secrets-bet")).toMatch(/reserved/);
    expect(handleProblem("sure_win")).toMatch(/sure win/);
  });
  it("suggests a handle from the display name", () => {
    expect(suggestHandle("Kofi Mensah")).toBe("kofi_mensah");
    expect(suggestHandle("  Ámà  B. ")).toBe("ama_b");
    expect(suggestHandle("x".repeat(40))).toHaveLength(24);
  });
  it("application problems", () => {
    expect(applicationProblems({ handle: "kofi", displayName: "Kofi", bio: "", leagues: [] })).toEqual({});
    const p = applicationProblems({ handle: "Ko", displayName: "K", bio: "Guaranteed wins", leagues: Array(11).fill("L") });
    expect(Object.keys(p).sort()).toEqual(["bio", "displayName", "handle", "leagues"]);
    // a fixed handle (after approval) is not checked
    expect(applicationProblems({ handle: "", displayName: "Kofi", bio: "", leagues: [] }, true)).toEqual({});
  });
  it("adds leagues without duplicates, up to 10", () => {
    expect(addLeague(["Premier League"], " premier  league ")).toEqual(["Premier League"]);
    expect(addLeague([], "  La Liga ")).toEqual(["La Liga"]);
    const ten = Array.from({ length: 10 }, (_, i) => `L${i}`);
    expect(addLeague(ten, "Serie A")).toBe(ten);
  });
});

describe("lock window", () => {
  const ko = new Date(NOW + 30 * 60_000).toISOString();
  it("locks 5 minutes before kickoff and stays locked", () => {
    expect(isLocked(ko, NOW)).toBe(false);
    expect(isLocked(ko, NOW + 24 * 60_000)).toBe(false);
    expect(isLocked(ko, NOW + 25 * 60_000)).toBe(true);
    expect(isLocked(ko, NOW + 90 * 60_000)).toBe(true);
  });
  it("lock time and label", () => {
    expect(lockTime("2027-03-10T15:00:00Z").toISOString()).toBe("2027-03-10T14:55:00.000Z");
    expect(locksAtLabel("2027-03-10T15:00:00Z", "UTC")).toBe("Locks at 14:55");
    expect(locksAtLabel("2027-03-10T15:00:00Z", "Africa/Nairobi")).toBe("Locks at 17:55");
  });
});

describe("tip form", () => {
  it("a valid tip has no problems and becomes an API body", () => {
    expect(tipFormProblems(form(), NOW)).toEqual({});
    const b = tipBody(form({ odds: "2,10", match: " Arsenal  vs  Chelsea ", reasoning: "  " }));
    expect(b).toMatchObject({ match: "Arsenal vs Chelsea", odds: 2.1, category: "Full Time", pick: "Home win" });
    expect(b).not.toHaveProperty("reasoning");
    expect(new Date(b.kickoffTime).getTime()).toBe(NOW + 120 * 60_000);
  });
  it.each([
    [{ match: "Arsenal" }, "match"],
    [{ match: "Arsenal vs arsenal" }, "match"],
    [{ league: "" }, "league"],
    [{ kickoffLocal: localIn(4) }, "kickoffLocal"],
    [{ kickoffLocal: localIn(15 * 24 * 60) }, "kickoffLocal"],
    [{ kickoffLocal: "" }, "kickoffLocal"],
    [{ pick: "Over 2.5" }, "pick"],
    [{ odds: "1.09" }, "odds"],
    [{ odds: "20.01" }, "odds"],
    [{ odds: "1.855" }, "odds"],
    [{ odds: "abc" }, "odds"],
    [{ reasoning: "x".repeat(1001) }, "reasoning"],
    [{ reasoning: "sure win today" }, "reasoning"],
  ])("flags %p", (o, key) => {
    expect(Object.keys(tipFormProblems(form(o as Partial<TipForm>), NOW))).toContain(key);
  });
  it("offers exactly the seven stage-1 picks", () => {
    expect(TIPSTER_MARKETS.flatMap((m) => m.picks)).toEqual(["Home win", "Draw", "Away win", "Over 2.5", "Under 2.5", "Both teams to score: Yes", "Both teams to score: No"]);
  });
  it("match must be Home vs Away", () => {
    expect(matchProblem("Hearts of Oak v Kotoko")).toBeNull();
    expect(matchProblem("Hearts")).not.toBeNull();
  });
  it("local input round trip", () => {
    const iso = new Date(NOW).toISOString();
    expect(localToIso(isoToLocal(iso))).toBe(iso);
    expect(localToIso("nope")).toBeNull();
  });
});

describe("stats formatting", () => {
  it("units with a sign and a true minus", () => {
    expect(formatUnits(4.345)).toBe("+4.35u");
    expect(formatUnits(-2)).toBe("\u22122.00u");
    expect(formatUnits(0.001)).toBe("0.00u");
    expect(unitsTone(1)).toBe("text-won");
    expect(unitsTone(-0.5)).toBe("text-lost");
    expect(unitsTone(0)).toBe("text-fg");
  });
  it("percentages and odds, with a dash when unknown", () => {
    expect(formatPct(66.7)).toBe("66.7%");
    expect(formatPct(12.5, true)).toBe("+12.5%");
    expect(formatPct(-3.25, true)).toBe("\u22123.3%");
    expect(formatPct(null)).toBe("\u2013");
    expect(formatOdds(2.1)).toBe("2.10");
    expect(formatOdds(null)).toBe("\u2013");
  });
  it("form letters (newest first) become FormStrip results (newest last)", () => {
    expect(formResults(["W", "L", "V"])).toEqual(["void", "lost", "won"]);
  });
  it("streak and record lines", () => {
    expect(streakLabel({ type: "W", count: 3 })).toBe("3 wins");
    expect(streakLabel({ type: "L", count: 1 })).toBe("1 loss");
    expect(streakLabel(null)).toBe("\u2013");
    expect(recordLine({ won: 12, lost: 8, void: 0 })).toBe("12 won, 8 lost");
    expect(recordLine({ won: 1, lost: 0, void: 2 })).toBe("1 won, 0 lost, 2 void");
  });
  it("initials", () => {
    expect(initials("Kofi Mensah")).toBe("KM");
    expect(initials("kofi")).toBe("K");
    expect(initials(" ")).toBe("?");
  });
  it("fixture shape is always free", () => {
    expect(asFixtureTip({ id: "1", kickoffTime: "2027-03-10T15:00:00Z", isVip: true } as any).isVip).toBe(false);
  });
});

describe("wiring", () => {
  it("tipster pages: list cached like /tips, private pages client-only, no wildcard cache on /tipsters/**", () => {
    const cfg = read("nuxt.config.ts");
    expect(cfg).toMatch(/"\/tipsters": \{ swr: 60 \}/);
    expect(cfg).toMatch(/"\/tipsters\/apply": \{ ssr: false, headers: PRIVATE \}/);
    expect(cfg).toMatch(/"\/tipster": \{ ssr: false, headers: PRIVATE \}/);
    expect(cfg).not.toMatch(/"\/tipsters\/\*\*"/);
  });
  it("tipster lists never link to house tip pages or offer predictions", () => {
    for (const p of ["app/pages/tipsters/[handle].vue", "app/pages/tipster.vue"]) {
      const src = read(p);
      for (const m of src.matchAll(/<TipsFixtureList[^>]*>/g)) expect(m[0]).toContain(':house="false"');
      for (const m of src.matchAll(/<TipsFixtureRow[^>]*>/g)) expect(m[0]).toMatch(/:link="false" :predictable="false"/);
    }
  });
  it("nav, footer, account menu, admin nav and terms mention tipsters", () => {
    expect(read("app/layouts/default.vue")).toMatch(/to: "\/tipsters", label: "Tipsters"/);
    expect(read("app/layouts/default.vue")).toContain("Become a tipster");
    expect(read("app/components/ui/Footer.vue")).toContain('{ to: "/tipsters", label: "Tipsters" }');
    expect(read("app/layouts/admin.vue")).toContain('to: "/admin/tipsters"');
    expect(read("app/pages/terms.vue")).toMatch(/Tipsters<\/h2>.*own opinion.*settled by Success Secrets Bet.*can lose/s);
    expect(read("app/utils/sitemap.ts")).toContain('loc: "/tipsters"');
  });
  it("every icon name used by tipster files is in the UiIcon map", () => {
    const map = read("app/components/ui/UiIcon.vue");
    const files = ["app/pages/tipsters/index.vue", "app/pages/tipsters/[handle].vue", "app/pages/tipsters/apply.vue", "app/pages/tipster.vue", "app/pages/admin/tipsters.vue", "app/components/admin/TipsterDrawer.vue", "app/components/tipsters/Rules.vue", "app/components/tipsters/Row.vue", "app/layouts/admin.vue"];
    for (const f of files) {
      const src = read(f);
      const names = [...src.matchAll(/(?:\bname|icon)="([a-zA-Z]+)"/g), ...src.matchAll(/icon: "([a-zA-Z]+)"/g)].map((m) => m[1]);
      for (const n of names) expect(map, `${f}: ${n}`).toMatch(new RegExp(`\\b${n}: "lucide:`));
    }
  });
});
