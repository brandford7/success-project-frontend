// Admin posting tools: quick-post line parser, draft validation and create payloads (tests/tip-drafts.test.ts).
// All times are GMT (Accra), as "YYYY-MM-DDTHH:mm" for datetime-local inputs.
import type { Tip } from "~/types/tip";
import { legacyPickLabel } from "./format";
import { marketRank } from "./picks";

/** A stored legacy code ("1", "X", "O2.5") becomes the canonical pick and market when a tip is copied or edited. */
export function canonicalPick(pick: string, category: string): { pick: string; category: string } {
  // only full-time markets are rewritten: "Over 2.5" in "Home Team Goals" or a half-time market keeps its own market
  if (!legacyPickLabel(pick ?? "") || (category && marketRank(category) >= 5)) return { pick: pick ?? "", category: category ?? "" };
  const n = normalizePick(pick);
  return { pick: n.pick, category: n.category || category || "" };
}

export interface TipDraft {
  home: string;
  away: string;
  league: string;
  country: string;
  pick: string;
  category: string;
  odds: string;
  kickoff: string; // YYYY-MM-DDTHH:mm, GMT
  isVip: boolean;
  publishAt: string; // "" = publish now, else YYYY-MM-DDTHH:mm GMT
  reasoning: string;
}
export type DraftField = keyof TipDraft;
export interface DraftIssue { field: DraftField | "line"; message: string; level: "error" | "warning" }

export const emptyDraft = (over: Partial<TipDraft> = {}): TipDraft => ({ home: "", away: "", league: "", country: "", pick: "", category: "", odds: "", kickoff: "", isVip: false, publishAt: "", reasoning: "", ...over });

const pad = (n: number) => String(n).padStart(2, "0");
export const toLocalGmt = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
export const fromLocalGmt = (v: string) => (v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(v + ":00Z") : null);

// --- picks ----------------------------------------------------------------------------------------------------------

export interface KnownPick { name: string; category: string }
interface PickMatch { pick: string; category: string; known: boolean }

/** Common ways of writing a pick, mapped to one name and market. `teams` lets "Arsenal win" become "Home win". */
export function normalizePick(raw: string, teams: [string, string] = ["", ""], known: KnownPick[] = []): PickMatch {
  const t = raw.trim().replace(/\s+/g, " ");
  const k = t.toLowerCase().replace(/[.:]$/, "");
  const lc = (s: string) => s.toLowerCase();
  const exact = known.find((p) => lc(p.name) === k);
  if (exact) return { pick: exact.name, category: exact.category, known: true };
  const ou = k.match(/^(over|under|o|u)\s*(\d+(?:\.5)?)(?:\s*goals?)?$/);
  if (ou) {
    const line = ou[2].includes(".") ? ou[2] : `${ou[2]}.5`;
    return { pick: `${ou[1].startsWith("o") ? "Over" : "Under"} ${line}`, category: "Full Time Goals", known: true };
  }
  // the API's readable labels (backend markets.ts), with common aliases
  const table: [RegExp, string, string][] = [
    [/^(home( win)?|1|h|home team win)$/, "Home win", "Full Time"],
    [/^(away( win)?|2|a|away team win)$/, "Away win", "Full Time"],
    [/^(draw|x)$/, "Draw", "Full Time"],
    [/^(btts|gg|both teams to score|btts:? yes|both teams to score:? yes|both teams score)$/, "Both teams to score: Yes", "BTTS"],
    [/^(btts:? no|ng|no goal|both teams not to score|both teams to score:? no)$/, "Both teams to score: No", "BTTS"],
    [/^(1x|home or draw|home\/draw)$/, "Home or draw", "FT Double Chance"],
    [/^(x2|2x|draw or away|away or draw|draw\/away)$/, "Draw or away", "FT Double Chance"],
    [/^(12|home or away|home\/away)$/, "Home or away", "FT Double Chance"],
    [/^(home dnb|dnb home|dnb ?1|home draw no bet|home \(draw no bet\))$/, "Home (draw no bet)", "DNB"],
    [/^(away dnb|dnb away|dnb ?2|away draw no bet|away \(draw no bet\))$/, "Away (draw no bet)", "DNB"],
  ];
  for (const [re, pick, category] of table) if (re.test(k)) return { pick, category, known: true };
  const cs = k.match(/^(?:correct score|cs)?\s*(\d{1,2})\s*[-:]\s*(\d{1,2})$/);
  if (cs && /^(correct score|cs)/.test(k)) return { pick: `${cs[1]}-${cs[2]}`, category: "Correct Score", known: true };
  // "<team> win" / "<team> to win"
  const tw = k.match(/^(.+?)\s+(?:to\s+)?win$/);
  if (tw) {
    if (teams[0] && lc(teams[0]) === tw[1]) return { pick: "Home win", category: "Full Time", known: true };
    if (teams[1] && lc(teams[1]) === tw[1]) return { pick: "Away win", category: "Full Time", known: true };
  }
  return { pick: t, category: "", known: false };
}

