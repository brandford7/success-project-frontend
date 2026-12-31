import type { FormLetter, SettleFlag, TipEditEntry, TipsterStats, TipsterTipInput } from "~/types/tipsters";
import { bannedMessage, bannedPhrase, brandProblem, contactProblem, displayNameStaffProblem, handleReserved, lengthProblem, normalizeText, TEXT_HARD_MAX, visibleAlnum, zalgoProblem } from "./tipster-text";
import { formatDay, formatKickoffTime, formatShortDateTime, zoneLabel } from "./format";

/**
 * Tipster marketplace rules on the client, mirroring the API (backend src/tipsters/tipster-rules.ts and
 * tipsters.constants.ts). The API checks everything again; these only give instant feedback.
 */

export const HANDLE_RE = /^[a-z0-9_-]{3,24}$/;
export const RESERVED_HANDLES = new Set([
  "admin", "administrator", "api", "apply", "me", "mod", "moderator", "new", "official", "root", "staff", "success",
  "successsecrets", "successsecretsbet", "ssb", "support", "help", "team", "tips", "tipster", "tipsters", "vip", "system",
  "settings", "dashboard", "sitemap",
]);
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 400;
export const LEAGUES_MAX = 10;
export const LEAGUE_MAX = 40;
export const REASONING_MAX = 1000;
export const REASON_MAX = 400;
export const LOCK_BEFORE_KICKOFF_MS = 5 * 60_000;
export const MAX_AHEAD_MS = 14 * 86_400_000;
export const DAILY_TIP_CAP = 10;
export const ODDS_MIN = 1.1;
export const ODDS_MAX = 10;
export const RANKED_MIN_SETTLED = 20;
/** A tip can be withdrawn only this soon after posting (and before the lock). */
export const WITHDRAW_WINDOW_MS = 10 * 60_000;

/** The markets tipsters can use: category -> picks (the stored labels). */
export const TIPSTER_MARKETS: { category: string; label: string; picks: string[] }[] = [
  { category: "Full Time", label: "Full time result", picks: ["Home win", "Draw", "Away win"] },
  { category: "Full Time Goals", label: "Goals", picks: ["Over 2.5", "Under 2.5"] },
  { category: "BTTS", label: "Both teams to score", picks: ["Both teams to score: Yes", "Both teams to score: No"] },
];

export const SORT_OPTIONS: { value: "profit" | "winRate" | "tips"; label: string }[] = [
  { value: "winRate", label: "Win rate" },
  { value: "profit", label: "Profit" },
  { value: "tips", label: "Most tips" },
];

export function handleProblem(h: string): string | null {
  if (!HANDLE_RE.test(h)) return "3 to 24 characters: lowercase letters, numbers, _ or -";
  if ((h.match(/[a-z0-9]/g) ?? []).length < 3) return "At least 3 letters or numbers";
  if (RESERVED_HANDLES.has(h) || RESERVED_HANDLES.has(h.replace(/[-_]/g, "")) || handleReserved(h)) return "That handle is reserved. Choose another one";
  return bannedPhrase(h) ? bannedMessage(bannedPhrase(h)!) : null;
}

/** Display name: length, 2 visible letters or digits, no staff or site look-alikes, no contact details, no promises. */
export function displayNameProblem(name: string): string | null {
  const dn = name.trim();
  if (dn.length < DISPLAY_NAME_MIN || dn.length > DISPLAY_NAME_MAX) return `${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters`;
  if (visibleAlnum(dn) < 2) return "At least 2 letters or numbers";
  return zalgoProblem(dn) ?? displayNameStaffProblem(dn) ?? brandProblem([dn], { name: true }) ?? textProblem(dn);
}

/** Free text (bio, leagues, reasoning, match, league): stacked marks, promises, contact details, the site name. */
export function textProblem(...texts: Array<string | null | undefined>): string | null {
  for (const t of texts) {
    if (!t) continue;
    if (t.length > TEXT_HARD_MAX) return `${TEXT_HARD_MAX} characters at most`;
    const n = normalizeText(t).length;
    if (n > TEXT_HARD_MAX || n > 2 * t.length) return "Too long once special characters are counted as the letters they stand for. Use plain letters";
  }
  const z = zalgoProblem(...texts);
  if (z) return z;
  const b = bannedPhrase(...texts);
  if (b) return bannedMessage(b);
  return contactProblem(...texts) ?? brandProblem(texts) ?? null;
}

