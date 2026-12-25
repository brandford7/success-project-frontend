import { describe, it, expect, vi } from "vitest";
import {
  parseQuickLine, parseQuickText, parseKickoff, parseOdds, normalizePick, validateDraft, toCreatePayload, draftFromTip,
  applyPaste, parsePastedCells, emptyDraft, hasErrors, scheduleProblem,
} from "../app/utils/tipDrafts";
import { suggestResult } from "../app/utils/settle";
import { createIdempotentSubmitter } from "../app/utils/idempotency";

// Thursday 24 December 2026, 15:00 GMT
const NOW = Date.parse("2026-12-24T15:00:00Z");
const ctx = { now: NOW, leagues: ["Premier League", "La Liga"], teamLeague: (t: string) => (t === "Hearts of Oak" ? { league: "Ghana Premier League", country: "Ghana" } : null) };

describe("kickoff parsing (GMT)", () => {
  it("weekday, today, tomorrow and bare times", () => {
    expect(parseKickoff("Sat 15:00", NOW)).toBe("2026-12-26T15:00");
    expect(parseKickoff("Thu 14:00", NOW)).toBe("2026-12-31T14:00"); // today's time has passed: next week
    expect(parseKickoff("thursday 19:45", NOW)).toBe("2026-12-24T19:45");
    expect(parseKickoff("today 8pm", NOW)).toBe("2026-12-24T20:00");
    expect(parseKickoff("tomorrow 12:30", NOW)).toBe("2026-12-25T12:30");
    expect(parseKickoff("18:00", NOW)).toBe("2026-12-24T18:00");
    expect(parseKickoff("09:00", NOW)).toBe("2026-12-25T09:00");
  });
  it("dates, including the new year", () => {
    expect(parseKickoff("27/12 15:00", NOW)).toBe("2026-12-27T15:00");
    expect(parseKickoff("03/01 17:30", NOW)).toBe("2027-01-03T17:30");
    expect(parseKickoff("2 Jan 20:00", NOW)).toBe("2027-01-02T20:00");
    expect(parseKickoff("2027-01-10 16:00", NOW)).toBe("2027-01-10T16:00");
  });
  it("rejects things that are not times", () => {
    for (const s of ["home win", "over 2.5", "Premier League", "1.85", "25"]) expect(parseKickoff(s, NOW)).toBeNull();
  });
});

describe("odds and picks", () => {
  it("odds need a decimal point and a sensible range", () => {
    expect(parseOdds("1.85")).toBe("1.85");
    expect(parseOdds("@2.1")).toBe("2.10");
    expect(parseOdds("2")).toBeNull();
    expect(parseOdds("1.00")).toBeNull();
  });
  it("normalises common picks to one name and market", () => {
    expect(normalizePick("home win")).toMatchObject({ pick: "Home win", category: "Full Time" });
    expect(normalizePick("GG")).toMatchObject({ pick: "Both teams to score: Yes", category: "BTTS" });
    expect(normalizePick("o2.5")).toMatchObject({ pick: "Over 2.5", category: "Full Time Goals" });
    expect(normalizePick("under 3")).toMatchObject({ pick: "Under 3.5" });
    expect(normalizePick("X2")).toMatchObject({ pick: "Draw or away", category: "FT Double Chance" });
    expect(normalizePick("Chelsea to win", ["Arsenal", "Chelsea"])).toMatchObject({ pick: "Away win" });
    expect(normalizePick("Corners over 9.5")).toMatchObject({ pick: "Corners over 9.5", category: "", known: false });
  });
  it("prefers the name and market from our own pick list", () => {
    expect(normalizePick("draw no bet - home", ["", ""], [{ name: "Draw no bet - Home", category: "DNB" }])).toMatchObject({ pick: "Draw no bet - Home", category: "DNB", known: true });
  });
});