// --- kickoff ----------------------------------------------------------------------------------------------------------

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function parseTime(s: string): [number, number] | null {
  // a colon (or "h") or am/pm makes a time; "15.00" is odds, as on the server
  const m = s.trim().toLowerCase().match(/^(\d{1,2})(?:[:h](\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (!m[2] && !m[3]) return null; // a bare number is not a time
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  return h < 24 && min < 60 ? [h, min] : null;
}
const at = (y: number, mo: number, d: number, [h, mi]: [number, number]) => new Date(Date.UTC(y, mo, d, h, mi));

/** "Sat 15:00", "today 19:45", "tomorrow 8pm", "27/12 15:00", "27 Dec 15:00", "2026-12-27 15:00", "15:00". GMT. */
export function parseKickoff(raw: string, now = Date.now()): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, " ").replace(/\s*gmt$/, "");
  if (!s) return null;
  const n = new Date(now);
  const Y = n.getUTCFullYear(), M = n.getUTCMonth(), D = n.getUTCDate();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ t](.+)$/);
  if (m) { const t = parseTime(m[4]); return t ? toLocalGmt(at(+m[1], +m[2] - 1, +m[3], t)) : null; }
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? (.+)$/);
  if (m) {
    const t = parseTime(m[4]);
    if (!t) return null;
    let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : Y;
    let d = at(y, +m[2] - 1, +m[1], t);
    if (!m[3] && +d < now - 864e5 * 30) d = at(++y, +m[2] - 1, +m[1], t); // "05/01" in late December means next year
    return toLocalGmt(d);
  }
  m = s.match(/^(\d{1,2}) ([a-z]{3})[a-z]* (.+)$/);
  if (m && MONTHS.includes(m[2])) {
    const t = parseTime(m[3]);
    if (!t) return null;
    let d = at(Y, MONTHS.indexOf(m[2]), +m[1], t);
    if (+d < now - 864e5 * 30) d = at(Y + 1, MONTHS.indexOf(m[2]), +m[1], t);
    return toLocalGmt(d);
  }
  m = s.match(/^([a-z]{3})[a-z]* (\d{1,2}) (.+)$/); // "Dec 28 17:30"
  if (m && MONTHS.includes(m[1])) {
    const t = parseTime(m[3]);
    if (!t) return null;
    let d = at(Y, MONTHS.indexOf(m[1]), +m[2], t);
    if (+d < now - 864e5 * 30) d = at(Y + 1, MONTHS.indexOf(m[1]), +m[2], t);
    return toLocalGmt(d);
  }
  m = s.match(/^(today|tonight|tomorrow|tmr|tmrw|[a-z]{3,9}) (.+)$/);
  if (m) {
    const t = parseTime(m[2]);
    if (!t) return null;
    if (["today", "tonight"].includes(m[1])) return toLocalGmt(at(Y, M, D, t));
    if (["tomorrow", "tmr", "tmrw"].includes(m[1])) return toLocalGmt(at(Y, M, D + 1, t));
    const wd = DAYS.indexOf(m[1].slice(0, 3));
    if (wd < 0) return null;
    let add = (wd - n.getUTCDay() + 7) % 7;
    if (add === 0 && +at(Y, M, D, t) <= now) add = 7;
    return toLocalGmt(at(Y, M, D + add, t));
  }
  const t = parseTime(s);
  if (t) { const d = at(Y, M, D, t); return toLocalGmt(+d > now ? d : at(Y, M, D + 1, t)); }
  return null;
}

// --- odds and teams ----------------------------------------------------------------------------------------------------