/** Suggest a handle from a display name: "Kofi Mensah" -> "kofi_mensah". */
export function suggestHandle(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
}

export interface ApplicationForm { handle: string; displayName: string; bio: string; leagues: string[] }

export function applicationProblems(f: ApplicationForm, handleFixed = false): Partial<Record<keyof ApplicationForm, string>> {
  const p: Partial<Record<keyof ApplicationForm, string>> = {};
  if (!handleFixed) { const hp = handleProblem(f.handle.trim()); if (hp) p.handle = hp; }
  const dp = displayNameProblem(f.displayName);
  if (dp) p.displayName = dp;
  if (f.bio.trim().length > BIO_MAX) p.bio = `${BIO_MAX} characters at most`;
  else { const bp = textProblem(f.bio); if (bp) p.bio = bp; }
  if (f.leagues.length > LEAGUES_MAX) p.leagues = `Choose at most ${LEAGUES_MAX} leagues`;
  else if (f.leagues.some((l) => l.length > LEAGUE_MAX)) p.leagues = `League names are ${LEAGUE_MAX} characters at most`;
  else { const lp = textProblem(...f.leagues); if (lp) p.leagues = lp; }
  return p;
}

/** Add a league to the list: trimmed, no case-insensitive duplicates, capped. */
export function addLeague(list: string[], name: string): string[] {
  const t = name.trim().replace(/\s+/g, " ");
  if (!t || list.length >= LEAGUES_MAX || list.some((l) => l.toLowerCase() === t.toLowerCase())) return list;
  return [...list, t.slice(0, LEAGUE_MAX)];
}

/* ---------- lock window ---------- */

export const lockTime = (kickoff: string | Date) => new Date(new Date(kickoff).getTime() - LOCK_BEFORE_KICKOFF_MS);
export const isLocked = (kickoff: string | Date, now = Date.now()) => new Date(kickoff).getTime() - now <= LOCK_BEFORE_KICKOFF_MS;

/** "Locks at 14:55 GMT": GMT when tz is undefined (server render and hydration), else in that IANA zone. */
export function locksAtLabel(kickoff: string | Date, tz?: string): string {
  const d = lockTime(kickoff);
  return `Locks at ${formatKickoffTime(d, tz)} ${zoneLabel(d, tz)}`;
}

/** "14:55 GMT" (GMT when tz is undefined), as the kickoff times on the site. */
export function timeLabel(v: string | Date, tz?: string): string {
  const d = new Date(v);
  return `${formatKickoffTime(d, tz)} ${zoneLabel(d, tz)}`;
}

/* ---------- tip form ---------- */

/** Kickoffs sit on a 5-minute mark (mirrors the API; every zone offset is a multiple of 15 minutes). */
export const KICKOFF_STEP_MS = 5 * 60_000;
export const KICKOFF_STEP_MSG = "Kickoff must be on a 5-minute mark, for example 17:00 or 17:05";

export interface TipForm { match: string; league: string; kickoffLocal: string; category: string; pick: string; odds: string; reasoning: string }
export const blankTipForm = (): TipForm => ({ match: "", league: "", kickoffLocal: "", category: "Full Time", pick: "", odds: "", reasoning: "" });

const TEAM_SEPARATOR = /\s+(?:vs\.?|v\.?|x|-|–|—)\s+/i;
export function matchProblem(match: string): string | null {
  const parts = match.split(TEAM_SEPARATOR).map((s) => s.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) return 'Write it as "Home vs Away"';
  const norm = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (norm(parts[0]) === norm(parts[1])) return "Home and away teams must be different";
  return null;
}