describe("quick-post line -> preview draft", () => {
  it("maps the example line", () => {
    const r = parseQuickLine("Arsenal v Chelsea, home win, 1.85, Sat 15:00", 1, ctx);
    expect(r.draft).toMatchObject({ home: "Arsenal", away: "Chelsea", pick: "Home win", category: "Full Time", odds: "1.85", kickoff: "2026-12-26T15:00", isVip: false });
    expect(r.issues.filter((i) => i.level === "error").map((i) => i.field)).toEqual(["league"]);
  });
  it("fields in any order, league and VIP tokens", () => {
    const r = parseQuickLine("Real Madrid vs Barcelona | 2.10 | La Liga | tomorrow 20:00 | BTTS | vip", 2, ctx);
    expect(r.draft).toMatchObject({ league: "La Liga", odds: "2.10", pick: "Both teams to score: Yes", isVip: true, kickoff: "2026-12-25T20:00" });
    expect(hasErrors(r.issues)).toBe(false);
  });
  it("fills the league from a team's history", () => {
    const r = parseQuickLine("Hearts of Oak - Asante Kotoko, over 2.5, 1.70, Sun 16:00", 3, ctx);
    expect(r.draft).toMatchObject({ league: "Ghana Premier League", country: "Ghana" });
  });
  it("an unknown second free-text field becomes the league, a third is flagged", () => {
    const r = parseQuickLine("A v B, draw, 3.20, Sat 15:00, Serie B, extra words", 4, ctx);
    expect(r.draft.league).toBe("Serie B");
    expect(r.issues.some((i) => i.field === "line" && /extra words/.test(i.message))).toBe(true);
  });
  it("highlights each problem", () => {
    const r = parseQuickLine("Arsenal Chelsea, 0.9", 5, ctx);
    const fields = r.issues.filter((i) => i.level === "error").map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["home", "away", "kickoff", "odds", "line"]));
    expect(r.draft.odds).toBe("0.9"); // a bad number is flagged as odds, not taken as the league
    expect(r.issues.find((i) => i.field === "odds")?.message).toBe("Odds must be a decimal from 1.01");
  });
  it("fields separated by ' - ' instead of commas", () => {
    expect(parseQuickLine("Arsenal v Chelsea - home win - 1.85 - Sat 15:00", 1, ctx).draft).toMatchObject({ home: "Arsenal", away: "Chelsea", pick: "Home win", odds: "1.85", kickoff: "2026-12-26T15:00" });
    expect(parseQuickLine("Hearts of Oak - Asante Kotoko - over 2.5 - @12.50 - Sun 16:00", 1, ctx).draft).toMatchObject({ home: "Hearts of Oak", away: "Asante Kotoko", odds: "12.50", league: "Ghana Premier League" });
  });
  it("formats from the hint: x between teams, [league], (league), #vip, Dec 28", () => {
    const r = parseQuickLine("Inter x AC Milan, draw, @12.50, Dec 28 17:30, [Serie A], #vip", 1, ctx);
    expect(r.draft).toMatchObject({ home: "Inter", away: "AC Milan", odds: "12.50", kickoff: "2026-12-28T17:30", league: "Serie A", isVip: true });
    expect(parseQuickLine("A v B, home win, 1.5, Sat 15:00, (La Liga)", 1, ctx).draft.league).toBe("La Liga");
  });
  it("a time that cannot exist is reported as not valid, not missing", () => {
    const r = parseQuickLine("A v B, home win, 1.5, Sat 25:00", 1, ctx);
    expect(r.issues.find((i) => i.field === "kickoff")?.message).toBe("Kickoff time is not valid");
  });
  it("pasting many lines: blank and # lines are skipped, line numbers kept", () => {
    const rows = parseQuickText("A v B, home win, 1.5, Sat 15:00\n\n# comment\nC v D, draw, 3.1, Sun 14:00", ctx);
    expect(rows.map((r) => r.lineNo)).toEqual([1, 4]);
  });
});

