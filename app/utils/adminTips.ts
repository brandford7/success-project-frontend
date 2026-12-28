// Pure helpers for the admin tips screens (unit tested in tests/admin-tips-ux.test.ts).
import type { QueryTipsDto } from "~/types/tip";
import { normalizeSearch } from "./searchInput";
import { validateDraft, hasErrors, isBlankDraft, type TipDraft, type DraftIssue } from "./tipDrafts";

// --- bulk grid: row state -----------------------------------------------------------------------------------------
/**
 * One grid row: blank rows are ignored (no errors, not counted), any other row is "ready" only with no errors. Odds
 * start empty and are required ("Odds are missing"), so a row never counts as ready on a default value.
 */
export function gridRowState(d: TipDraft, now: number, serverError?: string): { blank: boolean; issues: DraftIssue[]; ok: boolean } {
  const blank = isBlankDraft(d);
  const issues = blank ? [] : validateDraft(d, now);
  if (serverError) issues.unshift({ field: "line", message: serverError, level: "error" });
  return { blank, issues, ok: !blank && !hasErrors(issues) };
}
/** "N ready" and "N need fixing" for the action bar. */
export function gridCounts(states: { blank: boolean; ok: boolean }[]): { ready: number; problems: number } {
  return { ready: states.filter((s) => s.ok).length, problems: states.filter((s) => !s.blank && !s.ok).length };
}

// --- tips list: URL filters -> GET /tips query ------------------------------------------------------------------
export interface AdminTipFilters { status?: string; type?: string; when?: string; q?: string; page?: number; limit?: number }

/**
 * The admin list query. The search box ("Search teams or league") sends `search` with `searchIn=teams_league`, so the
 * API matches the match text (both team names) or the league, partial and case-insensitive.
 */
export function adminTipsQuery(f: AdminTipFilters, now: Date, opts: { localSearch?: boolean } = {}): QueryTipsDto {
  // localSearch: an older API without searchIn; load up to 100 tips without the search and match them here
  const query: QueryTipsDto = opts.localSearch ? { page: 1, limit: 100 } : { page: f.page || 1, limit: f.limit || 20 };
  if (f.status) query.status = f.status as QueryTipsDto["status"];
  if (f.type === "vip" || f.type === "free") query.isVip = f.type === "vip";
  const search = normalizeSearch(f.q ?? "");
  if (search && !opts.localSearch) {
    query.search = search;
    query.searchIn = "teams_league";
  }
  if (f.when === "upcoming") query.startDate = now.toISOString();
  if (f.when === "past") query.endDate = now.toISOString();
  return query;
}

/**
 * Last resort for an API that predates `searchIn` (its `league` filter is an exact name, so "prem" would find
 * nothing): the page loads the filtered list without the search and matches home team, away team or league here
 * (partial, case-insensitive), then pages the result itself.
 */
export function matchesTeamsOrLeague(t: { match: string; league?: string | null }, q: string): boolean {
  const n = normalizeSearch(q).toLowerCase();
  if (!n) return true;
  return t.match.toLowerCase().includes(n) || (t.league ?? "").toLowerCase().includes(n);
}

/** An API that predates `searchIn` answers 400 naming it (whitelist validation). */
export function rejectsSearchIn(e: unknown): boolean {
  const r = (e as { response?: { status?: number; data?: { message?: unknown } } })?.response;
  if (r?.status !== 400) return false;
  const m = r.data?.message;
  return (Array.isArray(m) ? m.join(" ") : String(m ?? "")).includes("searchIn");
}

// --- tips list: per-row actions (phones) ---------------------------------------------------------------------------
export interface RowMenuItem { key: string; label: string; icon: string; to?: string; danger?: boolean }

export function tipRowActions(id: string): RowMenuItem[] {
  return [
    { key: "edit", label: "Edit", icon: "edit", to: `/admin/tips/${id}/edit` },
    { key: "duplicate", label: "Duplicate", icon: "copy", to: `/admin/tips/create?from=${id}` },
    { key: "delete", label: "Delete", icon: "trash", danger: true },
  ];
}

// --- settle: team codes shown above the score boxes ----------------------------------------------------------------
const AFFIXES = new Set(["fc", "afc", "cf", "sc", "ac", "as", "ss", "ssc", "cd", "fk", "sk", "bk", "if", "the", "club", "de"]);

/**
 * A 3-letter code for a team, for the small label above its score box: "Liverpool" LIV, "Manchester City" MCI,
 * "Manchester United" MUN, "Dreams FC" DRE, "AC Milan" MIL, "RB Leipzig" RBL (a short all-caps prefix is kept).
 * Accents are dropped ("Mönchengladbach" MON). Empty names give "".
 */
export function teamCode(name: string): string {
  const plain = (name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9\s]/g, " ").trim();
  if (!plain) return "";
  const words = plain.split(/\s+/);
  // a short all-caps prefix that is the club's real initials (RB Leipzig, PSV): keep it as the start of the code
  if (words.length > 1 && /^[A-Z]{2}$/.test(words[0]) && !AFFIXES.has(words[0].toLowerCase())) return (words[0] + words[1][0]).toUpperCase();
  const core = words.filter((w) => !AFFIXES.has(w.toLowerCase()));
  const use = core.length ? core : words;
  if (use.length === 1) return use[0].slice(0, 3).toUpperCase();
  return (use[0][0] + use[use.length - 1].slice(0, 2)).toUpperCase();
}

/** Codes for both sides; if they collide ("Manchester City" v "Manchester Citizens") the labels fall back to Home / Away. */
export function teamCodes(home: string, away: string): [string, string] {
  const a = teamCode(home), b = teamCode(away);
  return a && b && a !== b ? [a, b] : ["Home", "Away"];
}
