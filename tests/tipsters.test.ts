import { bannedPhrase, contactProblem } from "../app/utils/tipster-text";
import { sitemapEntries } from "../app/utils/sitemap";
import { displayNameProblem, roundTo, tipEditBody, tipEditProblems, stampLabel, applicationProblems as appProblems } from "../app/utils/tipsters";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  addLeague, applicationProblems, asFixtureTip, formResults, formatOdds, formatPct, formatUnits, handleProblem, initials,
  isLocked, isoToLocal, localToIso, lockTime, locksAtLabel, matchProblem, recordLine, streakLabel, suggestHandle, tipBody,
  tipFormProblems, unitsTone, TIPSTER_MARKETS, type TipForm,
} from "../app/utils/tipsters";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const NOW = Date.UTC(2027, 2, 10, 12, 0);
const localIn = (min: number) => isoToLocal(new Date(NOW + min * 60_000).toISOString());
const form = (o: Partial<TipForm> = {}): TipForm => ({ match: "Arsenal vs Chelsea", league: "Premier League", kickoffLocal: localIn(120), category: "Full Time", pick: "Home win", odds: "1.85", reasoning: "", ...o });

describe("banned wording (same list as the API)", () => {
  it.each(["Sure win", "sure-odds", "GUARANTEED", "I guarantee", "100% banker", "100 percent sure", "fixed match", "fixed matches", "no loss bet", "risk free", "risk-free", "sure_win"])("refuses %p", (t) => {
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
    expect(locksAtLabel("2027-03-10T15:00:00Z", "UTC")).toBe("Locks at 14:55 GMT");
    expect(locksAtLabel("2027-03-10T15:00:00Z", "Africa/Nairobi")).toMatch(/^Locks at 17:55 /);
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

describe("QA fixes: text safety mirrors the API", () => {
  it.each(["sure\u200Bwin", "ѕurе win", "5ur3 w1n", "s.u.r.e w.i.n", "Ｓｕｒｅ Ｗｉｎ", "my banker", "lock of the day", "cant lose", "zero risk", "100 pct safe", "fixed games", "guaranty"])(
    "refuses disguised promise %p",
    (t) => expect(bannedPhrase(t)).not.toBeNull(),
  );
  it.each(["Make sure wingers track back", "Club Guaraní", "Over 2.5 at 1.85"])("allows %p", (t) => expect(bannedPhrase(t)).toBeNull());
  it.each(["www.tips.com", "tips.net", "t.me/x", "WhatsApp me", "@kofi_tips", "a@b.co", "+233 24 123 4567"])("refuses contact %p", (t) =>
    expect(contactProblem(t)).not.toBeNull(),
  );
  it.each(["Arsenal vs Chelsea", "Scores 3-1 2-0 1-1 4-2", "Dreams F.C.", "Arsenal @ home"])("allows %p", (t) => expect(contactProblem(t)).toBeNull());
  it("display names: staff, brand, invisible-only", () => {
    expect(displayNameProblem("Success Secrets Bet")).not.toBeNull();
    expect(displayNameProblem("SSB tips")).not.toBeNull();
    expect(displayNameProblem("Kofi Admin")).not.toBeNull();
    expect(displayNameProblem("\u200B\u200B\u200B")).not.toBeNull();
    expect(displayNameProblem("Kofi Mensah")).toBeNull();
  });
  it("handles: reserved parts and 3 letters or digits", () => {
    expect(handleProblem("kofi_admin")).toMatch(/reserved/);
    expect(handleProblem("ssbtips")).toMatch(/reserved/);
    expect(handleProblem("kofi_mod")).toMatch(/reserved/);
    expect(handleProblem("___")).toMatch(/3 letters/);
    expect(handleProblem("modric_fan")).toBeNull();
  });
  it("bio refuses contact details and the site name", () => {
    expect(appProblems({ handle: "kofi", displayName: "Kofi", bio: "DM me on telegram", leagues: [] }, true).bio).toMatch(/contact/i);
    expect(appProblems({ handle: "kofi", displayName: "Kofi", bio: "Official Success Secrets Bet tipster", leagues: [] }, true).bio).toBeTruthy();
  });
});

describe("QA fixes: odds, rounding, edits, stamps", () => {
  it("odds above 10.00 are refused", () => {
    const f: TipForm = { match: "Arsenal vs Chelsea", league: "Premier League", kickoffLocal: isoToLocal(new Date(Date.now() + 3 * 3600e3).toISOString()), category: "Full Time", pick: "Home win", odds: "10.50", reasoning: "" };
    expect(tipFormProblems(f).odds).toMatch(/10.00/);
    expect(tipFormProblems({ ...f, odds: "10" }).odds).toBeUndefined();
  });
  it.each([[2.175, 2, 2.18], [1.005, 2, 1.01], [-2.175, 2, -2.18], [61.55, 1, 61.6]])("roundTo(%p, %p) = %p", (n, d, w) => expect(roundTo(n, d)).toBe(w));
  it("formatUnits rounds half up without float noise", () => expect(formatUnits(2.175)).toBe("+2.18u"));
  it("an edit sends only the reasoning and checks only that (pick and odds are fixed)", () => {
    const f: TipForm = { match: "x", league: "", kickoffLocal: "", category: "Full Time", pick: "Draw", odds: "12", reasoning: " ok " };
    expect(tipEditBody(f)).toEqual({ reasoning: "ok" });
    expect(tipEditProblems(f)).toEqual({});
    expect(tipEditProblems({ ...f, reasoning: "wa.me/123" }).reasoning).toMatch(/contact/i);
  });
  it("posted and edited stamps", () => {
    expect(stampLabel("Posted", "2027-01-05T14:05:00Z", "UTC")).toBe("Posted 5 Jan, 14:05 GMT");
    expect(stampLabel("Posted", "2027-01-05T14:05:00Z")).toBe("Posted 5 Jan, 14:05 GMT");
    expect(stampLabel("Posted", "2027-01-05T14:05:00Z", "Asia/Kolkata")).toBe("Posted 5 Jan, 19:35 IST");
    expect(stampLabel("Edited", null)).toBe("");
  });
  it("the tip form keeps match, league, kickoff and market fixed when editing", () => {
    const src = read("app/components/tipsters/TipForm.vue");
    expect(src).toContain("fixed once posted");
    expect(src).toContain('<fieldset v-if="!tip">');
    expect(src).toContain('<UiFormField v-if="!tip" v-model="form.odds"');
    expect(src).toContain('emit("edit", tipEditBody(form))');
  });
});

describe("QA fixes: sitemap, admin nav, posted times", () => {
  it("lists active tipster profiles with their last change", () => {
    const e = sitemapEntries({ upcoming: [], results: [], leagues: [], tipsters: [{ handle: "kofi_mensah", lastmod: "2027-01-05T10:00:00Z" }, { handle: "Bad Handle!", lastmod: "x" }], now: new Date("2027-01-06T00:00:00Z") });
    expect(e).toContainEqual({ loc: "/tipsters/kofi_mensah", lastmod: "2027-01-05T10:00:00.000Z" });
    expect(e.find((x) => x.loc === "/tipsters")?.lastmod).toBe("2027-01-05T10:00:00.000Z");
    expect(e.some((x) => x.loc.includes("Bad"))).toBe(false);
    expect(read("app/server/routes/sitemap.xml.ts")).toContain('"/tipsters/sitemap"');
  });
  it("admin nav matches whole path segments (/admin/tipsters does not light up Tips)", () => {
    const src = read("app/layouts/admin.vue");
    expect(src).toContain("path.startsWith(`${base}/`)");
    const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
    expect(under("/admin/tipsters", "/admin/tips")).toBe(false);
    expect(under("/admin/tips/123", "/admin/tips")).toBe(true);
  });
  it("public profile, dashboard and settle queue show when a tip was posted", () => {
    expect(read("app/components/tipsters/TipNotes.vue")).toContain('stampLabel("Posted"');
    expect(read("app/pages/tipsters/[handle].vue")).toContain("<TipstersTipNotes");
    expect(read("app/pages/tipster.vue")).toContain('stampLabel("Posted"');
    expect(read("app/pages/admin/tips/pending.vue")).toContain("Posted {{ formatShortDateTime(t.createdAt) }}");
    expect(read("app/pages/tipsters/[handle].vue")).toContain("Odds as entered by the tipster");
    expect(read("app/components/admin/TipsterDrawer.vue")).toContain("Void: posted after kick-off / wrong fixture");
  });
});