export function parseOdds(raw: string): string | null {
  const m = raw.trim().match(/^@?\s*(\d{1,4}(?:\.\d{1,3})?)$/);
  if (!m) return null;
  const v = Number(m[1]);
  return v >= 1.01 && v <= 1000 && m[1].includes(".") ? v.toFixed(2) : null;
}
export function splitTeams(raw: string): [string, string] | null {
  const parts = raw.split(/\s+(?:vs\.?|v\.?|x|-|–)\s+/i);
  return parts.length === 2 && parts[0].trim() && parts[1].trim() ? [parts[0].trim(), parts[1].trim()] : null;
}

// --- quick-post line -----------------------------------------------------------------------------------------------------

export interface ParsedLine { line: string; lineNo: number; draft: TipDraft; issues: DraftIssue[]; unknown: string[] }
export interface ParseContext {
  now?: number;
  leagues?: string[]; // known league names (case-insensitive match)
  teamLeague?: (team: string) => { league: string; country?: string } | null; // usual league of a team, from history
  picks?: KnownPick[];
  defaults?: Partial<TipDraft>;
}

/**
 * One tip per line, fields separated by commas (or | ; tab), in any order after the teams:
 * "Arsenal v Chelsea, home win, 1.85, Sat 15:00[, Premier League][, vip]".
 */
