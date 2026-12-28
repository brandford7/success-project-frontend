// Landing pages for real searches (pure, tested in tests/hubs.test.ts): /tips/today, /results, /tips/leagues,
// /tips/league/<slug> and /tips/market/<key>. Copy is neutral and global (no country-specific wording, no "sure"
// or "guaranteed" claims). League slugs use the sitemap's leagueSlug (utils/sitemap.ts) so links, hubs and the sitemap
// can never disagree; market keys are the API's TIP_MARKETS (backend tips/market-hubs.ts).
import type { Tip } from "~/types/tip";
import type { LeagueFacet } from "./tipFilters";
import { leagueSlug, MARKET_HUBS } from "./sitemap";

export type MarketKey = (typeof MARKET_HUBS)[number];

export interface MarketInfo {
  key: MarketKey;
  /** short name for lists and breadcrumbs */
  name: string;
  /** visible h1 */
  h1: string;
  title: string;
  description: string;
  /** 2-4 sentences: what the market is and how it settles */
  intro: string;
  /** canonical category + pick on the tip (the API filters on the same values) */
  category: string;
  pick?: string;
}

export const MARKET_INFO: Record<MarketKey, MarketInfo> = {
  btts: {
    key: "btts", name: "BTTS", h1: "BTTS tips", category: "BTTS",
    title: "Both teams to score (BTTS) tips",
    description: "Free both teams to score (BTTS) tips with odds and kickoff times, plus every settled BTTS result on the public record.",
    intro: "Both teams to score (BTTS, also called GG/NG) is decided by one question: does each team score at least one goal? A BTTS Yes pick wins at 1-1 or 2-1 and loses at 1-0 or 0-0; extra time and penalties do not count. We look for two attacking sides, shaky defences and recent scoring form on both sides.",
  },
  "over-2-5": {
    key: "over-2-5", name: "Over 2.5 goals", h1: "Over 2.5 goals tips", category: "Full Time Goals", pick: "Over 2.5",
    title: "Over 2.5 goals tips and predictions",
    description: "Free over 2.5 goals tips with odds and kickoff times, plus every settled over 2.5 result on the public record.",
    intro: "An over 2.5 goals pick wins when the match ends with three or more goals in total, whoever scores them. A 2-1 or 3-0 wins; 1-1 or 2-0 loses. Only the 90 minutes plus stoppage time count. We favour matches between open, high-scoring teams and avoid fixtures where one side is likely to sit deep.",
  },
  "under-2-5": {
    key: "under-2-5", name: "Under 2.5 goals", h1: "Under 2.5 goals tips", category: "Full Time Goals", pick: "Under 2.5",
    title: "Under 2.5 goals tips and predictions",
    description: "Free under 2.5 goals tips with odds and kickoff times, plus every settled under 2.5 result on the public record.",
    intro: "An under 2.5 goals pick wins when the match ends with two goals or fewer: 0-0, 1-0, 1-1 and 2-0 all win, while 2-1 loses. Only the 90 minutes plus stoppage time count. We look for tight, defensive fixtures, cautious derbies and teams that rarely score or concede many.",
  },
  "home-win": {
    key: "home-win", name: "Home win", h1: "Home win tips", category: "Full Time", pick: "Home win",
    title: "Home win tips and predictions",
    description: "Free home win tips (1 in 1X2) with odds and kickoff times, plus every settled home win result on the public record.",
    intro: "A home win pick (the 1 in 1X2) wins only if the home team is ahead at full time; a draw or an away win loses. Extra time and penalties do not count. We weigh home form, injuries and the gap in quality, and skip short prices that offer little value.",
  },
  "away-win": {
    key: "away-win", name: "Away win", h1: "Away win tips", category: "Full Time", pick: "Away win",
    title: "Away win tips and predictions",
    description: "Free away win tips (2 in 1X2) with odds and kickoff times, plus every settled away win result on the public record.",
    intro: "An away win pick (the 2 in 1X2) wins only if the visiting team is ahead at full time; a draw or a home win loses. Away wins usually pay higher odds because home advantage is real. We pick them when the visitors are clearly stronger or the home side is out of form.",
  },
  draw: {
    key: "draw", name: "Draw", h1: "Draw tips", category: "Full Time", pick: "Draw",
    title: "Draw tips and predictions",
    description: "Free draw tips (X in 1X2) with odds and kickoff times, plus every settled draw result on the public record.",
    intro: "A draw pick (the X in 1X2) wins when the score is level at full time, at 0-0, 1-1 or any equal score. Draws are the hardest result to call, so the odds are higher and losing runs are normal. We only pick them between evenly matched sides where a point suits both.",
  },
  "correct-score": {
    key: "correct-score", name: "Correct score", h1: "Correct score tips", category: "Correct Score",
    title: "Correct score tips and predictions",
    description: "Free correct score tips with odds and kickoff times, plus every settled correct score result on the public record.",
    intro: "A correct score pick wins only if the final score is exactly right after 90 minutes plus stoppage time. The odds are high because most of these picks lose, even good ones. Treat them as small stakes for fun, never as a way to recover losses.",
  },
};

