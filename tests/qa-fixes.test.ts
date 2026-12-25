import { describe, it, expect } from "vitest";
import { recordFromApi } from "../app/utils/trackRecord";
import { apiMessage, rateLimitMessage, retryAfterMs, isRateLimited } from "../app/utils/errors";
import { rankPicks, marketsFor, marketForName } from "../app/utils/picks";
import { toApiQuery } from "../app/utils/tipFilters";

const err = (status: number, data: any = {}, headers: any = {}) => ({ response: { status, data, headers } });

describe("track record from GET /tips/record", () => {
  it("maps counts and the last 10 settled tips, oldest first", () => {
    const recent = Array.from({ length: 12 }, (_, i) => ({ status: ["won", "lost", "void"][i % 3], kickoffTime: new Date(Date.UTC(2026, 11, 1 + i)).toISOString() }));
    const r = recordFromApi({ won: 8, lost: 3, void: 1, total: 12, recent });
    expect(r.stats).toMatchObject({ won: 8, lost: 3, voided: 1, settled: 12 });
    expect(r.form).toHaveLength(10);
    expect(r.form[9]).toBe(recent[11].status); // newest last
  });
  it("never turns a malformed payload into zeros", () => {
    expect(() => recordFromApi({})).toThrow();
    expect(() => recordFromApi({ won: 1, lost: null, void: 0 })).toThrow();
    expect(() => recordFromApi(null)).toThrow();
  });
  it("an empty record is a real zero record", () => {
    expect(recordFromApi({ won: 0, lost: 0, void: 0, total: 0, recent: [] }).stats.settled).toBe(0);
  });
});

describe("friendly API errors", () => {
  it("429 never shows the raw ThrottlerException text and states the wait", () => {
    const e = err(429, { message: "ThrottlerException: Too Many Requests" }, { "retry-after": "7" });
    expect(isRateLimited(e)).toBe(true);
    expect(apiMessage(e, "Could not sign in")).toBe("Too many requests right now. Please wait 7 seconds and try again.");
    expect(apiMessage(e)).not.toMatch(/Throttler/);
  });
  it("uses the wait the API plugin recorded, rounds to minutes, and falls back to 'a moment'", () => {
    expect(retryAfterMs({ retryAfterMs: 1500 })).toBe(1500);
    expect(rateLimitMessage({ ...err(429), retryAfterMs: 90_000 })).toContain("2 minutes");
    expect(rateLimitMessage(err(429))).toContain("a moment");
    expect(retryAfterMs(err(429, {}, { "retry-after-short": "3" }))).toBe(3000);
  });
  it("keeps useful validation messages but hides server internals", () => {
    expect(apiMessage(err(400, { message: ["email must be an email"] }))).toBe("email must be an email");
    expect(apiMessage(err(400, { message: "QueryFailedError: duplicate key" }), "Could not save")).toBe("Could not save");
    expect(apiMessage(err(500, { message: "Internal server error" }))).toMatch(/Our server had a problem/);
    expect(apiMessage({ message: "Network Error" })).toMatch(/Network error/);
  });
});

describe("pick suggestions", () => {
  const picks = [
    { id: 1, name: "Over 2.5", category: "1st Half Goals", usageCount: 40 },
    { id: 2, name: "Over 2.5", category: "Goals", usageCount: 10 },
    { id: 3, name: "Over 2.5 Cards", category: "Cards", usageCount: 90 },
    { id: 4, name: "BTTS", category: "Both teams to score", usageCount: 5 },
  ];
  it("ranks the exact full-time market first", () => {
    expect(rankPicks(picks, "over 2.5").map((p) => p.id)).toEqual([2, 1, 3]);
  });
  it("lists every market for an ambiguous name, full time first", () => {
    expect(marketsFor(picks, "Over 2.5").map((p) => p.category)).toEqual(["Goals", "1st Half Goals"]);
  });
  it("keeps a chosen market and defaults a typed name to full time", () => {
    expect(marketForName(picks, "Over 2.5", "1st Half Goals")?.category).toBe("1st Half Goals");
    expect(marketForName(picks, "over 2.5")?.category).toBe("Goals");
    expect(marketForName(picks, "Nothing")).toBeNull();
  });
});

describe("league filter", () => {
  it("sends the exact league name from the picker", () => {
    const q = toApiQuery({ tab: "upcoming", day: "", league: "Premier League", access: "", q: "", result: "" }, Date.parse("2026-12-24T12:00:00Z"));
    expect(q.league).toBe("Premier League");
  });
});
