import { describe, it, expect } from "vitest";
import { marketRank, marketsFor, rankPicks, orderPickSuggestions } from "../app/utils/picks";
import { draftFromApi } from "../app/utils/tipDrafts";
import { pickReturnTarget, firstFocusable } from "../app/composables/useFocusTrap";

describe("market order: Full Time first, then the common markets", () => {
  it("ranks markets consistently", () => {
    const cats = ["1st Half Goals", "Home Team Goals", "FT Double Chance", "Full Time Goals", "BTTS", "Corners", "Full Time", "DNB", "Correct Score", "HT/FT"];
    expect([...cats].sort((a, b) => marketRank(a) - marketRank(b))).toEqual(["Full Time", "Full Time Goals", "BTTS", "FT Double Chance", "DNB", "Correct Score", "Home Team Goals", "Corners", "1st Half Goals", "HT/FT"]);
  });
  const picks = [
    { id: 1, name: "Over 2.5", category: "Home Team Goals", usageCount: 90 },
    { id: 2, name: "Over 2.5", category: "1st Half Goals", usageCount: 60 },
    { id: 3, name: "Over 2.5", category: "Full Time Goals", usageCount: 5 },
  ];
  it("QuickPickSelector: Full Time is the first suggestion and the default market, even when used less", () => {
    expect(rankPicks(picks, "Over 2.5")[0].category).toBe("Full Time Goals");
    expect(marketsFor(picks, "over 2.5").map((p) => p.category)).toEqual(["Full Time Goals", "Home Team Goals", "1st Half Goals"]);
  });
  it("posting tools autocomplete: name match first, then market order, then uses", () => {
    const items = [
      { value: "Over 2.5", category: "Home Team Goals", count: 90 },
      { value: "Over 2.5 Cards", category: "Cards", count: 200 },
      { value: "Over 2.5", category: "Full Time Goals", count: 3 },
    ];
    expect(orderPickSuggestions(items, "over 2.5").map((x) => x.category)).toEqual(["Full Time Goals", "Home Team Goals", "Cards"]);
  });
});

describe("server draft mapping (POST /admin/tips/parse, duplicate)", () => {
  it("maps teams, odds and kickoff (ISO -> GMT input); a null kickoff stays empty", () => {
    expect(draftFromApi({ match: "Arsenal vs Chelsea", homeTeam: "Arsenal", awayTeam: "Chelsea", league: "Premier League", country: "England", pick: "Home win", category: "1X2", odds: 12.5, kickoffTime: "2026-12-26T15:00:00.000Z", isVip: true }))
      .toMatchObject({ home: "Arsenal", away: "Chelsea", odds: "12.50", kickoff: "2026-12-26T15:00", isVip: true, country: "England" });
    expect(draftFromApi({ match: "Inter vs AC Milan", odds: "3.4", kickoffTime: null })).toMatchObject({ home: "Inter", away: "AC Milan", odds: "3.40", kickoff: "" });
  });
});

describe("drawer focus return after the list re-renders", () => {
  const el = (over: any = {}) => ({ isConnected: true, disabled: false, tabIndex: 0, querySelector: () => null, ...over }) as any;
  it("uses the re-found row button, not the replaced opener", () => {
    const replacedOpener = el({ isConnected: false });
    const freshButton = el();
    expect(pickReturnTarget([freshButton, replacedOpener])).toBe(freshButton);
  });
  it("falls back to the previous element, and skips disabled or missing ones", () => {
    const prev = el();
    expect(pickReturnTarget([null, prev])).toBe(prev);
    expect(pickReturnTarget([el({ disabled: true }), undefined])).toBeNull();
  });
  it("row fallback: the row's first focusable", () => {
    const btn = el();
    expect(firstFocusable(el({ querySelector: () => btn }))).toBe(btn);
    expect(firstFocusable(el({ tabIndex: -1 }))).toBeNull();
    expect(firstFocusable(null)).toBeNull();
  });
});

describe("canonical picks win ties in suggestions (H5)", () => {
  it("Home win / Full Time Result comes before a legacy Home Win / 1X2 with more uses", () => {
    const items = [{ value: "Home Win", category: "1X2", count: 80 }, { value: "Home win", category: "Full Time", count: 2 }];
    expect(orderPickSuggestions(items, "home")[0]).toMatchObject({ value: "Home win", category: "Full Time" });
  });
});