describe("validation, payloads and duplicates", () => {
  const good = emptyDraft({ home: "Arsenal", away: "Chelsea", league: "Premier League", pick: "Home win", category: "Full Time", odds: "1.85", kickoff: "2026-12-26T15:00" });
  it("a complete draft is valid and maps to the create payload in UTC", () => {
    expect(validateDraft(good, NOW)).toEqual([]);
    expect(toCreatePayload({ ...good, publishAt: "2026-12-25T09:00", isVip: true })).toEqual({ match: "Arsenal vs Chelsea", league: "Premier League", pick: "Home win", category: "Full Time", odds: 1.85, kickoffTime: "2026-12-26T15:00:00.000Z", isVip: true, publishAt: "2026-12-25T09:00:00.000Z" });
  });
  it("scheduling: publish time must be in the future and before kickoff", () => {
    expect(validateDraft({ ...good, publishAt: "2026-12-24T10:00" }, NOW).map((i) => i.message)).toContain("Publish time is in the past");
    expect(validateDraft({ ...good, publishAt: "2026-12-26T16:00" }, NOW).map((i) => i.message)).toContain("Publish before kickoff");
    expect(validateDraft({ ...good, publishAt: "2026-12-25T10:00" }, NOW)).toEqual([]);
  });
  it("same team twice, past kickoff and bad odds are errors", () => {
    const msgs = validateDraft({ ...good, away: "arsenal", kickoff: "2026-12-20T15:00", odds: "abc" }, NOW).map((i) => i.message);
    expect(msgs).toEqual(expect.arrayContaining(["Home and away are the same team", "Kickoff is in the past", "Odds must be a decimal from 1.01"]));
  });
  it("duplicate keeps the tip but clears kickoff and schedule", () => {
    const d = draftFromTip({ match: "Inter vs AC Milan", league: "Serie A", pick: "Draw", category: "Full Time", odds: 3.4, isVip: true, country: "Italy", reasoning: "Derby" });
    expect(d).toMatchObject({ home: "Inter", away: "AC Milan", odds: "3.40", isVip: true, kickoff: "", publishAt: "" });
  });
});

describe("scheduling UI checks", () => {
  const ko = "2026-12-26T15:00:00.000Z";
  it("accepts a future time before kickoff", () => expect(scheduleProblem("2026-12-25T09:00", ko, NOW)).toBe(""));
  it("explains each problem", () => {
    expect(scheduleProblem("", ko, NOW)).toBe("Choose a time");
    expect(scheduleProblem("tomorrow", ko, NOW)).toBe("Publish time is not valid");
    expect(scheduleProblem("2026-12-24T14:59", ko, NOW)).toBe("Publish time is in the past");
    expect(scheduleProblem("2026-12-26T15:00", ko, NOW)).toBe("Publish before kickoff");
  });
});

describe("bulk grid paste", () => {
  it("fills rows and columns from spreadsheet cells, adding rows", () => {
    const cells = parsePastedCells("27/12 15:00\tArsenal\tChelsea\tPremier League\thome win\t\t1.85\tno\nSun 16:00\tInter\tMilan\tSerie A\tgg\t\t2.05\tyes\n\n");
    const rows = applyPaste([emptyDraft()], cells, 0, "kickoff", NOW);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ kickoff: "2026-12-27T15:00", home: "Arsenal", pick: "Home win", category: "Full Time", odds: "1.85", isVip: false });
    expect(rows[1]).toMatchObject({ kickoff: "2026-12-27T16:00", pick: "Both teams to score: Yes", isVip: true });
  });
  it("pasting into a middle column only fills from there", () => {
    const rows = applyPaste([emptyDraft({ kickoff: "2026-12-26T15:00" })], [["A", "B"]], 0, "home", NOW);
    expect(rows[0]).toMatchObject({ kickoff: "2026-12-26T15:00", home: "A", away: "B" });
  });
});

