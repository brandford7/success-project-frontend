import { describe, it, expect } from "vitest";
import {
  parseFilters, toRouteQuery, toApiQuery, toFacetQuery, patchFilters, dayStrip, dayLabel, dateBounds,
  nearestDayWithTips, visibleInTab, normalizeFacets, activeFilterCount, matchesSearch, type TipFilters,
} from "../app/utils/tipFilters";

// Thursday 24 December 2026, 15:00 UTC
const NOW = Date.parse("2026-12-24T15:00:00Z");
const base: TipFilters = { tab: "upcoming", day: "", league: "", access: "", q: "", result: "" };
const roundTrip = (f: TipFilters) => parseFilters(toRouteQuery(f), NOW);

describe("parseFilters", () => {
  it("defaults to all upcoming tips", () => {
    expect(parseFilters({}, NOW)).toEqual(base);
  });
  it("reads the Results tab", () => {
    expect(parseFilters({ tab: "results" }, NOW).tab).toBe("results");
  });
  it("accepts a valid day and rejects malformed or impossible ones", () => {
    expect(parseFilters({ day: "2026-12-26" }, NOW).day).toBe("2026-12-26");
    expect(parseFilters({ day: "26-12-2026" }, NOW).day).toBe("");
    expect(parseFilters({ day: "2026-02-30" }, NOW).day).toBe("");
    expect(parseFilters({ day: ["2026-12-26"] }, NOW).day).toBe("");
  });
  it("lets the day decide the tab: past days are results, future days upcoming, today keeps the tab", () => {
    expect(parseFilters({ day: "2026-12-20" }, NOW).tab).toBe("results");
    expect(parseFilters({ tab: "results", day: "2026-12-28" }, NOW).tab).toBe("upcoming");
    expect(parseFilters({ tab: "results", day: "2026-12-24" }, NOW).tab).toBe("results");
    expect(parseFilters({ day: "2026-12-24" }, NOW).tab).toBe("upcoming");
  });
  it("keeps a result only on the Results tab", () => {
    expect(parseFilters({ tab: "results", result: "won" }, NOW).result).toBe("won");
    expect(parseFilters({ tab: "upcoming", result: "won" }, NOW).result).toBe("");
    expect(parseFilters({ tab: "results", result: "maybe" }, NOW).result).toBe("");
    expect(parseFilters({ result: "lost" }, NOW)).toMatchObject({ tab: "results", result: "lost" });
  });
  it("reads league, access and team search, trimming and capping length", () => {
    const f = parseFilters({ league: "  Premier League ", access: "vip", q: " Arsenal " }, NOW);
    expect(f).toMatchObject({ league: "Premier League", access: "vip", q: "Arsenal" });
    expect(parseFilters({ access: "gold" }, NOW).access).toBe("");
    expect(parseFilters({ q: "x".repeat(300) }, NOW).q).toHaveLength(60);
    expect(parseFilters({ q: "a" }, NOW).q).toBe("");
  });
  it("maps legacy links", () => {
    expect(parseFilters({ view: "results" }, NOW).tab).toBe("results");
    expect(parseFilters({ date: "today" }, NOW).day).toBe("2026-12-24");
    expect(parseFilters({ date: "tomorrow" }, NOW).day).toBe("2026-12-25");
    expect(parseFilters({ date: "week" }, NOW).day).toBe("");
    expect(parseFilters({ status: "won" }, NOW)).toMatchObject({ tab: "results", result: "won" });
    expect(parseFilters({ view: "results", status: "pending" }, NOW).tab).toBe("upcoming");
  });
});

describe("toRouteQuery", () => {
  it("omits defaults so the default view is the bare URL", () => {
    expect(toRouteQuery(base)).toEqual({});
  });
  it("round-trips every filter and their combinations", () => {
    const cases: TipFilters[] = [
      { ...base, tab: "results" },
      { ...base, day: "2026-12-26" },
      { ...base, tab: "results", day: "2026-12-22", result: "void" },
      { ...base, league: "La Liga", access: "free", q: "Madrid" },
      { ...base, tab: "results", league: "Serie A", access: "vip", q: "Inter", result: "won", day: "2026-12-24" },
    ];
    for (const c of cases) expect(roundTrip(c)).toEqual(c);
  });
  it("never writes a result on the Upcoming tab", () => {
    expect(toRouteQuery({ ...base, result: "won" })).toEqual({});
  });
});

describe("patchFilters", () => {
  it("switching tab drops the other tab's day and result but keeps league, access and search", () => {
    const f: TipFilters = { tab: "results", day: "2026-12-22", league: "Serie A", access: "free", q: "Inter", result: "won" };
    expect(patchFilters(f, { tab: "upcoming" })).toEqual({ ...f, tab: "upcoming", day: "", result: "" });
  });
  it("can switch tab and pick a day in one step (date picker)", () => {
    expect(patchFilters(base, { tab: "results", day: "2026-12-01" })).toMatchObject({ tab: "results", day: "2026-12-01" });
  });
});

