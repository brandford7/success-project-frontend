// Tips browser: filter state <-> URL query <-> API query. Pure functions (unit tested in tests/tip-filters.test.ts).
//
// Days are UTC calendar days because the API treats startDate/endDate as whole UTC days.
// URL keys: tab=results (default upcoming), day=YYYY-MM-DD (default: all), league, access=free|vip, q (team search),
// result=won|lost|void (Results tab only). Legacy links (?view=results, ?date=today|tomorrow|week, ?status=won) still work.
import type { QueryTipsDto, Tip } from "~/types/tip";
import { normalizeSearch } from "./searchInput";

export type TipTab = "upcoming" | "results";
export type TipResult = "" | "won" | "lost" | "void";
export type TipAccess = "" | "free" | "vip";
export interface TipFilters {
  tab: TipTab;
  day: string; // "" = all days for the tab
  league: string;
  access: TipAccess;
  q: string;
  result: TipResult;
}
export interface DayOption { key: string; label: string; long: string }
export interface LeagueFacet { name: string; country?: string; count: number }
export interface TipFacets { leagues: LeagueFacet[]; days: Record<string, number>; total: number | null }

const DAY = 864e5;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const RESULTS: TipResult[] = ["won", "lost", "void"];

export const ymd = (now: number, offsetDays = 0) => new Date(now + offsetDays * DAY).toISOString().slice(0, 10);
const validDay = (v: string) => ISO_DAY.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().startsWith(v);
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseFilters(query: Record<string, unknown>, now = Date.now()): TipFilters {
  const today = ymd(now);
  let tab: TipTab = query.tab === "results" || query.view === "results" ? "results" : "upcoming";
  let day = str(query.day, 10);
  if (!validDay(day)) day = "";
  // legacy ?date=
  if (!day && query.date === "today") day = today;
  if (!day && query.date === "tomorrow") day = ymd(now, 1);
  // legacy ?status=
  const status = str(query.status);
  let result = str(query.result) as TipResult;
  if (!RESULTS.includes(result)) result = RESULTS.includes(status as TipResult) ? (status as TipResult) : "";
  if (status === "pending") tab = "upcoming";
  else if (result && query.tab !== "upcoming") tab = "results";
  // a day decides its own tab: past days are results, future days are upcoming (today belongs to both)
  if (day && day < today) tab = "results";
  if (day && day > today) tab = "upcoming";
  if (tab === "upcoming") result = "";
  const access = (["free", "vip"].includes(str(query.access)) ? str(query.access) : "") as TipAccess;
  return { tab, day, league: str(query.league), access, q: normalizeSearch(str(query.q, 300)), result };
}

/** URL query for a filter state; defaults are omitted so the plain /tips URL is the default view. */
export function toRouteQuery(f: TipFilters): Record<string, string> {
  const r: Record<string, string> = {};
  if (f.tab === "results") r.tab = "results";
  if (f.day) r.day = f.day;
  if (f.league) r.league = f.league;
  if (f.access) r.access = f.access;
  if (f.q) r.q = f.q;
  if (f.tab === "results" && f.result) r.result = f.result;
  return r;
}

/** Apply a change and return the next state; switching tab drops the day and result that belong to the other tab. */
export function patchFilters(f: TipFilters, patch: Partial<TipFilters>): TipFilters {
  const next = { ...f, ...patch };
  if (patch.tab && patch.tab !== f.tab) {
    if (!("day" in patch)) next.day = "";
    if (!("result" in patch)) next.result = "";
  }
  if (next.tab === "upcoming") next.result = "";
  return next;
}

/**
 * List request for a filter state. The API's `view` picks the set and order: upcoming = pending, soonest first;
 * results = won/lost/void, newest first (a result chip narrows it with `status`). A day is one UTC (Ghana) date.
 * `fixedVip` is set on the VIP page (its endpoint is VIP only).
 */
export function toApiQuery(f: TipFilters, now = Date.now(), opts: { page?: number; limit?: number; fixedVip?: boolean } = {}): QueryTipsDto {
  const r: QueryTipsDto = { page: opts.page ?? 1, limit: opts.limit ?? 12, view: f.tab };
  if (f.day) { r.startDate = f.day; r.endDate = f.day; }
  else if (f.tab === "upcoming") r.startDate = ymd(now); // unsettled matches from earlier days are not "upcoming"
  if (f.tab === "results" && f.result) r.status = f.result as QueryTipsDto["status"];
  if (f.league) r.league = f.league;
  if (!opts.fixedVip && f.access) r.isVip = f.access === "vip";
  if (f.q) r.search = f.q;
  return r;
}

