import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { adminTipsQuery, rejectsSearchIn, matchesTeamsOrLeague, tipRowActions, teamCode, teamCodes, gridRowState, gridCounts } from "../app/utils/adminTips";
import { emptyDraft } from "../app/utils/tipDrafts";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const NOW = new Date("2026-12-24T12:00:00Z");

describe("settle: team codes above the score boxes", () => {
  it("makes short, readable 3-letter codes", () => {
    expect(teamCode("Liverpool")).toBe("LIV");
    expect(teamCode("Manchester City")).toBe("MCI");
    expect(teamCode("Manchester United")).toBe("MUN");
    expect(teamCode("Dreams FC")).toBe("DRE");
    expect(teamCode("AC Milan")).toBe("MIL");
    expect(teamCode("RB Leipzig")).toBe("RBL");
    expect(teamCode("Real Madrid")).toBe("RMA");
    expect(teamCode("Mönchengladbach")).toBe("MON");
    expect(teamCode("  ")).toBe("");
  });
  it("falls back to Home / Away when the codes collide or a name is missing", () => {
    expect(teamCodes("Liverpool", "Manchester City")).toEqual(["LIV", "MCI"]);
    expect(teamCodes("Manchester City", "Manchester Citizens")).toEqual(["Home", "Away"]);
    expect(teamCodes("Liverpool", "")).toEqual(["Home", "Away"]);
  });
  it("score boxes: visible code label, placeholder 0, numeric keypad, team-named accessible label", () => {
    const src = read("app/pages/admin/tips/pending.vue");
    expect(src).not.toMatch(/:placeholder="abbr/);
    expect(src.match(/placeholder="0"/g)).toHaveLength(2);
    expect(src.match(/inputmode="numeric"/g)).toHaveLength(2);
    expect(src).toMatch(/goalsLabel = \(t: Tip, i: 0 \| 1\) => `\$\{teams\(t\)\[i\] \|\| \(i \? "Away team" : "Home team"\)\} goals`/);
    expect(src).toMatch(/:aria-label="goalsLabel\(t, 0\)"/);
    expect(src).toMatch(/\{\{ codes\(t\)\[0\] \}\}/);
  });
  it("phones: one compact row of score + result, the note button aligned with the match, 44 px targets", () => {
    const src = read("app/pages/admin/tips/pending.vue");
    expect(src).toMatch(/grid-template-areas: "info edit" "ctrl ctrl"/);
    expect(src).toMatch(/grid-template-areas: "info ctrl edit"/);
    expect(src).toMatch(/score-input input h-11/); // 44 px
    expect(src).toMatch(/class="seg min-h-\[44px\]/);
    expect(src).toMatch(/flex h-11 w-11[^"]*\[grid-area:edit\]/);
  });
});

describe("bulk grid: odds start empty and are required", () => {
  const full = emptyDraft({ home: "Arsenal", away: "Chelsea", league: "Premier League", pick: "Home win", category: "Full Time", odds: "1.90", kickoff: "2026-12-26T15:00" });
  it("a new row has no odds and no 1.85 hint", () => {
    expect(emptyDraft().odds).toBe("");
    for (const f of ["app/pages/admin/tips/bulk.vue", "app/components/admin/DraftCard.vue", "app/components/admin/TipForm.vue"]) expect(read(f)).not.toMatch(/placeholder="1\.85"/);
  });
  it("a row without odds is not ready and says why; with odds it is", () => {
    const missing = gridRowState({ ...full, odds: "" }, +NOW);
    expect(missing.ok).toBe(false);
    expect(missing.issues).toContainEqual({ field: "odds", message: "Odds are missing", level: "error" });
    expect(gridRowState(full, +NOW).ok).toBe(true);
    expect(gridRowState({ ...full, odds: "0.9" }, +NOW).ok).toBe(false);
  });
  it("counts: blank rows are neither ready nor problems; server errors block a row", () => {
    const states = [gridRowState(full, +NOW), gridRowState(emptyDraft(), +NOW), gridRowState({ ...full, odds: "" }, +NOW), gridRowState(full, +NOW, "Duplicate tip")];
    expect(gridCounts(states)).toEqual({ ready: 1, problems: 2 });
    expect(gridCounts([gridRowState(emptyDraft(), +NOW)])).toEqual({ ready: 0, problems: 0 });
  });
  it("the odds cell is marked required and points at its message", () => {
    const src = read("app/pages/admin/tips/bulk.vue");
    expect(src).toMatch(/aria-required="true" :aria-label="`Odds, row/);
    expect(src).toMatch(/:aria-describedby="cellError\(i, 'odds'\) \? `\$\{cellId\(i, 'odds'\)\}-e`/);
  });
});

describe("quick post: the example placeholder reads as a hint", () => {
  it("uses the shared placeholder style: normal weight, lighter than body text, 4.5:1 or better", () => {
    const css = read("app/assets/css/main.css");
    expect(css).toMatch(/input::placeholder, textarea::placeholder \{ color: rgb\(var\(--placeholder\)\); opacity: 1; font-weight: 400; \}/);
    expect(css).toMatch(/--placeholder: 100 112 135;/); // 5.0:1 on white
    expect(css).toMatch(/--placeholder: 128 140 165;/); // 5.4:1 on the dark surface
    // no local override that could make the hint look like real content again
    expect(read("app/components/admin/QuickPost.vue")).not.toMatch(/placeholder:text-/);
  });
});

describe("tips list: search teams or league", () => {
  it("sends search with searchIn=teams_league and keeps the other filters", () => {
    expect(adminTipsQuery({ q: "  Arsenal  ", status: "pending", type: "vip", page: 2 }, NOW)).toEqual({ page: 2, limit: 20, status: "pending", isVip: true, search: "Arsenal", searchIn: "teams_league" });
    expect(adminTipsQuery({ when: "upcoming" }, NOW)).toEqual({ page: 1, limit: 20, startDate: NOW.toISOString() });
    expect(adminTipsQuery({ when: "past", type: "free" }, NOW)).toEqual({ page: 1, limit: 20, isVip: false, endDate: NOW.toISOString() });
  });
  it("never sends league (exact match) for free text, and ignores 1-character searches", () => {
    expect(adminTipsQuery({ q: "Premier" }, NOW).league).toBeUndefined();
    expect(adminTipsQuery({ q: "a" }, NOW)).toEqual({ page: 1, limit: 20 });
  });
  it("an API without searchIn: detected from its 400, then the page loads the list and matches teams or league itself", () => {
    expect(rejectsSearchIn({ response: { status: 400, data: { message: ["property searchIn should not exist"] } } })).toBe(true);
    expect(rejectsSearchIn({ response: { status: 400, data: { message: "search must be shorter" } } })).toBe(false);
    expect(rejectsSearchIn({ response: { status: 500 } })).toBe(false);
    expect(adminTipsQuery({ q: "prem", status: "won", page: 3 }, NOW, { localSearch: true })).toEqual({ page: 1, limit: 100, status: "won" });
  });
  it("matches home team, away team or league: partial and case-insensitive", () => {
    const tip = { match: "Arsenal vs Chelsea", league: "Premier League" };
    for (const q of ["prem", "PREMIER", "league", "arsen", "chelsea", "Sea"]) expect(matchesTeamsOrLeague(tip, q)).toBe(true);
    expect(matchesTeamsOrLeague(tip, "liga")).toBe(false);
    expect(matchesTeamsOrLeague({ match: "Real Madrid vs Barcelona", league: null }, "barc")).toBe(true);
    expect(matchesTeamsOrLeague(tip, "a")).toBe(true); // under 2 characters is no search
  });
  it("the page uses the shared debounced search input and the newest request wins", () => {
    const src = read("app/pages/admin/tips/index.vue");
    expect(src).toMatch(/placeholder="Search teams or league"/);
    expect(src).toMatch(/createSearchInput\(/);
    expect(src).toMatch(/createLatestGate\(\)/);
    expect(src).not.toMatch(/query\.league = search/);
  });
});

describe("tips list on phones: More actions menu", () => {
  it("Edit, Duplicate and Delete", () => {
    expect(tipRowActions("t1")).toEqual([
      { key: "edit", label: "Edit", icon: "edit", to: "/admin/tips/t1/edit" },
      { key: "duplicate", label: "Duplicate", icon: "copy", to: "/admin/tips/create?from=t1" },
      { key: "delete", label: "Delete", icon: "trash", danger: true },
    ]);
  });
  it("menu button semantics, keyboard, Escape, outside tap, 44 px targets", () => {
    const src = read("app/components/admin/RowMenu.vue");
    expect(src).toMatch(/aria-haspopup="menu"/);
    expect(src).toMatch(/:aria-expanded="open"/);
    expect(src).toMatch(/role="menu"/);
    expect(src.match(/ role="menuitem" tabindex="-1"/g)).toHaveLength(2); // link items and button items
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End", "Escape", "Tab"]) expect(src).toContain(`"${k}"`);
    expect(src).toMatch(/\[m\]\("pointerdown", onOutside, true\)/);
    expect(src).toMatch(/min-h-tap min-w-tap/);
    expect(src.match(/flex min-h-tap/g)?.length).toBeGreaterThanOrEqual(3);
    expect(src).toMatch(/name="ellipsis"/);
    expect(src).toMatch(/<Teleport to="body">/);
  });
  it("the phone list uses the menu and Delete goes through the existing confirm dialog; desktop keeps its icons", () => {
    const src = read("app/pages/admin/tips/index.vue");
    expect(src).toMatch(/<AdminRowMenu :items="tipRowActions\(tip\.id\)"/);
    expect(src).toMatch(/if \(key === "delete"\) toDelete\.value = tip/);
    expect(src).toMatch(/<AdminConfirmDialog :open="!!toDelete"/);
    expect(src).toMatch(/:aria-label="`Delete \$\{tip\.match\}`"/); // desktop table icon
  });
});

describe("sticky action bars never cover content", () => {
  it("one shared bar with a measured in-flow spacer", () => {
    const bar = read("app/components/admin/ActionBar.vue");
    expect(bar).toMatch(/data-action-bar-spacer/);
    expect(bar).toMatch(/ResizeObserver/);
    expect(bar).toMatch(/class="action-bar fixed/);
  });
  it("create (quick post and full form), edit, bulk and settle use it; no fixed-padding guesses left", () => {
    for (const f of ["app/components/admin/TipForm.vue", "app/components/admin/QuickPost.vue", "app/pages/admin/tips/bulk.vue", "app/pages/admin/tips/pending.vue"]) {
      const src = read(f);
      expect(src).toMatch(/<AdminActionBar>/);
      expect(src).not.toMatch(/class="action-bar fixed/);
      expect(src).not.toMatch(/class="pb-2[08]"|<form class="pb-20"/);
    }
  });
});

describe("admin promotions: reorder buttons", () => {
  it("are 44 px square and sit side by side, so the row stays compact", () => {
    const src = read("app/pages/admin/promotions.vue");
    expect(src.match(/data-move="-?1" class="inline-flex h-11 w-11/g)).toHaveLength(2);
    expect(src).not.toMatch(/data-move="-?1" class="inline-flex h-8/);
    expect(src).toMatch(/<div class="flex shrink-0" role="group" :aria-label="`Order of/);
  });
});
