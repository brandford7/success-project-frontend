// All dates are shown in day-month order (en-GB) and in GMT (Accra's time zone, no daylight saving).
// Strings are assembled from formatToParts so they are identical on every ICU build: the Cloudflare Workers runtime
// renders "Fri, 25 Dec" where Chrome renders "Fri 25 Dec", which caused SSR hydration mismatches on Pages.
const kickoffFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function parts(f: Intl.DateTimeFormat, d: Date): Record<string, string> {
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(d)) if (part.type !== "literal") p[part.type] = part.value;
  return p;
}

/** "Fri 25 Dec, 02:50 GMT" */
export function formatKickoff(d: Date): string {
  const p = parts(kickoffFmt, d);
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} GMT`;
}

/** "24 Dec 2026" */
export function formatDate(v: string | number | Date): string {
  const p = parts(dateFmt, new Date(v));
  return `${p.day} ${p.month} ${p.year}`;
}

/** "Fri 25 Dec" */
export function formatDay(d: Date): string {
  const p = parts(dayFmt, d);
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** "24 Dec, 21:53" (no year) */
export function formatShortDateTime(v: string | number | Date): string {
  const p = parts(kickoffFmt, new Date(v));
  return `${p.day} ${p.month}, ${p.hour}:${p.minute}`;
}

/** "Kicks off in 2h 14m" under 24 h, otherwise null (callers fall back to formatKickoff). */
export function kickoffCountdown(kickoff: Date, now: number = Date.now()): string | null {
  const ms = kickoff.getTime() - now;
  if (ms <= 0 || ms > 24 * 3600e3) return null;
  const m = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `Kicks off in ${h}h ${m % 60}m` : `Kicks off in ${m}m`;
}

/** UTC calendar-day label for grouping: "Today", "Tomorrow", "Yesterday" or "Fri 25 Dec". */
export function dayGroup(d: Date, now: number = Date.now()): string {
  const day = (t: number) => Math.floor(t / 864e5);
  const diff = day(d.getTime()) - day(now);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return formatDay(d);
}

/** plural("day", 1) -> "1 day", plural("day", 3) -> "3 days" */
export const plural = (word: string, n: number, pl = word + "s") => `${n} ${n === 1 ? word : pl}`;

/**
 * Money from minor units (pesewas for GHS, cents for USD) to "GHS 50" / "GHS 1,250.50".
 * Whole amounts show no decimals; anything with a fractional part shows two.
 */
export function formatMoney(minor: number, currency = "GHS"): string {
  const major = minor / 100;
  const whole = Number.isInteger(major);
  return `${currency} ${new Intl.NumberFormat("en-GB", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(major)}`;
}

/**
 * Display a pick in sentence case without changing the stored value: "Both Teams To Score" -> "Both teams to score",
 * "Over 2.5 Goals" -> "Over 2.5 goals". Known abbreviations stay upper case ("BTTS", "1X2"); words that were
 * entirely upper case in the source (team codes such as "PSG") are kept.
 */
/**
 * Display fallback for legacy pick codes still cached anywhere (the API stores readable labels; this mirrors its
 * DISPLAY_FALLBACK in markets.ts). Exported for tests.
 */
export function legacyPickLabel(raw: string): string | null {
  const k = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const table: Record<string, string> = {
    "1": "Home win", "x": "Draw", "2": "Away win", "home win": "Home win", "away win": "Away win",
    "1x": "Home or draw", "x2": "Draw or away", "2x": "Draw or away", "12": "Home or away",
    "gg": "Both teams to score: Yes", "btts": "Both teams to score: Yes", "btts yes": "Both teams to score: Yes", "btts: yes": "Both teams to score: Yes",
    "ng": "Both teams to score: No", "btts no": "Both teams to score: No", "btts: no": "Both teams to score: No",
    "dnb 1": "Home (draw no bet)", "dnb1": "Home (draw no bet)", "dnb 2": "Away (draw no bet)", "dnb2": "Away (draw no bet)",
  };
  if (table[k]) return table[k];
  const ou = k.match(/^(o|u)\s*(\d+(?:\.\d)?)$/); // "O2.5" / "u1.5"
  if (ou) return `${ou[1] === "o" ? "Over" : "Under"} ${ou[2]}`;
  return null;
}

/** Market codes -> plain words ("1X2" -> "Full time result"); anything else is shown as stored. */
export function formatMarket(category: string | null | undefined): string {
  const c = (category ?? "").trim();
  const k = c.toLowerCase();
  const table: Record<string, string> = { "1x2": "Full time result", "ft": "Full time result", "full time": "Full time result", "btts": "Both teams to score", "dc": "Double chance", "dnb": "Draw no bet", "o/u": "Over/under goals", "ou": "Over/under goals" };
  return table[k] ?? c;
}

/** Picks are shown as stored (readable labels from the API); only legacy codes are translated. */
export function formatPick(pick: string): string {
  if (!pick) return "";
  return legacyPickLabel(pick) ?? pick.trim();
}