/** <input type="datetime-local"> value (viewer's local time) <-> ISO. */
export function localToIso(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export function isoToLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function tipFormProblems(f: TipForm, now = Date.now()): Partial<Record<keyof TipForm, string>> {
  const p: Partial<Record<keyof TipForm, string>> = {};
  const mp = matchProblem(f.match.trim());
  if (mp) p.match = mp;
  else { const tp = textProblem(f.match); if (tp) p.match = tp; }
  if (!f.league.trim()) p.league = "Enter the league";
  else if (f.league.trim().length > 100) p.league = "100 characters at most";
  else { const tp = textProblem(f.league); if (tp) p.league = tp; }
  const iso = localToIso(f.kickoffLocal);
  if (!iso) p.kickoffLocal = "Choose the kickoff date and time";
  else if (new Date(iso).getTime() % KICKOFF_STEP_MS !== 0) p.kickoffLocal = KICKOFF_STEP_MSG;
  else if (isLocked(iso, now)) p.kickoffLocal = "Kickoff must be at least 5 minutes from now";
  else if (new Date(iso).getTime() - now > MAX_AHEAD_MS) p.kickoffLocal = "Kickoff must be within the next 14 days";
  const market = TIPSTER_MARKETS.find((m) => m.category === f.category);
  if (!market) p.category = "Choose a market";
  else if (!market.picks.includes(f.pick)) p.pick = "Choose a pick";
  const odds = Number(f.odds.replace(",", "."));
  if (!f.odds.trim() || !Number.isFinite(odds)) p.odds = "Enter the odds, for example 1.85";
  else if (Math.abs(odds * 100 - Math.round(odds * 100)) > 1e-6) p.odds = "2 decimal places at most";
  else if (odds < ODDS_MIN || odds > ODDS_MAX) p.odds = `Between ${ODDS_MIN.toFixed(2)} and ${ODDS_MAX.toFixed(2)}`;
  if (f.reasoning.trim().length > REASONING_MAX) p.reasoning = `${REASONING_MAX} characters at most`;
  else { const tp = textProblem(f.reasoning) ?? lengthProblem(f.reasoning.trim(), REASONING_MAX, "Reasoning"); if (tp) p.reasoning = tp; }
  // the API reads match, league and reasoning together for contact details split across them
  if (!p.match && !p.league && !p.reasoning) { const tp = contactProblem(f.match, f.league, f.reasoning); if (tp) p.reasoning = tp; }
  return p;
}

/** Problems for an edit: only the reasoning can change after posting. */
export function tipEditProblems(f: TipForm): Partial<Record<keyof TipForm, string>> {
  const all = tipFormProblems(f);
  return all.reasoning ? { reasoning: all.reasoning } : {};
}

/** The body of an edit: the reasoning only (match, league, kickoff, market, pick and odds are fixed). */
export function tipEditBody(f: TipForm): { reasoning: string } {
  return { reasoning: f.reasoning.trim() };
}

/* ---------- withdrawing and the edit log ---------- */

/** End of the withdraw window: 10 minutes after posting, never after the lock (mirrors the API). */
export function withdrawableUntil(postedAt: string | Date, kickoff: string | Date): Date {
  return new Date(Math.min(new Date(postedAt).getTime() + WITHDRAW_WINDOW_MS, lockTime(kickoff).getTime()));
}
export const canWithdraw = (t: { postedAt: string; kickoffTime: string; status: string }, now = Date.now()) =>
  t.status === "pending" && now < withdrawableUntil(t.postedAt, t.kickoffTime).getTime();

const FIELD_LABEL: Record<string, string> = { reasoning: "Reasoning", odds: "Odds", pick: "Pick" };
const shortValue = (v: unknown) => {
  if (v === null || v === undefined || v === "") return "(none)";
  const s = typeof v === "number" ? v.toFixed(2) : String(v);
  return s.length > 80 ? `${s.slice(0, 79)}\u2026` : s;
};
/** One edit-log line: "Odds changed by admin: 2.50 to 1.85". */
/** The admin's email comes only in the admin drawer data; public pages say "admin". */
export function editLine(e: TipEditEntry): { label: string; from: string; to: string } {
  const admin = `by ${e.adminName || "admin"}`;
  if (e.field === "reasoningHidden") return { label: `Reasoning hidden ${admin}`, from: "", to: "" };
  if (e.field === "strike") return { label: `Voided with a strike ${admin}`, from: "", to: "" };
  const who = e.by === "admin" ? admin : "by the tipster";
  return { label: `${FIELD_LABEL[e.field] ?? e.field} changed ${who}`, from: shortValue(e.from), to: shortValue(e.to) };
}

/** Own live tips with kickoffs this close count as one kickoff (mirrors the API). */
export const SAME_KICKOFF_WINDOW_MIN = 15;

/** "3 tips at the same kickoff (within 15 minutes): check for hedging" (settle page and admin drawer). */
export function sameKickoffLine(count: number): string {
  return `${count} tips at the same kickoff (within ${SAME_KICKOFF_WINDOW_MIN} minutes): check for hedging`;
}

const FLAG_TEXT: Record<Exclude<SettleFlag["kind"], "same-kickoff">, string> = {
  "kickoff-differs": "has this match with a different kickoff",
  "posted-near-kickoff": "has a kickoff within 2 hours of the posting time",
};
const FLAG_SOURCE: Record<SettleFlag["source"], string> = { house: "A house tip", tipster: "Another tipster", own: "This tipster's other tip" };

/** One settle-page warning line. Times in GMT, like the rest of the settle page. */
export function settleFlagLine(f: SettleFlag): string {
  const at = `${formatShortDateTime(f.kickoffTime)} GMT`;
  if (f.kind === "same-kickoff") return `${sameKickoffLine(f.count ?? 2)} (${at})`;
  return `${FLAG_SOURCE[f.source]} ${FLAG_TEXT[f.kind]}: ${at}`;
}

export function tipBody(f: TipForm): TipsterTipInput {
  return {
    match: f.match.trim().replace(/\s+/g, " "),
    league: f.league.trim().replace(/\s+/g, " "),
    kickoffTime: localToIso(f.kickoffLocal) ?? "",
    category: f.category,
    pick: f.pick,
    odds: Number(f.odds.replace(",", ".")),
    ...(f.reasoning.trim() ? { reasoning: f.reasoning.trim() } : {}),
  };
}

/* ---------- stats formatting ---------- */

/** "+4.35u" / "−2.00u" / "0.00u" (true minus sign). */
/** Half away from zero without float noise: roundTo(2.175, 2) === 2.18 (mirrors the API). */
export function roundTo(n: number, places: number): number {
  const f = 10 ** places;
  const r = (Math.sign(n) * Math.round(Number((Math.abs(n) * f).toPrecision(12)))) / f;
  return Object.is(r, -0) ? 0 : r;
}

export function formatUnits(n: number): string {
  const v = roundTo(n, 2);
  if (v === 0) return "0.00u";
  return `${v > 0 ? "+" : "\u2212"}${Math.abs(v).toFixed(2)}u`;
}
export const unitsTone = (n: number) => (roundTo(n, 2) === 0 ? "text-fg" : n > 0 ? "text-won" : "text-lost");
export const formatPct = (n: number | null, signed = false) =>
  n === null ? "\u2013" : `${signed && n > 0 ? "+" : n < 0 ? "\u2212" : ""}${roundTo(Math.abs(n), 1).toFixed(1)}%`;
export const formatOdds = (n: number | null) => (n === null ? "\u2013" : roundTo(n, 2).toFixed(2));

/**
 * "Posted 30 Dec, 14:05 GMT" / "Edited ...": GMT when tz is undefined (the server render and hydration, so both
 * match), then the viewer's zone with its label, like the kickoff times on the house tips pages.
 */
export function stampLabel(prefix: "Posted" | "Edited", iso: string | null | undefined, tz?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = formatDay(d, tz).replace(/^\S+ /, "");
  return `${prefix} ${day}, ${formatKickoffTime(d, tz)} ${zoneLabel(d, tz)}`;
}

/** API form (newest first, W/L/V) -> FormStrip results (newest on the right). */
export function formResults(form: FormLetter[]): ("won" | "lost" | "void")[] {
  const M = { W: "won", L: "lost", V: "void" } as const;
  return [...form].reverse().map((l) => M[l]);
}

export function streakLabel(s: TipsterStats["streak"]): string {
  if (!s) return "\u2013";
  return `${s.count} ${s.type === "W" ? (s.count === 1 ? "win" : "wins") : s.count === 1 ? "loss" : "losses"}`;
}

/** One-line record: "12 won, 8 lost, 1 void". */
export function recordLine(s: Pick<TipsterStats, "won" | "lost" | "void">): string {
  return `${s.won} won, ${s.lost} lost${s.void ? `, ${s.void} void` : ""}`;
}

/** Initials for the neutral avatar: "Kofi Mensah" -> "KM". */
export function initials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]?.toUpperCase() ?? "").join("") || "?";
}

/** resultNotes prefix of a tipster tip voided with a strike (mirrors the API). */
export const STRIKE_NOTE = "Voided: posted after kick-off or wrong fixture.";

export const TIPSTER_STATUS_LABEL: Record<string, string> = { pending: "Waiting for review", active: "Active", rejected: "Not approved", suspended: "Suspended" };

/** A tipster tip in the shape the fixture components read (they never link or predict on these: `house=false`). */
export function asFixtureTip<T extends { id: string; kickoffTime: string }>(t: T) {
  return { country: "", createdBy: { id: "" }, createdAt: t.kickoffTime, updatedAt: t.kickoffTime, ...t, isVip: false } as unknown as import("~/types/tip").Tip;
}