export const MARKET_KEYS = Object.keys(MARKET_INFO) as MarketKey[];
export const isMarketKey = (v: unknown): v is MarketKey => typeof v === "string" && (MARKET_KEYS as string[]).includes(v);

/** The hub a tip belongs to (mirrors the API filter), or null. Used to narrow a list when the API ignores `market`. */
export function marketOfTip(t: Pick<Tip, "category" | "pick">): MarketKey | null {
  const cat = (t.category ?? "").trim().toLowerCase();
  const pick = (t.pick ?? "").trim().toLowerCase();
  for (const m of MARKET_KEYS) {
    const info = MARKET_INFO[m];
    if (cat === info.category.toLowerCase() && (!info.pick || pick === info.pick.toLowerCase())) return m;
  }
  return null;
}

/** League from the facets list for a URL slug (case and accents ignored, exactly as the sitemap builds it); null = 404. */
export function findLeagueBySlug(slug: string, leagues: LeagueFacet[]): LeagueFacet | null {
  const s = String(slug ?? "").trim().toLowerCase();
  if (!s || !/^[a-z0-9-]+$/.test(s)) return null;
  return leagues.find((l) => leagueSlug(l.name) === s) ?? null;
}

export const leagueHubPath = (league: string) => `/tips/league/${leagueSlug(league)}`;
export const marketHubPath = (m: MarketKey) => `/tips/market/${m}`;

// Short, factual intros for leagues our visitors follow most. Anything else gets the general text below.
const LEAGUE_INTROS: Record<string, string> = {
  "premier-league": "The Premier League is England's top division: 20 clubs, 38 rounds from August to May, and the league most of our visitors follow, from South Asia to Africa. Its pace and late goals make totals and BTTS markets popular, while the gap between the top six and the rest shapes the 1X2 prices.",
  "la-liga": "La Liga is Spain's top division: 20 clubs and 38 rounds from August to May. Possession-heavy styles mean many matches are tighter than the big names suggest, so we look closely at home form and goal totals.",
  "serie-a": "Serie A is Italy's top division: 20 clubs and 38 rounds from August to May. It is tactically disciplined, and low-scoring draws are more common than in England, which matters for under 2.5 and draw picks.",
  "bundesliga": "The Bundesliga is Germany's top division: 18 clubs and 34 rounds from August to May. It averages more goals per game than most top leagues, so over 2.5 and BTTS picks come up often.",
  "ligue-1": "Ligue 1 is France's top division: 18 clubs and 34 rounds from August to May. One or two strong favourites meet a large, even middle of the table, so we look for value away from the obvious home wins.",
  "champions-league": "The UEFA Champions League brings Europe's best clubs together from September to the final in late May or early June. League-phase matches are open, while knockout ties over two legs are often cagey in the first game.",
  "europa-league": "The UEFA Europa League runs alongside the Champions League from September to May. Squad rotation is common, so we check team news closely before picking.",
  "ghana-premier-league": "The Ghana Premier League is Ghana's top division. Home advantage is strong and many matches are low-scoring, which shapes our home win and under 2.5 picks.",
  "npfl": "The Nigeria Premier Football League (NPFL) is Nigeria's top division. Home teams win a large share of matches, so away and draw prices need careful checking.",
  "kenya-premier-league": "The Kenyan Premier League is Kenya's top division. Matches are often tight and low-scoring, so we focus on form and goal totals rather than big prices.",
  "eredivisie": "The Eredivisie is the Dutch top division: 18 clubs and 34 rounds. It is one of Europe's highest-scoring leagues, with many open, attacking matches.",
};

/** 2-3 sentences of neutral intro for a league hub. */
export function leagueIntro(name: string): string {
  return LEAGUE_INTROS[leagueSlug(name)]
    ?? `Our ${name} predictions cover the fixtures we think are worth a pick, with the market, the odds when posted and the kickoff time. Every settled ${name} tip stays on the record below, won or lost.`;
}

