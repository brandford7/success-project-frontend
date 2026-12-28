// Readable tip URLs: /tips/<home>-vs-<away>-<yyyy-mm-dd>-<uuid>.
// The page route stays app/pages/tips/[id].vue; it reads the uuid from the end of the segment and 301s any other
// spelling (bare uuid, stale team names or date) to tipPath(tip). Keep this file dependency-free: the sitemap server
// route and the backend's notification copy use the same rules.

export interface TipUrlInput {
  id: string;
  match?: string | null;
  kickoffTime?: string | Date | null;
}

const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** "Manchester United FC" -> "manchester-united-fc"; accents dropped, anything else non-alphanumeric becomes a hyphen. */
export function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** "Arsenal vs Chelsea" -> ["Arsenal", "Chelsea"]; null when the text is not two teams. */
export function matchTeams(match: string | null | undefined): [string, string] | null {
  const parts = String(match ?? "").split(/\s+(?:vs\.?|v\.?|x|-|–)\s+/i);
  return parts.length === 2 && parts[0]!.trim() && parts[1]!.trim() ? [parts[0]!.trim(), parts[1]!.trim()] : null;
}

/** UTC calendar date "2026-12-28", or "" for a missing / invalid date. */
function isoDay(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

/** The slug segment: "arsenal-vs-chelsea-2026-12-28-<uuid>" (falls back gracefully when match or date are missing). */
export function tipSlug(tip: TipUrlInput): string {
  const teams = matchTeams(tip.match);
  const [a, b] = teams ? [slugify(teams[0]), slugify(teams[1])] : ["", ""];
  // names with no Latin letters or digits (e.g. CJK) slug to nothing: then the URL is just date + uuid
  const words = a && b ? `${a}-vs-${b}` : slugify(String(tip.match ?? "")).replace(/^(?:vs-?)+|(?:-?vs)+$/g, "");
  return [words, isoDay(tip.kickoffTime), tip.id].filter(Boolean).join("-");
}

/** Canonical path of a tip page: "/tips/arsenal-vs-chelsea-2026-12-28-<uuid>". */
export function tipPath(tip: TipUrlInput): string {
  return `/tips/${tipSlug(tip)}`;
}

/** The tip uuid at the end of a /tips/<segment> param, or null when there is none. */
export function tipIdFromSlug(segment: string | null | undefined): string | null {
  const m = String(segment ?? "").trim().match(UUID_RE);
  return m ? m[1]!.toLowerCase() : null;
}