describe("toApiQuery", () => {
  it("all upcoming: view=upcoming from today on", () => {
    expect(toApiQuery(base, NOW)).toEqual({ page: 1, limit: 12, view: "upcoming", startDate: "2026-12-24" });
  });
  it("one upcoming day: that single date", () => {
    expect(toApiQuery({ ...base, day: "2026-12-26" }, NOW)).toEqual({ page: 1, limit: 12, view: "upcoming", startDate: "2026-12-26", endDate: "2026-12-26" });
  });
  it("all results: view=results with no dates and no status; a result chip adds status", () => {
    expect(toApiQuery({ ...base, tab: "results" }, NOW)).toEqual({ page: 1, limit: 12, view: "results" });
    expect(toApiQuery({ ...base, tab: "results", result: "lost" }, NOW)).toMatchObject({ view: "results", status: "lost" });
  });
  it("never sends status on the Upcoming tab", () => {
    expect(toApiQuery({ ...base, result: "won" }, NOW).status).toBeUndefined();
  });
  it("a picked results date queries that single day", () => {
    expect(toApiQuery({ ...base, tab: "results", day: "2026-11-30" }, NOW)).toMatchObject({ view: "results", startDate: "2026-11-30", endDate: "2026-11-30" });
  });
  it("maps league, access and search; the VIP page never sends isVip", () => {
    const f = { ...base, league: "Ligue 1", access: "vip" as const, q: "Lyon" };
    expect(toApiQuery(f, NOW)).toMatchObject({ league: "Ligue 1", isVip: true, search: "Lyon" });
    expect(toApiQuery({ ...f, access: "free" }, NOW).isVip).toBe(false);
    expect(toApiQuery(f, NOW, { fixedVip: true }).isVip).toBeUndefined();
  });
  it("combines every filter", () => {
    const f: TipFilters = { tab: "results", day: "2026-12-22", league: "Serie A", access: "free", q: "Inter", result: "won" };
    expect(toApiQuery(f, NOW)).toEqual({ page: 1, limit: 12, view: "results", startDate: "2026-12-22", endDate: "2026-12-22", status: "won", league: "Serie A", isVip: false, search: "Inter" });
  });
  it("passes page and limit for Load more", () => {
    expect(toApiQuery(base, NOW, { page: 3, limit: 20 })).toMatchObject({ page: 3, limit: 20 });
  });
});

describe("toFacetQuery", () => {
  it("day counts: no dates (the API returns today-7..today+7), keeps the other filters", () => {
    expect(toFacetQuery({ ...base, day: "2026-12-26", league: "La Liga", q: "Real" }, "days", NOW)).toEqual({ view: "upcoming", league: "La Liga", search: "Real" });
    expect(toFacetQuery({ ...base, tab: "results", result: "won" }, "days", NOW)).toEqual({ view: "results", status: "won" });
  });
  it("league counts follow the current view and ignore the chosen league", () => {
    expect(toFacetQuery({ ...base, day: "2026-12-26", league: "La Liga", q: "Real" }, "leagues", NOW)).toEqual({ view: "upcoming", startDate: "2026-12-26", endDate: "2026-12-26", search: "Real" });
  });
  it("never sends paging", () => {
    const q = toFacetQuery(base, "leagues", NOW);
    expect(q).not.toHaveProperty("page");
    expect(q).not.toHaveProperty("limit");
  });
});

describe("day strip and labels", () => {
  it("upcoming: Today, Tomorrow, then named days", () => {
    expect(dayStrip("upcoming", NOW).map((d) => d.label)).toEqual(["Today", "Tomorrow", "Sat 26", "Sun 27", "Mon 28", "Tue 29", "Wed 30"]);
  });
  it("results: Today, Yesterday, then earlier named days", () => {
    expect(dayStrip("results", NOW).map((d) => d.label)).toEqual(["Today", "Yesterday", "Tue 22", "Mon 21", "Sun 20", "Sat 19", "Fri 18"]);
  });
  it("labels far dates with the month (and year when different)", () => {
    expect(dayLabel("2027-01-15", NOW)).toBe("15 Jan 2027");
    expect(dayLabel("2026-11-02", NOW)).toBe("2 Nov");
  });
  it("date picker range matches the tab", () => {
    expect(dateBounds("upcoming", NOW)).toEqual({ min: "2026-12-24", max: "2027-12-24" });
    expect(dateBounds("results", NOW).max).toBe("2026-12-24");
  });
});

describe("helpers", () => {
  it("suggests the nearest day in the strip that has tips", () => {
    const days = { "2026-12-24": 0, "2026-12-25": 0, "2026-12-27": 2, "2026-12-30": 5 };
    expect(nearestDayWithTips({ ...base, day: "2026-12-25" }, days, NOW)).toBe("2026-12-27");
    expect(nearestDayWithTips(base, {}, NOW)).toBeNull();
  });
  it("results tab shows settled tips only; upcoming shows pending only", () => {
    const r = { ...base, tab: "results" as const };
    expect(visibleInTab({ status: "pending" as any }, r)).toBe(false);
    expect(visibleInTab({ status: "won" as any }, r)).toBe(true);
    expect(visibleInTab({ status: "won" as any }, base)).toBe(false);
  });
  it("reads the API facets shape", () => {
    const raw = { timezone: "UTC", total: 9, leagues: [{ league: "Serie A", country: null, count: 3 }, { league: "La Liga", country: "Spain", count: 6 }], days: [{ date: "2026-12-24", count: 4 }, { date: "2026-12-25", count: 0 }] };
    expect(normalizeFacets(raw)).toEqual({ total: 9, leagues: [{ name: "Serie A", country: undefined, count: 3 }, { name: "La Liga", country: "Spain", count: 6 }], days: { "2026-12-24": 4, "2026-12-25": 0 } });
    expect(normalizeFacets(null)).toEqual({ leagues: [], days: {}, total: null });
  });
  it("counts active filters and matches team search case-insensitively", () => {
    expect(activeFilterCount(base)).toBe(0);
    expect(activeFilterCount({ ...base, tab: "results", day: "2026-12-22", result: "won", q: "x" })).toBe(3);
    expect(matchesSearch({ match: "Real Madrid vs Barcelona" }, "madrid")).toBe(true);
  });
});
