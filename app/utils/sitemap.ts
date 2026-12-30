// sitemap.xml content (pure, tested in tests/seo-core.test.ts). The server route fetches the data from the API and
// passes it here. Only free, published tips are listed: the route calls the API anonymously, which never returns VIP
// tip details, and locked VIP pages are noindex anyway.
import { slugify, tipPath } from "./tipUrl";

export interface SitemapTip { id: string; match: string; league?: string | null; kickoffTime: string; updatedAt?: string | null; createdAt?: string | null; isVip?: boolean; status?: string }
export interface SitemapInput {
  upcoming: SitemapTip[];
  results: SitemapTip[];
  leagues: string[];
  /** active tipster profiles (the API lists only active ones) with their last change */
  tipsters?: { handle: string; lastmod: string }[];
  /** build/deploy time, used for pages that have no data-driven date */
  now?: Date;
}

/** Market hub slugs (/tips/market/<key>), the same keys as the API's TIP_MARKETS. */
export const MARKET_HUBS = ["btts", "over-2-5", "under-2-5", "home-win", "away-win", "draw", "correct-score"] as const;

/** League hub slug: lowercase, hyphenated league name ("Premier League" -> "premier-league"). */
export const leagueSlug = (league: string) => slugify(league);

/** Upper bound of tip URLs per sitemap; split into a sitemap index well before the 50,000 limit matters. */
export const SITEMAP_TIP_CAP = 500;

// Static pages: their content changes with the tips (home, tips, leaderboard) or on a known date (legal pages).
const LEGAL: Record<string, string> = {
  "/terms": "2026-12-30",
  "/privacy": "2026-12-24",
  "/responsible-gambling": "2026-12-28",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function day(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
const tipMod = (t: SitemapTip) => day(t.updatedAt) ?? day(t.createdAt) ?? day(t.kickoffTime);
function newest(list: SitemapTip[]): string | null {
  let best: string | null = null;
  for (const t of list) { const m = tipMod(t); if (m && (!best || m > best)) best = m; }
  return best;
}

function newestStamp(list: string[]): string | null {
  let best: string | null = null;
  for (const v of list) { const m = day(v); if (m && (!best || m > best)) best = m; }
  return best;
}

export interface SitemapEntry { loc: string; lastmod: string }

export function sitemapEntries(input: SitemapInput): SitemapEntry[] {
  const now = (input.now ?? new Date()).toISOString();
  const free = (l: SitemapTip[]) => l.filter((t) => t && t.id && !t.isVip);
  const upcoming = free(input.upcoming);
  const results = free(input.results);
  const all = [...upcoming, ...results];
  const latest = newest(all) ?? now;
  const latestResult = newest(results) ?? latest;

  const out: SitemapEntry[] = [
    { loc: "/", lastmod: latest },
    { loc: "/tips", lastmod: latest },
    { loc: "/tips/today", lastmod: newest(upcoming) ?? latest },
    { loc: "/tips/leagues", lastmod: latest },
    { loc: "/results", lastmod: latestResult },
    { loc: "/leaderboard", lastmod: latestResult },
    { loc: "/vip/pricing", lastmod: now },
    { loc: "/bookmakers", lastmod: now },
    { loc: "/tipsters", lastmod: newestStamp((input.tipsters ?? []).map((t) => t.lastmod)) ?? now },
    ...Object.entries(LEGAL).map(([loc, d]) => ({ loc, lastmod: `${d}T00:00:00.000Z` })),
  ];

  const seenLeague = new Set<string>();
  for (const league of input.leagues) {
    const slug = leagueSlug(String(league ?? ""));
    if (!slug || seenLeague.has(slug)) continue;
    seenLeague.add(slug);
    const mine = all.filter((t) => t.league && leagueSlug(t.league) === slug);
    out.push({ loc: `/tips/league/${slug}`, lastmod: newest(mine) ?? latest });
  }
  for (const m of MARKET_HUBS) out.push({ loc: `/tips/market/${m}`, lastmod: latest });

  const seenHandle = new Set<string>();
  for (const t of input.tipsters ?? []) {
    const h = String(t?.handle ?? "").toLowerCase();
    if (!/^[a-z0-9_-]{3,24}$/.test(h) || seenHandle.has(h)) continue;
    seenHandle.add(h);
    out.push({ loc: `/tipsters/${h}`, lastmod: day(t.lastmod) ?? now });
  }

  const seenTip = new Set<string>();
  for (const t of all) {
    if (seenTip.size >= SITEMAP_TIP_CAP) break;
    if (seenTip.has(t.id)) continue;
    seenTip.add(t.id);
    out.push({ loc: tipPath(t), lastmod: tipMod(t) ?? latest });
  }
  return out;
}

export function sitemapXml(site: string, entries: SitemapEntry[]): string {
  const base = site.replace(/\/+$/, "");
  const urls = entries.map((e) => `<url><loc>${esc(base + e.loc)}</loc><lastmod>${e.lastmod}</lastmod></url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}
