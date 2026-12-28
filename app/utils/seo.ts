// Search metadata helpers (pure, tested in tests/seo-core.test.ts): tip page titles and descriptions, and JSON-LD
// (Organization on every page, BreadcrumbList and SportsEvent on tip pages). Never Review, AggregateRating or Product:
// self-serving ratings and gambling "products" are against Google's guidelines (SEO_AUDIT.md section 3).
import { matchTeams, slugify, tipPath, type TipUrlInput } from "./tipUrl";

export const BRAND = "Success Secrets Bet";
export const BRAND_ALTERNATES = ["Success Secret Bet", "successsecretbet"];

export interface SeoTip extends TipUrlInput {
  match: string;
  league?: string | null;
  kickoffTime: string;
  pick?: string | null;
  category?: string | null;
  odds?: number | string | null;
  status?: string | null;
  isVip?: boolean;
  homeScore?: number | null;
  awayScore?: number | null;
  country?: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "28 Dec 2026" (UTC calendar date, identical on every runtime). */
export function seoDate(v: string | Date): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "Mon 28 Dec 2026" */
export function seoDayDate(v: string | Date): string {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : `${DAYS[d.getUTCDay()]} ${seoDate(d)}`;
}

/** "Arsenal vs Chelsea" whatever separator the tip was posted with ("v", "-", "vs."). */
export function matchName(match: string): string {
  const t = matchTeams(match);
  return t ? `${t[0]} vs ${t[1]}` : match.trim();
}

/**
 * Free (or unlocked) tip page title, without the site name (app.vue's titleTemplate adds " | Success Secrets Bet"):
 * "Arsenal vs Chelsea prediction, 28 Dec 2026 · Premier League". `market` is added when another tip on the same match
 * and day exists, so the two pages do not share a title: "..., 28 Dec 2026 · BTTS · Premier League".
 */
export function tipTitle(tip: SeoTip, market?: string | null): string {
  const parts = [`${matchName(tip.match)} prediction, ${seoDate(tip.kickoffTime)}`];
  if (market) parts.push(market);
  if (tip.league) parts.push(tip.league);
  return parts.join(" · ");
}

/** Locked VIP tip: neutral, never the pick. "VIP tip: Arsenal vs Chelsea, 28 Dec 2026" */
export function lockedTipTitle(tip: Pick<SeoTip, "match" | "kickoffTime"> | null | undefined): string {
  if (!tip?.match) return "VIP tip";
  const date = tip.kickoffTime ? seoDate(tip.kickoffTime) : "";
  return `VIP tip: ${matchName(tip.match)}${date ? `, ${date}` : ""}`;
}

const STATUS_WORD: Record<string, string> = { won: "won", lost: "lost", void: "was void" };

/**
 * Description built from the data. Free tips include the pick (it is on the page anyway); VIP tips never do.
 * "Our pick for Arsenal vs Chelsea (Premier League, Mon 28 Dec 2026): Home win at 1.85. Reasoning, kickoff time and
 * the result once settled. 18+."
 */
export function tipDescription(tip: SeoTip, pickLabel?: string): string {
  const where = [tip.league, seoDayDate(tip.kickoffTime)].filter(Boolean).join(", ");
  const head = `${matchName(tip.match)}${where ? ` (${where})` : ""}`;
  if (tip.isVip) return `VIP members' pick for ${head}. Kickoff time, and the result once the match is settled. 18+.`;
  const pick = (pickLabel || tip.pick || "").trim();
  const odds = Number(tip.odds);
  const call = pick ? `${pick}${Number.isFinite(odds) && odds > 1 ? ` at ${odds.toFixed(2)}` : ""}` : "";
  const status = String(tip.status || "pending");
  if (status !== "pending" && STATUS_WORD[status]) {
    const score = tip.homeScore != null && tip.awayScore != null ? ` (${tip.homeScore}-${tip.awayScore})` : "";
    return `Our pick for ${head}${call ? `: ${call}` : ""}. The tip ${STATUS_WORD[status]}${score}. Reasoning and the full record of results. 18+.`;
  }
  return `Our pick for ${head}${call ? `: ${call}` : ""}. Reasoning, kickoff time and the result once settled. 18+.`;
}

export function lockedTipDescription(tip: Pick<SeoTip, "match" | "kickoffTime" | "league"> | null | undefined): string {
  if (!tip?.match) return "A VIP football tip for members.";
  const where = [tip.league, tip.kickoffTime ? seoDayDate(tip.kickoffTime) : ""].filter(Boolean).join(", ");
  return `VIP members' pick for ${matchName(tip.match)}${where ? ` (${where})` : ""}. 18+.`;
}

// --- JSON-LD -----------------------------------------------------------------------------------------------------------

const base = (site: string) => site.replace(/\/+$/, "");

export function organizationLd(site: string, sameAs: string[] = []) {
  const url = base(site);
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${url}/#organization`,
    name: BRAND,
    alternateName: BRAND_ALTERNATES,
    url: `${url}/`,
    logo: `${url}/android-chrome-512x512.png`,
  };
  const links = sameAs.filter((s) => /^https:\/\//.test(s));
  if (links.length) ld.sameAs = links;
  return ld;
}

/** Home > Tips > League > Match (the league crumb links to its hub page). */
export function tipBreadcrumbLd(site: string, tip: SeoTip) {
  const url = base(site);
  const items: { name: string; item: string }[] = [
    { name: "Home", item: `${url}/` },
    { name: "Tips", item: `${url}/tips` },
  ];
  const league = tip.league ? slugify(tip.league) : "";
  if (league) items.push({ name: tip.league!, item: `${url}/tips/league/${league}` });
  items.push({ name: matchName(tip.match), item: `${url}${tipPath(tip)}` });
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, item: x.item })),
  };
}

/** The match itself: teams and UTC start time. No odds, picks, offers or ratings. `location` only when known. */
export function sportsEventLd(site: string, tip: SeoTip, location?: string | null) {
  const teams = matchTeams(tip.match);
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: matchName(tip.match),
    sport: "Soccer",
    startDate: new Date(tip.kickoffTime).toISOString(),
    url: `${base(site)}${tipPath(tip)}`,
  };
  if (teams) {
    ld.homeTeam = { "@type": "SportsTeam", name: teams[0] };
    ld.awayTeam = { "@type": "SportsTeam", name: teams[1] };
  }
  if (tip.league) ld.superEvent = { "@type": "SportsEvent", name: tip.league };
  if (location) ld.location = { "@type": "Place", name: location };
  return ld;
}

/** JSON for a <script type="application/ld+json">: "<" escaped so team names can never close the script element. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
