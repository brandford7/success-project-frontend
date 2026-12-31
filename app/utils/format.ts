// Dates are shown in day-month order (en-GB). Kickoff times are GMT on the server and during hydration, then the
// visitor's own time zone once the page has mounted (see composables/useViewerTimeZone.ts and components/ui/LocalTime.vue):
// the server cannot know the visitor's zone, so rendering it there would cause hydration mismatches. `tz` arguments
// are IANA zone names ("Asia/Kolkata"); undefined means GMT. Admin screens keep GMT for posting.
// Strings are assembled from formatToParts so they are identical on every ICU build: the Cloudflare Workers runtime
// renders "Fri, 25 Dec" where Chrome renders "Fri 25 Dec", which caused SSR hydration mismatches on Pages.
const kickoffFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function parts(f: Intl.DateTimeFormat, d: Date): Record<string, string> {
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(d)) if (part.type !== "literal") p[part.type] = part.value;
  return p;
}

const UTC_ZONES = new Set(["UTC", "Etc/UTC", "Etc/GMT", "GMT", "Etc/Universal", "Etc/Zulu", "Universal", "Zulu"]);
const fmtCache = new Map<string, Intl.DateTimeFormat>();
/** Kickoff formatter (weekday, day, month, 24h time, plus year for offset maths) for a zone; undefined = UTC. */
function zoneFmt(tz?: string): Intl.DateTimeFormat {
  const key = tz && !UTC_ZONES.has(tz) ? tz : "UTC";
  let f = fmtCache.get(key);
  if (!f) {
    const opts: Intl.DateTimeFormatOptions = { weekday: "short", year: "numeric", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
    try { f = new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: key }); } catch { f = new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }); } // unknown zone: GMT
    fmtCache.set(key, f);
  }
  return f;
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** True when `tz` is a time zone this runtime knows. */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return true; } catch { return false; }
}

/** The browser's IANA time zone, or undefined on the server / when the runtime does not report a usable one. */
export function browserTimeZone(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; return isValidTimeZone(tz) ? tz : undefined; } catch { return undefined; }
}

/**
 * Zone to render with when a component sets up: GMT (undefined) on the server and while the client hydrates the
 * server HTML, the browser zone for components created after hydration (client-side navigation). Components that
 * hydrated switch to the browser zone in onMounted.
 */
export function initialViewerZone(isClient: boolean, isHydrating: boolean, detect: () => string | undefined = browserTimeZone): string | undefined {
  return isClient && !isHydrating ? detect() : undefined;
}

/** Minutes ahead of UTC in `tz` at instant `d` (India = 330, New York in winter = -300). */
export function zoneOffsetMinutes(d: Date, tz?: string): number {
  const p = parts(zoneFmt(tz), d);
  const asUtc = Date.UTC(+p.year!, MONTHS.indexOf(p.month!), +p.day!, +p.hour!, +p.minute!);
  return Math.round((asUtc - Math.floor(d.getTime() / 60000) * 60000) / 60000);
}

// Short names for zones our visitors use, only when the offset matches (so a rule change never shows a wrong name).
// Bangladesh is left as "GMT+6": its "BST" would read as British Summer Time.
const ZONE_ABBR: Record<string, [string, number]> = {
  "Asia/Kolkata": ["IST", 330], "Asia/Calcutta": ["IST", 330], "Asia/Karachi": ["PKT", 300],
  "Africa/Nairobi": ["EAT", 180], "Africa/Kampala": ["EAT", 180], "Africa/Dar_es_Salaam": ["EAT", 180], "Africa/Addis_Ababa": ["EAT", 180],
  "Africa/Mogadishu": ["EAT", 180], "Africa/Djibouti": ["EAT", 180], "Africa/Asmara": ["EAT", 180], "Indian/Comoro": ["EAT", 180], "Indian/Antananarivo": ["EAT", 180], "Indian/Mayotte": ["EAT", 180],
  "Africa/Lagos": ["WAT", 60], "Africa/Douala": ["WAT", 60], "Africa/Kinshasa": ["WAT", 60], "Africa/Luanda": ["WAT", 60], "Africa/Niamey": ["WAT", 60],
  "Africa/Ndjamena": ["WAT", 60], "Africa/Porto-Novo": ["WAT", 60], "Africa/Libreville": ["WAT", 60], "Africa/Malabo": ["WAT", 60], "Africa/Brazzaville": ["WAT", 60], "Africa/Bangui": ["WAT", 60],
  "Africa/Maputo": ["CAT", 120], "Africa/Lusaka": ["CAT", 120], "Africa/Harare": ["CAT", 120], "Africa/Blantyre": ["CAT", 120], "Africa/Lubumbashi": ["CAT", 120],
  "Africa/Gaborone": ["CAT", 120], "Africa/Kigali": ["CAT", 120], "Africa/Bujumbura": ["CAT", 120], "Africa/Windhoek": ["CAT", 120], "Africa/Juba": ["CAT", 120], "Africa/Khartoum": ["CAT", 120],
  "Africa/Johannesburg": ["SAST", 120], "Africa/Maseru": ["SAST", 120], "Africa/Mbabane": ["SAST", 120],
  "Asia/Kathmandu": ["NPT", 345], "Asia/Colombo": ["IST", 330],
};

