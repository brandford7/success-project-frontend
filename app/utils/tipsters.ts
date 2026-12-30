import type { FormLetter, TipsterStats, TipsterTipInput } from "~/types/tipsters";

/**
 * Tipster marketplace rules on the client, mirroring the API (backend src/tipsters/tipster-rules.ts and
 * tipsters.constants.ts). The API checks everything again; these only give instant feedback.
 */

export const HANDLE_RE = /^[a-z0-9_-]{3,24}$/;
export const RESERVED_HANDLES = new Set([
  "admin", "administrator", "api", "apply", "me", "mod", "moderator", "new", "official", "root", "staff", "success",
  "successsecrets", "successsecretsbet", "ssb", "support", "help", "team", "tips", "tipster", "tipsters", "vip", "system",
  "settings", "dashboard",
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
export const ODDS_MAX = 20;
export const RANKED_MIN_SETTLED = 10;

/** The markets tipsters can use: category -> picks (the stored labels). */
export const TIPSTER_MARKETS: { category: string; label: string; picks: string[] }[] = [
  { category: "Full Time", label: "Full time result", picks: ["Home win", "Draw", "Away win"] },
  { category: "Full Time Goals", label: "Goals", picks: ["Over 2.5", "Under 2.5"] },
  { category: "BTTS", label: "Both teams to score", picks: ["Both teams to score: Yes", "Both teams to score: No"] },
];

export const SORT_OPTIONS: { value: "profit" | "winRate" | "tips"; label: string }[] = [
  { value: "profit", label: "Profit" },
  { value: "winRate", label: "Win rate" },
  { value: "tips", label: "Most tips" },
];

const BANNED: { label: string; re: RegExp }[] = [
  { label: "sure win", re: /\bsure[\s-]*wins?\b/i },
  { label: "sure odds", re: /\bsure[\s-]*odds\b/i },
  { label: "guaranteed", re: /\bguarantee(?:d|s)?\b/i },
  { label: "100%", re: /\b100\s*(?:%|percent\b|per\s+cent\b)/i },
  { label: "fixed match", re: /\bfixed[\s-]*match(?:es)?\b/i },
  { label: "no loss", re: /\bno[\s-]*loss(?:es)?\b/i },
  { label: "risk free", re: /\brisk[\s-]*free\b/i },
];

/** The first wording that promises a result, or null. */
export function bannedPhrase(...texts: (string | null | undefined)[]): string | null {
  for (const t of texts) {
    if (!t) continue;
    const text = t.replace(/_+/g, " ");
    for (const b of BANNED) if (b.re.test(text)) return b.label;
  }
  return null;
}

export const bannedMessage = (phrase: string) =>
  `Remove "${phrase}": wording that promises a result is not allowed. Every tip can lose.`;

export function handleProblem(h: string): string | null {
  if (!HANDLE_RE.test(h)) return "3 to 24 characters: lowercase letters, numbers, _ or -";
  if (RESERVED_HANDLES.has(h) || RESERVED_HANDLES.has(h.replace(/[-_]/g, ""))) return "That handle is reserved. Choose another one";
  return bannedPhrase(h) ? bannedMessage(bannedPhrase(h)!) : null;
}

/** Suggest a handle from a display name: "Kofi Mensah" -> "kofi_mensah". */
export function suggestHandle(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
}

export interface ApplicationForm { handle: string; displayName: string; bio: string; leagues: string[] }

export function applicationProblems(f: ApplicationForm, handleFixed = false): Partial<Record<keyof ApplicationForm, string>> {
  const p: Partial<Record<keyof ApplicationForm, string>> = {};
  if (!handleFixed) { const hp = handleProblem(f.handle.trim()); if (hp) p.handle = hp; }
  const dn = f.displayName.trim();
  if (dn.length < DISPLAY_NAME_MIN || dn.length > DISPLAY_NAME_MAX) p.displayName = `${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters`;
  else if (bannedPhrase(dn)) p.displayName = bannedMessage(bannedPhrase(dn)!);
  if (f.bio.trim().length > BIO_MAX) p.bio = `${BIO_MAX} characters at most`;
  else if (bannedPhrase(f.bio)) p.bio = bannedMessage(bannedPhrase(f.bio)!);
  if (f.leagues.length > LEAGUES_MAX) p.leagues = `Choose at most ${LEAGUES_MAX} leagues`;
  else if (f.leagues.some((l) => l.length > LEAGUE_MAX)) p.leagues = `League names are ${LEAGUE_MAX} characters at most`;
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

/** "Locks at 14:55" in the viewer's zone (or a given IANA zone). */
export function locksAtLabel(kickoff: string | Date, tz?: string): string {
  const t = lockTime(kickoff).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, ...(tz ? { timeZone: tz } : {}) });
  return `Locks at ${t}`;
}

/* ---------- tip form ---------- */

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
  else if (bannedPhrase(f.match)) p.match = bannedMessage(bannedPhrase(f.match)!);
  if (!f.league.trim()) p.league = "Enter the league";
  else if (f.league.trim().length > 100) p.league = "100 characters at most";
  const iso = localToIso(f.kickoffLocal);
  if (!iso) p.kickoffLocal = "Choose the kickoff date and time";
  else if (isLocked(iso, now)) p.kickoffLocal = "Kickoff must be at least 5 minutes from now";
  else if (new Date(iso).getTime() - now > MAX_AHEAD_MS) p.kickoffLocal = "Kickoff must be within the next 14 days";
  const market = TIPSTER_MARKETS.find((m) => m.category === f.category);
  if (!market) p.category = "Choose a market";
  else if (!market.picks.includes(f.pick)) p.pick = "Choose a pick";
  const odds = Number(f.odds.replace(",", "."));
  if (!f.odds.trim() || !Number.isFinite(odds)) p.odds = "Enter the odds, for example 1.85";
  else if (Math.abs(odds * 100 - Math.round(odds * 100)) > 1e-6) p.odds = "2 decimal places at most";
  else if (odds < ODDS_MIN || odds > ODDS_MAX) p.odds = "Between 1.10 and 20.00";
  if (f.reasoning.trim().length > REASONING_MAX) p.reasoning = `${REASONING_MAX} characters at most`;
  else if (bannedPhrase(f.reasoning)) p.reasoning = bannedMessage(bannedPhrase(f.reasoning)!);
  return p;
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
export function formatUnits(n: number): string {
  const v = Math.round(n * 100) / 100;
  if (v === 0) return "0.00u";
  return `${v > 0 ? "+" : "\u2212"}${Math.abs(v).toFixed(2)}u`;
}
export const unitsTone = (n: number) => (Math.round(n * 100) === 0 ? "text-fg" : n > 0 ? "text-won" : "text-lost");
export const formatPct = (n: number | null, signed = false) =>
  n === null ? "\u2013" : `${signed && n > 0 ? "+" : n < 0 ? "\u2212" : ""}${Math.abs(n).toFixed(1)}%`;
export const formatOdds = (n: number | null) => (n === null ? "\u2013" : n.toFixed(2));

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

export const TIPSTER_STATUS_LABEL: Record<string, string> = { pending: "Waiting for review", active: "Active", rejected: "Not approved", suspended: "Suspended" };

/** A tipster tip in the shape the fixture components read (they never link or predict on these: `house=false`). */
export function asFixtureTip<T extends { id: string; kickoffTime: string }>(t: T) {
  return { country: "", createdBy: { id: "" }, createdAt: t.kickoffTime, updatedAt: t.kickoffTime, ...t, isVip: false } as unknown as import("~/types/tip").Tip;
}