describe("settle suggestions", () => {
  it("common full-time markets", () => {
    expect(suggestResult("Home win", "1X2", 2, 1)?.status).toBe("won");
    expect(suggestResult("Home win", "1X2", 1, 1)?.status).toBe("lost");
    expect(suggestResult("Draw", "1X2", 0, 0)?.status).toBe("won");
    expect(suggestResult("Over 2.5 goals", "Goals", 2, 1)?.status).toBe("won");
    expect(suggestResult("Under 2.5 goals", "Goals", 2, 1)?.status).toBe("lost");
    expect(suggestResult("Over 2", "Goals", 1, 1)?.status).toBe("void");
    expect(suggestResult("Both teams to score", "BTTS", 1, 0)?.status).toBe("lost");
    expect(suggestResult("Draw or away", "Double chance", 0, 0)?.status).toBe("won");
    expect(suggestResult("Home draw no bet", "Draw no bet", 1, 1)?.status).toBe("void");
    expect(suggestResult("Chelsea to win", "1X2", 0, 2, ["Arsenal", "Chelsea"])?.status).toBe("won");
  });
  it("legacy codes and mixed labels are understood (H5)", () => {
    expect(suggestResult("1", "Full Time", 2, 1)?.status).toBe("won");
    expect(suggestResult("X", "1X2", 1, 1)?.status).toBe("won");
    expect(suggestResult("O2.5", "", 1, 1)?.status).toBe("lost");
    expect(suggestResult("Over 2.5 Goals", "Over/Under", 2, 1)?.status).toBe("won");
    expect(suggestResult("Home Win", "1X2", 0, 1)?.status).toBe("lost");
    expect(suggestResult("GG", "BTTS", 1, 1)?.status).toBe("won");
  });
  it("correct score keeps its score", () => {
    expect(normalizePick("correct score 2-1")).toMatchObject({ pick: "2-1", category: "Correct Score" });
  });
  it("no suggestion for markets the score cannot decide", () => {
    expect(suggestResult("Over 0.5 goals", "1st Half Goals", 2, 0)).toBeNull();
    expect(suggestResult("Over 9.5 corners", "Corners", 2, 0)).toBeNull();
    expect(suggestResult("Something custom", "", 2, 0)).toBeNull();
    expect(suggestResult("Home win", "1X2", -1, 0)).toBeNull();
  });
});