export function parseQuickLine(line: string, lineNo: number, ctx: ParseContext = {}): ParsedLine {
  const now = ctx.now ?? Date.now();
  const draft = emptyDraft(ctx.defaults);
  const unknown: string[] = [];
  let tokens = line.split(/\s*[,|;\t]\s*/).map((x) => x.trim()).filter(Boolean);
  // no commas: fields separated by " - " ("Arsenal v Chelsea - home win - 1.85 - Sat 15:00"); without a "v", the first
  // two parts are the teams
  if (tokens.length === 1 && / - /.test(line)) {
    const parts = line.split(/\s+-\s+/).map((x) => x.trim()).filter(Boolean);
    tokens = parts.some((x) => /\s(?:vs\.?|v\.?)\s/i.test(x)) ? parts : [`${parts[0]} v ${parts[1] ?? ""}`.trim(), ...parts.slice(2)];
  }
  const leagueOf = (s: string) => ctx.leagues?.find((l) => l.toLowerCase() === s.toLowerCase());
  let teamsFound = false, pickFound = false;
  for (const tok of tokens) {
    const teams = !teamsFound ? splitTeams(tok) : null;
    if (teams) { [draft.home, draft.away] = teams; teamsFound = true; continue; }
    const odds = !draft.odds ? parseOdds(tok) : null;
    if (odds) { draft.odds = odds; continue; }
    if (!draft.odds && /^@?\s*\d+(?:[.,]\d+)?$/.test(tok)) { draft.odds = tok.replace(/^@\s*/, ""); continue; } // a number that is not valid odds: flagged as odds
    const ko = !draft.kickoff ? parseKickoff(tok, now) : null;
    if (ko) { draft.kickoff = ko; continue; }
    // looks like a time but cannot be one ("Sat 25:00"): kept, so it is reported as not valid rather than missing
    if (!draft.kickoff && /\b\d{1,2}:\d{2}\b|\d\s*(am|pm)\b/i.test(tok)) { draft.kickoff = tok; continue; }
    if (/^#?(vip|premium)$/i.test(tok)) { draft.isVip = true; continue; }
    const bracket = tok.match(/^[[(](.+)[\])]$/); // [Premier League] or (La Liga)
    if (bracket && !draft.league) { draft.league = leagueOf(bracket[1].trim()) ?? bracket[1].trim(); continue; }
    if (/^free$/i.test(tok)) { draft.isVip = false; continue; }
    const lg = leagueOf(tok);
    if (lg && !draft.league) { draft.league = lg; continue; }
    if (!pickFound) {
      const p = normalizePick(tok, [draft.home, draft.away], ctx.picks);
      draft.pick = p.pick; draft.category = p.category; pickFound = true;
      continue;
    }
    if (!draft.league) { draft.league = tok; continue; }
    unknown.push(tok);
  }
  if (!draft.league && draft.home && ctx.teamLeague) {
    const usual = ctx.teamLeague(draft.home) ?? ctx.teamLeague(draft.away);
    if (usual) { draft.league = usual.league; draft.country = usual.country ?? ""; }
  }
  const issues = validateDraft(draft, now);
  if (!teamsFound) issues.unshift({ field: "line", message: "Write the teams as “Home v Away”", level: "error" });
  for (const u of unknown) issues.push({ field: "line", message: `Not understood: “${u}”`, level: "warning" });
  if (draft.pick && !draft.category) issues.push({ field: "category", message: "Market not recognised: choose one", level: "warning" });
  return { line, lineNo, draft, issues, unknown };
}

export function parseQuickText(text: string, ctx: ParseContext = {}): ParsedLine[] {
  return text.split(/\r?\n/).map((l, i) => [l.trim(), i + 1] as const).filter(([l]) => l && !l.startsWith("#")).map(([l, n]) => parseQuickLine(l, n, ctx));
}

// --- validation and payloads ---------------------------------------------------------------------------------------------

export function validateDraft(d: TipDraft, now = Date.now()): DraftIssue[] {
  const out: DraftIssue[] = [];
  const err = (field: DraftField, message: string) => out.push({ field, message, level: "error" });
  if (!d.home.trim()) err("home", "Home team is missing");
  if (!d.away.trim()) err("away", "Away team is missing");
  if (d.home.trim() && d.home.trim().toLowerCase() === d.away.trim().toLowerCase()) err("away", "Home and away are the same team");
  if (!d.league.trim()) err("league", "League is missing");
  if (!d.pick.trim()) err("pick", "Pick is missing");
  const odds = Number(String(d.odds).replace(",", "."));
  if (!String(d.odds).trim()) err("odds", "Odds are missing");
  else if (!Number.isFinite(odds) || odds < 1.01 || odds > 1000) err("odds", "Odds must be a decimal from 1.01");
  const ko = fromLocalGmt(d.kickoff);
  if (!d.kickoff) err("kickoff", "Kickoff time is missing");
  else if (!ko) err("kickoff", "Kickoff time is not valid");
  else if (+ko <= now) err("kickoff", "Kickoff is in the past");
  if (d.publishAt) {
    const p = fromLocalGmt(d.publishAt);
    if (!p) err("publishAt", "Publish time is not valid");
    else if (+p <= now) err("publishAt", "Publish time is in the past");
    else if (ko && +p >= +ko) err("publishAt", "Publish before kickoff");
  }
  return out;
}
/** Problem with a publish time (GMT input) for a tip kicking off at `kickoffIso`, or "" when it is fine. */
export function scheduleProblem(publishAtLocal: string, kickoffIso: string, now = Date.now()): string {
  const at = fromLocalGmt(publishAtLocal);
  if (!publishAtLocal) return "Choose a time";
  if (!at) return "Publish time is not valid";
  if (+at <= now) return "Publish time is in the past";
  if (kickoffIso && +at >= +new Date(kickoffIso)) return "Publish before kickoff";
  return "";
}
export const hasErrors = (issues: DraftIssue[]) => issues.some((i) => i.level === "error");

export interface CreateTipPayload { match: string; league: string; country?: string; pick: string; category: string; odds: number; kickoffTime: string; isVip: boolean; reasoning?: string; publishAt?: string }
export function toCreatePayload(d: TipDraft): CreateTipPayload {
  const p: CreateTipPayload = {
    match: `${d.home.trim()} vs ${d.away.trim()}`,
    league: d.league.trim(),
    pick: d.pick.trim(),
    category: d.category.trim(),
    odds: Number(Number(String(d.odds).replace(",", ".")).toFixed(2)),
    kickoffTime: fromLocalGmt(d.kickoff)!.toISOString(),
    isVip: !!d.isVip,
  };
  if (d.country.trim()) p.country = d.country.trim();
  if (d.reasoning.trim()) p.reasoning = d.reasoning.trim();
  if (d.publishAt) p.publishAt = fromLocalGmt(d.publishAt)!.toISOString();
  return p;
}

/** Duplicate: the same match, league, pick, market, odds and access, with kickoff and schedule cleared. */
export function draftFromTip(t: Pick<Tip, "match" | "league" | "pick" | "category" | "odds" | "isVip" | "country" | "reasoning">): TipDraft {
  const teams = splitTeams(t.match) ?? [t.match, ""];
  const cp = canonicalPick(t.pick, t.category || "");
  return emptyDraft({ home: teams[0], away: teams[1], league: t.league, country: t.country || "", pick: cp.pick, category: cp.category, odds: Number(t.odds).toFixed(2), isVip: !!t.isVip, reasoning: t.reasoning || "" });
}

// --- bulk grid ----------------------------------------------------------------------------------------------------------

/** Grid columns, in the order Tab moves through them and pasted spreadsheet cells fill them. */
export const GRID_COLUMNS = ["kickoff", "home", "away", "league", "pick", "category", "odds", "isVip", "publishAt"] as const;
export type GridColumn = (typeof GRID_COLUMNS)[number];

/** Cells pasted from a spreadsheet (tab-separated, one row per line). Empty trailing rows are dropped. */
export function parsePastedCells(text: string): string[][] {
  const rows = text.replace(/\r/g, "").split("\n").map((r) => r.split("\t"));
  while (rows.length && rows[rows.length - 1].every((c) => !c.trim())) rows.pop();
  return rows;
}
const truthy = (v: string) => /^(y|yes|true|1|vip|premium|x)$/i.test(v.trim());

/** Fill grid rows from pasted cells, starting at a row and column; extra rows are added. Values are parsed per column. */
export function applyPaste(rows: TipDraft[], cells: string[][], startRow: number, startCol: GridColumn, now = Date.now()): TipDraft[] {
  const out = rows.map((r) => ({ ...r }));
  const c0 = GRID_COLUMNS.indexOf(startCol);
  cells.forEach((line, i) => {
    const r = startRow + i;
    while (out.length <= r) out.push(emptyDraft());
    line.forEach((raw, j) => {
      const col = GRID_COLUMNS[c0 + j];
      if (!col) return;
      const v = raw.trim();
      if (col === "isVip") out[r].isVip = truthy(v);
      else if (col === "kickoff" || col === "publishAt") out[r][col] = parseKickoff(v, now) ?? (fromLocalGmt(v.replace(" ", "T")) ? v.replace(" ", "T") : v);
      else if (col === "odds") out[r].odds = parseOdds(v) ?? v;
      else if (col === "pick") { const p = normalizePick(v, [out[r].home, out[r].away]); out[r].pick = p.pick; if (p.category && !out[r].category) out[r].category = p.category; }
      else if (col === "category") { if (v) out[r].category = v; } // a blank market cell keeps the one derived from the pick
      else out[r][col] = v;
    });
  });
  return out;
}
export const isBlankDraft = (d: TipDraft) => !d.home && !d.away && !d.league && !d.pick && !d.odds && !d.kickoff;

/** API draft tip -> editable draft (kickoff ISO -> GMT input) */
export function draftFromApi(t: any): TipDraft {
  const teams = t?.homeTeam || t?.awayTeam ? [t.homeTeam ?? "", t.awayTeam ?? ""] : splitTeams(String(t?.match ?? "")) ?? [String(t?.match ?? ""), ""];
  const ko = t?.kickoffTime ? new Date(t.kickoffTime) : null;
  return emptyDraft({
    home: teams[0], away: teams[1], league: t?.league ?? "", country: t?.country ?? "", ...canonicalPick(t?.pick ?? "", t?.category ?? ""),
    odds: t?.odds != null && t.odds !== "" ? Number(t.odds).toFixed(2) : "", kickoff: ko && !Number.isNaN(+ko) ? toLocalGmt(ko) : "", isVip: !!t?.isVip, reasoning: t?.reasoning ?? "",
  });
}



// --- team review (quick post) ------------------------------------------------------------------------------------------

export type Side = "home" | "away" | "league";
export interface TeamReview { suggestions: string[]; isNew: boolean }
const SIDE_KEYS: Record<string, Side> = { home: "home", homeTeam: "home", away: "away", awayTeam: "away", league: "league" };
const names = (v: any): string[] => (Array.isArray(v) ? v : v ? [v] : []).map((x: any) => String(typeof x === "string" ? x : x?.value ?? x?.name ?? x?.team ?? "")).filter(Boolean);

/**
 * Team suggestions and "new team" flags from a server draft, in whatever shape the API sends:
 * `suggestions: { homeTeam: [...] }`, `suggestions: [{ field, value | suggestions }]`, `newTeams: ["homeTeam"]`,
 * `review: { homeTeam: { suggestions, isNew } }`, or `tip.homeTeamIsNew`.
 */
export function teamReviewFromApi(d: any): Partial<Record<Side, TeamReview>> {
  const out: Partial<Record<Side, TeamReview>> = {};
  const get = (side: Side) => (out[side] ??= { suggestions: [], isNew: false });
  const sug = d?.suggestions ?? d?.teamSuggestions;
  if (Array.isArray(sug)) for (const x of sug) { const side = SIDE_KEYS[x?.field ?? x?.side]; if (side) get(side).suggestions.push(...names(x.suggestions ?? x.value ?? x.values)); }
  else if (sug && typeof sug === "object") for (const [k, v] of Object.entries(sug)) { const side = SIDE_KEYS[k]; if (side) get(side).suggestions.push(...names(v)); }
  const rv = d?.review;
  if (rv && typeof rv === "object") for (const [k, v] of Object.entries<any>(rv)) { const side = SIDE_KEYS[k]; if (side) { get(side).suggestions.push(...names(v?.suggestions)); if (v?.isNew || v?.new) get(side).isNew = true; } }
  for (const k of Array.isArray(d?.newTeams) ? d.newTeams : []) { const side = SIDE_KEYS[k]; if (side) get(side).isNew = true; }
  if (d?.tip?.homeTeamIsNew || d?.tip?.homeTeamNew) get("home").isNew = true;
  if (d?.tip?.awayTeamIsNew || d?.tip?.awayTeamNew) get("away").isNew = true;
  for (const r of Object.values(out)) r!.suggestions = [...new Set(r!.suggestions)];
  return out;
}

/**
 * What a card must show for one team: the name as typed is kept (a fuzzy match never replaces it); different names
 * the server proposes become "Did you mean" choices; review is needed until the admin accepts one or keeps theirs.
 */
export function teamCheck(typed: string, serverName: string, review: TeamReview | undefined, confirmed: string | undefined) {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const candidates = [...new Set([serverName, ...(review?.suggestions ?? [])].filter((x) => x && !same(x, typed)))];
  const isNew = !!review?.isNew;
  const value = confirmed ?? typed;
  const needsReview = confirmed === undefined && !!typed && (candidates.length > 0 || isNew);
  return { value, candidates, isNew: isNew && (confirmed === undefined || same(confirmed, typed)), needsReview };
}

/**
 * Problems shown on a quick-post card: the local checks of the card as it is now, plus the server's notes about the
 * line as typed, but only while the card has not been edited (after an edit those notes are stale and the server
 * checks again on publish). Team notes are left to the team review; a field already reported locally is not repeated.
 */
export function mergeCardIssues(local: DraftIssue[], server: DraftIssue[], edited: boolean): DraftIssue[] {
  const out = [...local];
  if (edited) return out;
  for (const i of server) {
    if (i.field === "home" || i.field === "away") continue;
    if (!out.some((x) => x.message === i.message || (x.field === i.field && x.field !== "line"))) out.push(i);
  }
  return out;
}

const NAME_NOTE = /not a known (team|league)|new (team|league)|unknown (team|league)/i;
const SIDES: Side[] = ["home", "away", "league"];

/**
 * Review state of one quick-post line (order independent):
 * - each name field keeps what was typed; a chosen suggestion or a kept name resolves that field;
 * - "Use the names as typed" is only asked for when the server flagged more names than it offered suggestions for
 *   (new names) and the admin has not confirmed them;
 * - the server's notes about a name disappear once that field is resolved.
 */
export function lineReview(input: {
  typed: Record<Side, string>; server: Record<Side, string> | null; review: Partial<Record<Side, TeamReview>>;
  needsReview: boolean; serverNotes: DraftIssue[]; confirmed: Partial<Record<Side, string>>; acceptedAsTyped: boolean;
}) {
  const checks = {} as Record<Side, ReturnType<typeof teamCheck>>;
  for (const side of SIDES) checks[side] = teamCheck(input.typed[side], input.server ? input.server[side] : input.typed[side], input.review[side], input.confirmed[side]);
  const flagged = input.serverNotes.filter((n) => NAME_NOTE.test(n.message)).length;
  const withSuggestions = SIDES.filter((sd) => (input.review[sd]?.suggestions.length ?? 0) > 0).length;
  const unexplained = input.needsReview && (flagged > withSuggestions || (flagged === 0 && withSuggestions === 0));
  const pendingNames = unexplained && !input.acceptedAsTyped && !SIDES.some((sd) => checks[sd].needsReview);
  const resolvedTyped = SIDES.filter((sd) => input.confirmed[sd] !== undefined && input.typed[sd]).map((sd) => input.typed[sd].toLowerCase());
  const notes = input.serverNotes.filter((n) => !(NAME_NOTE.test(n.message) && (input.acceptedAsTyped || resolvedTyped.some((t) => n.message.toLowerCase().includes(`"${t}"`) || n.message.toLowerCase().includes(`“${t}”`)))));
  return { checks, pendingNames, notes };
}