/** "GMT", "+5:30" style label from an offset in minutes. */
function gmtLabel(offset: number): string {
  if (!offset) return "GMT";
  const a = Math.abs(offset);
  return `GMT${offset > 0 ? "+" : "-"}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, "0")}` : ""}`;
}

/**
 * Short zone label for display next to a time: "GMT" (also for UTC), "IST", "PKT", "EAT", "WAT", "BST"/"CET" for
 * Europe where the browser knows a letter abbreviation, otherwise "GMT+6" / "GMT+5:45" computed from the offset.
 */
export function zoneLabel(d: Date, tz?: string): string {
  if (!tz || UTC_ZONES.has(tz)) return "GMT";
  const offset = zoneOffsetMinutes(d, tz);
  const known = ZONE_ABBR[tz];
  if (known && known[1] === offset) return known[0];
  if (tz.startsWith("Europe/")) {
    try {
      const n = new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "short" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "";
      if (/^[A-Z]{3,5}$/.test(n)) return n;
    } catch { /* fall through */ }
  }
  return gmtLabel(offset);
}

/** "20:45" in `tz` (GMT when undefined). */
export function formatKickoffTime(d: Date, tz?: string): string {
  const p = parts(zoneFmt(tz), d);
  return `${p.hour}:${p.minute}`;
}

/** "Fri 25 Dec, 02:50 GMT"; with a zone, "Fri 25 Dec, 08:20 IST". */
export function formatKickoff(d: Date, tz?: string): string {
  const p = parts(zoneFmt(tz), d);
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} ${zoneLabel(d, tz)}`;
}

/** "24 Dec 2026" */
export function formatDate(v: string | number | Date): string {
  const p = parts(dateFmt, new Date(v));
  return `${p.day} ${p.month} ${p.year}`;
}

/** "Fri 25 Dec" in `tz` (GMT when undefined). */
export function formatDay(d: Date, tz?: string): string {
  const p = parts(zoneFmt(tz), d);
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** "24 Dec, 21:53" (no year), always GMT: admin screens post and read times in GMT. */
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

/** Calendar day number of instant `t` in `tz` (days since the epoch, counted on that zone's wall clock). */
function zoneDay(t: number, tz?: string): number {
  return Math.floor((t + zoneOffsetMinutes(new Date(t), tz) * 60000) / 864e5);
}

/** Calendar-day label for grouping in `tz` (GMT when undefined): "Today", "Tomorrow", "Yesterday" or "Fri 25 Dec". */
export function dayGroup(d: Date, now: number = Date.now(), tz?: string): string {
  const diff = zoneDay(d.getTime(), tz) - zoneDay(now, tz);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return formatDay(d, tz);
}

/** plural("day", 1) -> "1 day", plural("day", 3) -> "3 days" */
export const plural = (word: string, n: number, pl = word + "s") => `${n} ${n === 1 ? word : pl}`;

/** How each currency is written before the figure: GHS 30, ₦12,000, KSh 1,300, $12 (others by their code). */
export const CURRENCY_PREFIX: Record<string, { prefix: string; space: boolean }> = {
  GHS: { prefix: "GHS", space: true },
  NGN: { prefix: "₦", space: false },
  KES: { prefix: "KSh", space: true },
  USD: { prefix: "$", space: false },
  ZAR: { prefix: "R", space: true },
};
/** Names for the currency switcher and notes. */
export const CURRENCY_NAME: Record<string, string> = {
  GHS: "Ghana cedis", NGN: "Nigerian naira", KES: "Kenyan shillings", USD: "US dollars", ZAR: "South African rand", XOF: "West African CFA francs", XAF: "Central African CFA francs",
};

/** Money split for display: { prefix: "₦", amount: "12,000", space: false }. Whole amounts show no decimals. */
export function moneyParts(minor: number, currency = "GHS"): { prefix: string; amount: string; space: boolean } {
  const major = minor / 100;
  const whole = Number.isInteger(major);
  const amount = new Intl.NumberFormat("en-GB", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(major);
  const p = CURRENCY_PREFIX[currency] ?? { prefix: currency, space: true };
  return { prefix: p.prefix, amount, space: p.space };
}

/**
 * Money from minor units (pesewas, kobo, cents) to "GHS 50", "₦12,000", "KSh 1,300", "$12", "GHS 1,250.50".
 * Whole amounts show no decimals; anything with a fractional part shows two.
 */
export function formatMoney(minor: number, currency = "GHS"): string {
  const { prefix, amount, space } = moneyParts(minor, currency);
  return `${prefix}${space ? " " : ""}${amount}`;
}

/**
 * Approximate USD for a GHS amount (minor units) at a configured rate (USD per 1 GHS, NUXT_PUBLIC_USD_PER_GHS):
 * "about USD 3.25". Null when no valid rate is set or the amount is not in GHS, so nothing is shown.
 * Display only: plans are always charged in GHS.
 */
export function approxUsd(minor: number, currency: string, usdPerGhs: unknown): string | null {
  const rate = Number(usdPerGhs);
  if (currency !== "GHS" || !usdPerGhs || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(minor)) return null;
  const usd = (minor / 100) * rate;
  return `about USD ${new Intl.NumberFormat("en-GB", { minimumFractionDigits: usd < 10 ? 2 : 0, maximumFractionDigits: usd < 10 ? 2 : 0 }).format(usd)}`;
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