describe("idempotent publish", () => {
  it("double clicks send one request", async () => {
    let resolve!: (v: string) => void;
    const send = vi.fn(() => new Promise<string>((r) => (resolve = r)));
    const s = createIdempotentSubmitter(send, () => "key-1");
    const a = s.submit({ tips: [1] });
    const b = s.submit({ tips: [1] });
    resolve("ok");
    expect(await a).toBe("ok");
    expect(await b).toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("a retry after a failure reuses the key; changed content or a success gets a new one", async () => {
    let n = 0;
    const keys: string[] = [];
    const send = vi.fn(async (_p: any, k: string) => { keys.push(k); if (keys.length === 1) throw new Error("network"); return "ok"; });
    const s = createIdempotentSubmitter(send, () => `key-${++n}`);
    await expect(s.submit({ tips: [1] })).rejects.toThrow();
    await s.submit({ tips: [1] });
    await s.submit({ tips: [1] });
    await expect(Promise.resolve(s.submit({ tips: [2] }))).resolves.toBe("ok");
    expect(keys).toEqual(["key-1", "key-1", "key-2", "key-3"]);
  });
});

import { teamCheck, teamReviewFromApi, mergeCardIssues } from "../app/utils/tipDrafts";
describe("H2 team review: a fuzzy match never replaces a typed team", () => {
  it("keeps the typed name and offers the server's different name as a choice", () => {
    const c = teamCheck("QP Quickthree", "QP Quickone", undefined, undefined);
    expect(c).toMatchObject({ value: "QP Quickthree", candidates: ["QP Quickone"], needsReview: true });
  });
  it("accepting a suggestion or keeping the typed name clears the review", () => {
    expect(teamCheck("Arsnal", "Arsenal", undefined, "Arsenal")).toMatchObject({ value: "Arsenal", needsReview: false });
    expect(teamCheck("QP Bad", "QP B3", { suggestions: [], isNew: true }, "QP Bad")).toMatchObject({ value: "QP Bad", needsReview: false, isNew: true });
  });
  it("a new team needs one confirmation; an exact known team needs none", () => {
    expect(teamCheck("Medeama", "Medeama", { suggestions: [], isNew: true }, undefined).needsReview).toBe(true);
    expect(teamCheck("Arsenal", "arsenal", { suggestions: [], isNew: false }, undefined).needsReview).toBe(false);
  });
  it("reads suggestions and new-team flags in the API's shapes", () => {
    expect(teamReviewFromApi({ suggestions: { homeTeam: [{ value: "Arsenal" }, "Arsenal FC"] }, newTeams: ["awayTeam"] })).toEqual({ home: { suggestions: ["Arsenal", "Arsenal FC"], isNew: false }, away: { suggestions: [], isNew: true } });
    expect(teamReviewFromApi({ suggestions: [{ field: "awayTeam", suggestions: ["Chelsea"] }] }).away?.suggestions).toEqual(["Chelsea"]);
    expect(teamReviewFromApi({ review: { homeTeam: { suggestions: ["Ajax"], isNew: false } } }).home?.suggestions).toEqual(["Ajax"]);
    expect(teamReviewFromApi({})).toEqual({});
  });
});

describe("H3 editing a card drops stale server notes", () => {
  const server = [{ field: "league" as const, message: "League missing (add it in [brackets])", level: "error" as const }, { field: "line" as const, message: "Check the kickoff", level: "warning" as const }];
  it("before an edit the server's notes show (not repeated for fields already flagged locally)", () => {
    const local = [{ field: "league" as const, message: "League is missing", level: "error" as const }];
    expect(mergeCardIssues(local, server, false).map((i) => i.message)).toEqual(["League is missing", "Check the kickoff"]);
  });
  it("after the league is fixed on the card, only the local checks count, so the line can be published", () => {
    expect(mergeCardIssues([], server, true)).toEqual([]);
  });
});

import { canonicalPick } from "../app/utils/tipDrafts";
describe("legacy picks become canonical when copied or edited", () => {
  it("maps codes, keeps everything else", () => {
    expect(canonicalPick("1", "Full Time")).toEqual({ pick: "Home win", category: "Full Time" });
    expect(canonicalPick("O2.5", "")).toEqual({ pick: "Over 2.5", category: "Full Time Goals" });
    expect(canonicalPick("Over 2.5", "Home Team Goals")).toEqual({ pick: "Over 2.5", category: "Home Team Goals" });
    expect(draftFromTip({ match: "A vs B", league: "L", pick: "X", category: "1X2", odds: 3, isVip: false, country: "", reasoning: null }).pick).toBe("Draw");
  });
});

describe("settle suggestions for the API's readable labels", () => {
  it("BTTS Yes/No, DNB, correct score, team goals", () => {
    expect(suggestResult("Both teams to score: Yes", "BTTS", 1, 1)?.status).toBe("won");
    expect(suggestResult("Both teams to score: No", "BTTS", 1, 1)?.status).toBe("lost");
    expect(suggestResult("Home (draw no bet)", "DNB", 2, 2)?.status).toBe("void");
    expect(suggestResult("Away (draw no bet)", "DNB", 0, 1)?.status).toBe("won");
    expect(suggestResult("2-1", "Correct Score", 2, 1)?.status).toBe("won");
    expect(suggestResult("2-1", "Correct Score", 1, 2)?.status).toBe("lost");
    expect(suggestResult("Over 1.5", "Home Team Goals", 2, 0)?.status).toBe("won");
    expect(suggestResult("Over 1.5", "Away Team Goals", 2, 0)?.status).toBe("lost");
    expect(suggestResult("Home / Home", "HT/FT", 2, 0)).toBeNull();
  });
});

describe("final API shapes", () => {
  it("suggestions [{ field, value, score }] for teams and league", () => {
    const r = teamReviewFromApi({ needsReview: true, suggestions: [{ field: "homeTeam", value: "Arsenal", score: 0.82 }, { field: "league", value: "Premier League", score: 0.9 }] });
    expect(r.home?.suggestions).toEqual(["Arsenal"]);
    expect(r.league?.suggestions).toEqual(["Premier League"]);
  });
  it("separators ; | and ' - ' parse; a dotted number is odds, not a time", () => {
    for (const line of ["Arsenal v Chelsea; home win; 2.10; Sat 15:00", "Arsenal v Chelsea | home win | 2.10 | Sat 15:00", "Arsenal v Chelsea - home win - 2.10 - Sat 15:00"]) {
      expect(parseQuickLine(line, 1, ctx).draft).toMatchObject({ odds: "2.10", kickoff: "2026-12-26T15:00" });
    }
    expect(parseKickoff("15.00", NOW)).toBeNull();
  });
  it("a reused key with different content starts a new batch after reset", async () => {
    const keys: string[] = [];
    let n = 0;
    const s = createIdempotentSubmitter(async (_p: any, k: string) => { keys.push(k); return "ok"; }, () => `k${++n}`);
    const first = s.submit({ a: 1 });
    await first;
    s.reset();
    await s.submit({ a: 1 });
    expect(keys).toEqual(["k1", "k2"]);
  });
});

import { lineReview } from "../app/utils/tipDrafts";
describe("quick post 'Did you mean' flow (re-check NEW-1 / NEW-2)", () => {
  // the demo API's answer for "Arsnal v Man City, btts yes, 1.70, Dec 28 19:00 [Premier League]"
  const base = {
    typed: { home: "Arsnal", away: "Man City", league: "Premier League" },
    server: { home: "Arsnal", away: "Man City", league: "Premier League" },
    review: teamReviewFromApi({ suggestions: [{ field: "homeTeam", value: "Arsenal", score: 0.8 }, { field: "awayTeam", value: "Manchester City", score: 0.64 }] }),
    needsReview: true,
    serverNotes: [
      { field: "line" as const, message: "\"Arsnal\" is not a known team: did you mean \"Arsenal\"?", level: "warning" as const },
      { field: "line" as const, message: "\"Man City\" is not a known team: did you mean \"Manchester City\"?", level: "warning" as const },
    ],
    acceptedAsTyped: false,
  };
  it("home chip first: home is resolved on its own, away still needs review", () => {
    const r = lineReview({ ...base, confirmed: { home: "Arsenal" } });
    expect(r.checks.home).toMatchObject({ value: "Arsenal", needsReview: false });
    expect(r.checks.away.needsReview).toBe(true);
    expect(r.notes.map((n) => n.message)).toEqual([base.serverNotes[1].message]);
  });
  it("away chip first: the mirror image", () => {
    const r = lineReview({ ...base, confirmed: { away: "Manchester City" } });
    expect(r.checks.away).toMatchObject({ value: "Manchester City", needsReview: false });
    expect(r.checks.home.needsReview).toBe(true);
  });
  it("both chips, in either order: publishable without 'Use the names as typed', stale notes gone", () => {
    for (const confirmed of [{ home: "Arsenal", away: "Manchester City" }, { away: "Manchester City", home: "Arsenal" }]) {
      const r = lineReview({ ...base, confirmed });
      expect(r.pendingNames).toBe(false);
      expect(r.checks.home.value + " vs " + r.checks.away.value).toBe("Arsenal vs Manchester City");
      expect(Object.values(r.checks).some((c) => c.needsReview)).toBe(false);
      expect(r.notes).toEqual([]);
    }
  });
  it("a flagged new name without a suggestion still asks to confirm it as typed", () => {
    const r = lineReview({
      ...base,
      typed: { home: "Arsnal", away: "QP Newcomer", league: "Premier League" },
      server: { home: "Arsnal", away: "QP Newcomer", league: "Premier League" },
      review: teamReviewFromApi({ suggestions: [{ field: "homeTeam", value: "Arsenal", score: 0.8 }] }),
      serverNotes: [{ field: "line", message: "\"Arsnal\" is not a known team: did you mean \"Arsenal\"?", level: "warning" }, { field: "line", message: "New team: \"QP Newcomer\"", level: "warning" }],
      confirmed: { home: "Arsenal" },
    });
    expect(r.pendingNames).toBe(true);
    expect(lineReview({ ...base, confirmed: {}, acceptedAsTyped: true }).notes).toEqual([]);
  });
});
