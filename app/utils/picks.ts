// Pick suggestions for the admin tip form (tested in tests/qa-fixes.test.ts).
// The same pick name ("Over 2.5") exists in several markets, so full-time markets rank first and an exact name that
// maps to more than one market asks the admin to choose.
/** Canonical markets (the API's catalogue names), in the order every picker lists them: Full Time first. */
export const CANONICAL_MARKETS = ["Full Time", "Full Time Goals", "BTTS", "FT Double Chance", "DNB", "Correct Score"] as const;
/** Canonical picks with their market: the API's readable labels (backend markets.ts). */
export const CANONICAL_PICKS: { name: string; category: string }[] = [
  { name: "Home win", category: "Full Time" }, { name: "Draw", category: "Full Time" }, { name: "Away win", category: "Full Time" },
  ...["0.5", "1.5", "2.5", "3.5", "4.5"].flatMap((l) => [{ name: `Over ${l}`, category: "Full Time Goals" }, { name: `Under ${l}`, category: "Full Time Goals" }]),
  { name: "Both teams to score: Yes", category: "BTTS" }, { name: "Both teams to score: No", category: "BTTS" },
  { name: "Home or draw", category: "FT Double Chance" }, { name: "Draw or away", category: "FT Double Chance" }, { name: "Home or away", category: "FT Double Chance" },
  { name: "Home (draw no bet)", category: "DNB" }, { name: "Away (draw no bet)", category: "DNB" },
];
/** Market options for a select: canonical first, then the current value if it is something else. */
export function marketOptions(current = ""): string[] {
  const c = current.trim();
  return c && !CANONICAL_MARKETS.some((m) => m.toLowerCase() === c.toLowerCase()) ? [...CANONICAL_MARKETS, c] : [...CANONICAL_MARKETS];
}

export interface PickOption { id: number | string; name: string; category: string; usageCount: number }

export const isHalfMarket = (category: string) => /half|1st|2nd|first|second/i.test(category);

/**
 * One market order everywhere picks are listed: Full Time (1X2 / match result / full-time goals) first, then the
 * common ones (over/under goals, both teams to score, double chance, draw no bet), then others; team, half-time and
 * prop markets last.
 */
export function marketRank(category: string): number {
  const c = (category || "").toLowerCase();
  if (/half|1st|2nd|first|second|ht\/ft/.test(c)) return 9;
  if (/home team|away team|team goals|corner|card|booking|player|scorer|minute/.test(c)) return 7;
  if (/double chance/.test(c)) return 3;
  if (/draw no bet|dnb/.test(c)) return 4;
  if (/btts|both teams/.test(c)) return 2;
  if (/correct score/.test(c)) return 6;
  if (/goal|over|under|total/.test(c)) return 1;
  if (/full ?time|1x2|match result|match winner|^ft\b/.test(c)) return 0;
  return 5;
}

export function rankPicks<T extends PickOption>(all: T[], query: string, limit = 8): T[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const key = (p: T) => {
    const n = p.name.toLowerCase();
    return [n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3, marketRank(p.category), -p.usageCount];
  };
  const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  return all.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)).sort((a, b) => cmp(key(a), key(b))).slice(0, limit);
}

/** Markets that have a pick with exactly this name, in market order (Full Time first). */
export function marketsFor<T extends PickOption>(all: T[], name: string): T[] {
  const n = (name || "").toLowerCase().trim();
  if (!n) return [];
  return all.filter((p) => p.name.toLowerCase() === n).sort((a, b) => marketRank(a.category) - marketRank(b.category) || b.usageCount - a.usageCount);
}

/** Market to use for a typed name: keep the current one when it is valid for the name, else the first (full time). */
export function marketForName<T extends PickOption>(all: T[], name: string, current?: string): T | null {
  const list = marketsFor(all, name);
  return list.find((p) => p.category === current) ?? list[0] ?? null;
}

/** Autocomplete pick suggestions: best name match first, then market order (Full Time first), then most used. */
export function orderPickSuggestions<T extends { value: string; category?: string; count?: number }>(list: T[], q: string): T[] {
  const k = q.trim().toLowerCase();
  const nameRank = (v: string) => { const n = v.toLowerCase(); return n === k ? 0 : n.startsWith(k) ? 1 : 2; };
  const canon = (x: T) => (CANONICAL_PICKS.some((c) => c.name.toLowerCase() === x.value.toLowerCase() && c.category.toLowerCase() === (x.category ?? "").toLowerCase()) ? 0 : 1);
  return [...list].sort((a, b) => nameRank(a.value) - nameRank(b.value) || marketRank(a.category ?? "") - marketRank(b.category ?? "") || canon(a) - canon(b) || (b.count ?? 0) - (a.count ?? 0));
}