/**
 * Facet requests (GET /tips/facets takes the list params without paging).
 * `days`: per-day counts for the strip; the API always returns today-7 .. today+7, so the day itself is left out.
 * `leagues`: leagues for the current view, ignoring the chosen league.
 */
export function toFacetQuery(f: TipFilters, kind: "days" | "leagues", now = Date.now(), fixedVip = false): QueryTipsDto {
  const { page, limit, ...q } = toApiQuery(kind === "days" ? { ...f, day: "" } : { ...f, league: "" }, now, { fixedVip });
  if (kind === "days") { delete q.startDate; delete q.endDate; }
  return q;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
export function dayLabel(key: string, now = Date.now()): string {
  const today = ymd(now);
  if (key === today) return "Today";
  if (key === ymd(now, 1)) return "Tomorrow";
  if (key === ymd(now, -1)) return "Yesterday";
  const d = new Date(key + "T00:00:00Z");
  const near = Math.abs(+d - Date.parse(today + "T00:00:00Z")) < 7 * DAY;
  return fmt(near ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short", ...(d.getUTCFullYear() !== new Date(now).getUTCFullYear() ? { year: "numeric" } : {}) }).format(d);
}
export const dayLong = (key: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(key + "T00:00:00Z"));

/** Upcoming: today and the next 6 days. Results: today and the previous 6 days (most recent first). */
export function dayStrip(tab: TipTab, now = Date.now()): DayOption[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = ymd(now, tab === "upcoming" ? i : -i);
    return { key, label: dayLabel(key, now), long: dayLong(key) };
  });
}

/** Allowed range for the date picker on each tab. */
export function dateBounds(tab: TipTab, now = Date.now()): { min: string; max: string } {
  return tab === "upcoming" ? { min: ymd(now), max: ymd(now, 365) } : { min: ymd(now, -730), max: ymd(now) };
}

/** Nearest day in the strip with tips, for empty states; null when unknown. */
export function nearestDayWithTips(f: TipFilters, days: Record<string, number>, now = Date.now()): string | null {
  const from = Date.parse((f.day || ymd(now)) + "T00:00:00Z");
  const options = dayStrip(f.tab, now).filter((d) => d.key !== f.day && (days[d.key] ?? 0) > 0);
  options.sort((a, b) => Math.abs(Date.parse(a.key) - from) - Math.abs(Date.parse(b.key) - from));
  return options[0]?.key ?? null;
}

/** Safety net for the tab a tip is shown in (the API's `view` already does this). */
export function visibleInTab(t: Pick<Tip, "status">, f: TipFilters): boolean {
  return f.tab === "results" ? t.status !== "pending" : t.status === "pending";
}

/** Client-side team search, used only while the API does not accept `search`. */
export const matchesSearch = (t: Pick<Tip, "match">, q: string) => !q || t.match.toLowerCase().includes(q.toLowerCase());

/** Accepts the facets payload in the shapes the API may use; anything missing becomes empty. */
export function normalizeFacets(raw: any): TipFacets {
  const leagues: LeagueFacet[] = (Array.isArray(raw?.leagues) ? raw.leagues : [])
    .map((x: any) => ({ name: String(x?.name ?? x?.league ?? ""), country: x?.country || undefined, count: Number(x?.count ?? x?.total ?? 0) }))
    .filter((x: LeagueFacet) => x.name);
  const days: Record<string, number> = {};
  const rd = raw?.days ?? raw?.perDay ?? raw?.dates;
  if (Array.isArray(rd)) for (const x of rd) { const k = String(x?.date ?? x?.day ?? "").slice(0, 10); if (k) days[k] = Number(x?.count ?? x?.total ?? 0); }
  else if (rd && typeof rd === "object") for (const [k, v] of Object.entries(rd)) days[k.slice(0, 10)] = Number(v) || 0;
  const total = raw && raw.total !== undefined && raw.total !== null && !Number.isNaN(Number(raw.total)) ? Number(raw.total) : null;
  return { leagues, days, total };
}

export function activeFilterCount(f: TipFilters): number {
  return [f.day, f.league, f.access, f.q, f.result].filter(Boolean).length;
}