export const KICKOFF_NOTE = "Kickoff times show in your local time.";
export const METHOD_NOTE = "Each pick is chosen by hand from form, team news and head-to-head records, and every settled tip stays on the public record.";

export function leagueHubMeta(name: string) {
  return {
    h1: `${name} predictions and tips`,
    title: `${name} predictions and tips`,
    description: `Free ${name} predictions with the pick, odds and kickoff time, recent ${name} results and our full record for the league. Tips can lose. 18+.`,
  };
}

export const TODAY_META = {
  h1: "Football predictions today",
  title: "Football predictions today: free tips",
  description: "Today's free football predictions grouped by league, with the pick, odds and kickoff time in your local time, plus yesterday's results. Tips can lose. 18+.",
};
export const RESULTS_META = {
  h1: "Tips results and track record",
  title: "Tips results and track record",
  description: "Every settled free tip, won, lost or void: our overall record, the last 30 days, and results by league and market. Tips can lose. 18+.",
};
export const LEAGUES_META = {
  h1: "Football predictions by league",
  title: "Football predictions by league",
  description: "Pick a league to see upcoming free tips, recent results and our record for that competition. Tips can lose. 18+.",
};

/** BreadcrumbList JSON-LD for a hub: Home > ... > page. Paths are site-relative ("/tips"). */
export function hubBreadcrumbLd(site: string, items: { name: string; path: string }[]) {
  const url = String(site || "").replace(/\/+$/, "");
  const all = [{ name: "Home", path: "/" }, ...items];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, item: `${url}${x.path === "/" ? "/" : x.path}` })),
  };
}

// --- record from facets --------------------------------------------------------------------------------------------
// GET /tips/facets?view=results&status=<won|lost|void> returns per-league (and, on newer APIs, per-market) counts. Three
// calls give the record for every league and market at once. A missing list is "unknown", never zero.
export interface Tally { won: number; lost: number; voided: number; settled: number; winRate: number }
export interface FacetLike { leagues?: { name: string; count: number }[]; markets?: { market: string; count: number }[] | null; total?: number | null }

const tally = (won: number, lost: number, voided: number): Tally => {
  const settled = won + lost + voided;
  return { won, lost, voided, settled, winRate: settled ? (won / settled) * 100 : 0 };
};

export interface HubRecord { overall: Tally; leagues: (Tally & { name: string })[]; markets: (Tally & { market: MarketKey })[] | null }

export function recordFromFacets(won: FacetLike, lost: FacetLike, voided: FacetLike): HubRecord {
  const sumL = (f: FacetLike) => (f.leagues ?? []).reduce((n, l) => n + (Number(l.count) || 0), 0);
  const overall = tally(sumL(won), sumL(lost), sumL(voided));
  const names = new Map<string, string>();
  for (const f of [won, lost, voided]) for (const l of f.leagues ?? []) if (!names.has(l.name.toLowerCase())) names.set(l.name.toLowerCase(), l.name);
  const countL = (f: FacetLike, k: string) => Number(f.leagues?.find((l) => l.name.toLowerCase() === k)?.count ?? 0) || 0;
  const leagues = [...names.entries()]
    .map(([k, name]) => ({ name, ...tally(countL(won, k), countL(lost, k), countL(voided, k)) }))
    .sort((a, b) => b.settled - a.settled || a.name.localeCompare(b.name));
  const hasMarkets = [won, lost, voided].every((f) => Array.isArray(f.markets));
  const countM = (f: FacetLike, k: string) => Number(f.markets?.find((m) => m.market === k)?.count ?? 0) || 0;
  const markets = hasMarkets ? MARKET_KEYS.map((m) => ({ market: m, ...tally(countM(won, m), countM(lost, m), countM(voided, m)) })) : null;
  return { overall, leagues, markets };
}

/** "12 won, 7 lost, 1 void" plus a win rate only from 30 settled tips (small samples are not shown as percentages). */
export function tallyLine(t: Tally | null | undefined): string {
  if (!t || !t.settled) return "No settled tips yet";
  const base = `${t.won} won, ${t.lost} lost, ${t.voided} void`;
  return t.settled >= 30 ? `${base}, ${Math.round(t.winRate)}% won` : base;
}

/** Win rate cell: a whole percentage from 30 settled tips, otherwise null (shown as a dash). */
export const winRateCell = (t: Tally) => (t.settled >= 30 ? `${Math.round(t.winRate)}%` : null);

/** Page number from ?page= (1..500), anything else = 1. */
export function pageParam(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 1 && n <= 500 ? n : 1;
}
