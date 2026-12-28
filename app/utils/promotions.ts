// Partner promotions: pure helpers shared by the composable, components, admin page and tests
// (contract: backend/PROMOTIONS_API.md). No Nuxt auto-imports here, so Vitest can import this file directly.

export const PLACEMENTS = ["tip_line", "home", "dashboard", "bookmakers", "list_row", "footer"] as const;
export type Placement = (typeof PLACEMENTS)[number];

/** Placements a VIP never sees (the API's default `vipHidePlacements`). tip_line, bookmakers and footer stay. */
export const VIP_HIDDEN: readonly Placement[] = ["home", "dashboard", "list_row"];

/** Most items each placement shows (the API caps the same way; the UI never shows more). */
export const PLACEMENT_LIMIT: Record<Placement, number> = { tip_line: 3, home: 1, dashboard: 1, bookmakers: 50, list_row: 1, footer: 12 };

export const PLACEMENT_LABEL: Record<Placement, string> = {
  tip_line: "Bet this tip",
  home: "Home offer",
  dashboard: "Dashboard offer",
  bookmakers: "Bookmakers page",
  list_row: "Sponsored list row",
  footer: "Footer logos",
};

/** The sponsored row in a fixture list goes after this many fixture rows (and never in a shorter list). */
export const LIST_ROW_AFTER = 8;

export interface PromoItem {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  logoWidth: number | null;
  logoHeight: number | null;
  promoCode: string | null;
  bonusHeadline: string | null;
  bonusTerms: string | null;
  paymentMethods: string[];
  placement: Placement;
  clickUrl: string;
}

export const isPlacement = (p: unknown): p is Placement => typeof p === "string" && (PLACEMENTS as readonly string[]).includes(p);

/** VIP rule: true when this placement must not render (or even be requested) for this viewer. */
export function hiddenForViewer(placement: Placement, isVip: boolean): boolean {
  return isVip && VIP_HIDDEN.includes(placement);
}

/** The AdSense slot is hidden for VIPs too. */
export function adSlotVisible(opts: { client: string; consent: string; isVip: boolean }): boolean {
  return !!opts.client && opts.consent === "granted" && !opts.isVip;
}

/**
 * Index (0-based) of the fixture row the sponsored row follows, or -1 for none.
 * At most one per list, after the 8th row, only in a list longer than that, only when the admin switched the
 * placement on (the public API returns items only then) and never for a VIP.
 */
export function listRowIndex(opts: { total: number; enabled: boolean; isVip: boolean; hasItem: boolean }): number {
  if (!opts.enabled || opts.isVip || !opts.hasItem) return -1;
  return opts.total > LIST_ROW_AFTER ? LIST_ROW_AFTER - 1 : -1;
}

/**
 * Bet lines are for tips that can still be bet before kickoff. Same rule as the fixture row's "Live" state
 * (`kickoff <= now` and not settled = in play): a tip qualifies only while it is pending and kickoff is still in the
 * future. `now` is null until the component is mounted (SSR and the first client render must match), so nothing
 * time-relative renders on the server or from a cached page.
 */
export function isBeforeKickoff(t: { status: string; kickoffTime: string }, now: number | null): boolean {
  if (now === null || t.status !== "pending") return false;
  const k = +new Date(t.kickoffTime);
  return Number.isFinite(k) && k > now;
}

/** A list carries the "Bet these tips at" line only when at least one unlocked tip is still before kickoff. */
export function listHasBetLine(tips: { status: string; kickoffTime: string; pick?: string | null }[], now: number | null): boolean {
  return tips.some((t) => !!t.pick && isBeforeKickoff(t, now));
}

/** Only a same-origin API path may become a link or an image source (never javascript:, data: or another host). */
export function isApiPath(p: unknown): p is string {
  return typeof p === "string" && p.startsWith("/api/") && !p.startsWith("//") && !/[\s\\]/.test(p);
}

/** Absolute URL for an origin-relative `/api/...` path: built from the ORIGIN of apiBase (apiBase already ends in /api). */
export function apiUrl(path: string, apiBase: string | undefined | null): string {
  if (!isApiPath(path)) return "";
  try {
    return new URL(path, new URL(String(apiBase || "")).origin).toString();
  } catch {
    return path; // no absolute base configured (dev proxy): same-origin path
  }
}

/** Adds the tip id to a click URL (the API records it as `t`; it is only copied, never used as the target). */
export function withTipId(clickUrl: string, tipId?: string | null): string {
  if (!tipId || !isApiPath(clickUrl) || !/^[0-9a-f-]{36}$/i.test(tipId)) return clickUrl;
  const u = new URL(clickUrl, "http://x");
  u.searchParams.set("t", tipId);
  return u.pathname + u.search;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** Response of GET /promotions -> safe items for one placement (drops malformed entries, caps the count). */
export function normalizePromotions(raw: unknown, placement: Placement): PromoItem[] {
  const list = Array.isArray((raw as any)?.items) ? (raw as any).items : [];
  const out: PromoItem[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    const id = str(r?.id), name = str(r?.name), clickUrl = r?.clickUrl;
    if (!id || !name || !isApiPath(clickUrl) || !clickUrl.startsWith("/api/go/") || seen.has(id)) continue;
    seen.add(id);
    const logoUrl = isApiPath(r?.logoUrl) ? r.logoUrl : null;
    out.push({
      id, name, slug: str(r?.slug) ?? "", logoUrl,
      logoWidth: logoUrl ? num(r?.logoWidth) : null, logoHeight: logoUrl ? num(r?.logoHeight) : null,
      promoCode: str(r?.promoCode), bonusHeadline: str(r?.bonusHeadline), bonusTerms: str(r?.bonusTerms),
      paymentMethods: Array.isArray(r?.paymentMethods) ? r.paymentMethods.map(str).filter((x: string | null): x is string => !!x) : [],
      placement, clickUrl,
    });
    if (out.length >= PLACEMENT_LIMIT[placement]) break;
  }
  return out;
}

/** Display size of a logo at a given height, from its intrinsic size; boxes without a known size get a 3:1 slot. */
export function logoBox(item: Pick<PromoItem, "logoWidth" | "logoHeight">, height: number, maxWidth = height * 4): { width: number; height: number } {
  const w = item.logoWidth, h = item.logoHeight;
  if (!w || !h) return { width: Math.round(height * 3), height };
  const width = Math.round((w / h) * height);
  if (width <= maxWidth) return { width, height };
  return { width: Math.round(maxWidth), height: Math.max(1, Math.round((h / w) * maxWidth)) };
}

/* ---------- views: batched, deduplicated, sent without blocking anything ---------- */

export interface ViewItem { partnerId: string; placement: Placement }
export interface ViewReporter {
  add(v: ViewItem): void;
  /** send what is queued now (`beacon` = the page is being hidden; still a keepalive fetch) */
  flush(beacon?: boolean): void;
  /** a new page view: the same unit may count again */
  reset(): void;
  pending(): number;
}

/** Collects views, each (partner, placement) once per page view, and sends them in batches of up to 20 after `delay` ms. */
export function createViewReporter(send: (items: ViewItem[], beacon: boolean) => void, opts: { delay?: number; max?: number } = {}): ViewReporter {
  const delay = opts.delay ?? 2000;
  const max = opts.max ?? 20;
  let queue: ViewItem[] = [];
  let seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = (beacon = false) => {
    if (timer) { clearTimeout(timer); timer = null; }
    while (queue.length) send(queue.splice(0, max), beacon);
  };
  return {
    add(v) {
      if (!v?.partnerId || !isPlacement(v.placement)) return;
      const k = `${v.partnerId}:${v.placement}`;
      if (seen.has(k)) return;
      seen.add(k);
      queue.push({ partnerId: v.partnerId, placement: v.placement });
      if (queue.length >= max) flush();
      else if (!timer) timer = setTimeout(() => flush(), delay);
    },
    flush,
    reset() { flush(); seen = new Set(); },
    pending: () => queue.length,
  };
}

/**
 * POST /promotions/views without blocking anything: fetch with keepalive (survives page hide), JSON body, no cookies.
 * No navigator.sendBeacon (the contract forbids it: a cross-origin JSON beacon is unreliable). The API answers 204;
 * failures are ignored, a lost view is not worth a retry.
 */
export function postViews(url: string, items: ViewItem[], fetcher: typeof fetch | undefined): void {
  if (!url || !items.length || !fetcher) return;
  try {
    fetcher(url, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: items.slice(0, 20) }), credentials: "omit" }).catch(() => {});
  } catch { /* ignored */ }
}

/* ---------- admin helpers ---------- */

export const LOGO_MAX_BYTES = 204_800;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/** First bytes -> real image type (PNG, JPEG, WebP) or null. The server checks the same magic bytes. */
export function sniffImageType(b: Uint8Array): (typeof LOGO_TYPES)[number] | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/** Client-side logo check before upload: type (declared and sniffed), size, and pixel size when known. */
export function logoProblem(f: { type: string; size: number; head?: Uint8Array; width?: number; height?: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(f.type)) return "Use a PNG, JPEG or WebP file (SVG is not accepted).";
  if (f.head && !sniffImageType(f.head)) return "This file is not a real PNG, JPEG or WebP image.";
  if (f.size > LOGO_MAX_BYTES) return `The logo is ${Math.ceil(f.size / 1024)} KB. The limit is 200 KB.`;
  if (f.width !== undefined && f.height !== undefined && (f.width < 16 || f.height < 16 || f.width > 2000 || f.height > 2000)) return "The logo must be between 16 and 2000 pixels on each side.";
  return null;
}

/** ISO countries for the picker (where the site's audience is; any other ISO code can be typed). */
export const COUNTRIES: [string, string][] = [
  ["GH", "Ghana"], ["NG", "Nigeria"], ["KE", "Kenya"], ["UG", "Uganda"], ["TZ", "Tanzania"], ["ZA", "South Africa"], ["ZM", "Zambia"],
  ["CM", "Cameroon"], ["CI", "Côte d'Ivoire"], ["SN", "Senegal"], ["BJ", "Benin"], ["TG", "Togo"], ["BF", "Burkina Faso"], ["LR", "Liberia"],
  ["SL", "Sierra Leone"], ["GM", "Gambia"], ["MW", "Malawi"], ["RW", "Rwanda"], ["ET", "Ethiopia"], ["MZ", "Mozambique"], ["ZW", "Zimbabwe"],
  ["BW", "Botswana"], ["NA", "Namibia"], ["CD", "DR Congo"], ["CG", "Congo"], ["GA", "Gabon"], ["ML", "Mali"], ["NE", "Niger"], ["EG", "Egypt"],
  ["MA", "Morocco"], ["TN", "Tunisia"], ["GB", "United Kingdom"], ["IE", "Ireland"], ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"],
  ["IT", "Italy"], ["NL", "Netherlands"], ["PT", "Portugal"], ["US", "United States"], ["CA", "Canada"], ["IN", "India"], ["BR", "Brazil"],
];
export const countryName = (code: string) => COUNTRIES.find((c) => c[0] === code)?.[1] ?? code;

/** Free text ("gh, Nigeria ng") -> unique uppercase ISO codes, plus the parts that are not a known code or name. */
export function parseCountries(text: string): { codes: string[]; unknown: string[] } {
  const codes: string[] = [], unknown: string[] = [];
  for (const raw of text.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const byName = COUNTRIES.find((c) => c[1].toLowerCase() === raw.toLowerCase());
    const code = byName ? byName[0] : /^[a-z]{2}$/i.test(raw) ? raw.toUpperCase() : null;
    if (code) { if (!codes.includes(code)) codes.push(code); } else unknown.push(raw);
  }
  return { codes, unknown };
}

/** Admin datetime-local value (GMT) <-> ISO. Empty means "no date". */
export const isoToLocalInput = (iso: string | null | undefined) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
export const localInputToIso = (v: string) => (v ? new Date(v + "Z").toISOString() : null);

/** Stats window: the last `days` days including today, as UTC YYYY-MM-DD. */
export function statsRange(days: 7 | 30, now = new Date()): { from: string; to: string } {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(+to - (days - 1) * 864e5);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export const formatCtr = (ctr: number | null | undefined) => (typeof ctr === "number" && Number.isFinite(ctr) ? `${(ctr * 100).toFixed(ctr > 0 && ctr < 0.001 ? 2 : 1)}%` : "–");

/** Move one id up or down in an ordered list (returns a new array; out-of-range moves return the same order). */
export function moveId(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Admin partner form as typed (strings from inputs). */
export interface PartnerForm {
  name: string; slug: string; affiliateUrl: string; promoCode: string; bonusHeadline: string; bonusTerms: string;
  paymentMethods: string; countries: string[]; placements: Placement[]; weight: number | string; active: boolean; startsAt: string; endsAt: string;
}

/** Field -> problem, mirroring the API's validation (PROMOTIONS_API.md, POST /admin/promotions). Empty object = valid. */
export function partnerFormProblems(f: PartnerForm): Partial<Record<keyof PartnerForm, string>> {
  const p: Partial<Record<keyof PartnerForm, string>> = {};
  const name = f.name.trim();
  if (!name) p.name = "Enter the bookmaker's name.";
  else if (name.length > 60) p.name = "Use 60 characters or fewer.";
  const slug = f.slug.trim();
  if (slug && !/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)) p.slug = "Lowercase letters, digits and dashes (not at the ends), up to 40 characters.";
  const url = f.affiliateUrl.trim();
  if (!url) p.affiliateUrl = "Paste the affiliate link from the partner's dashboard.";
  else {
    let u: URL | null = null;
    try { u = new URL(url); } catch { u = null; }
    if (!u || u.protocol !== "https:" || /\s/.test(url)) p.affiliateUrl = "Use a full https:// link.";
    else if (u.username || u.password) p.affiliateUrl = "The link must not contain a user name or password.";
    else if (url.length > 2048) p.affiliateUrl = "The link is too long (2048 characters at most).";
  }
  const code = f.promoCode.trim();
  if (code && !/^[A-Za-z0-9_-]{1,30}$/.test(code)) p.promoCode = "Letters, digits, dash or underscore, up to 30 characters.";
  if (f.bonusHeadline.trim().length > 80) p.bonusHeadline = "Use 80 characters or fewer.";
  if (f.bonusTerms.trim().length > 200) p.bonusTerms = "Use 200 characters or fewer.";
  const methods = splitList(f.paymentMethods);
  if (methods.length > 12) p.paymentMethods = "List 12 payment methods at most.";
  else if (methods.some((m) => m.length > 30)) p.paymentMethods = "Each payment method must be 30 characters or fewer.";
  if (f.countries.some((c) => !/^[A-Z]{2}$/.test(c))) p.countries = "Use two-letter country codes.";
  const w = Number(f.weight);
  if (!Number.isInteger(w) || w < 1 || w > 100) p.weight = "A whole number from 1 to 100.";
  if (f.startsAt && f.endsAt && +new Date(f.endsAt + "Z") <= +new Date(f.startsAt + "Z")) p.endsAt = "The end must be after the start.";
  return p;
}

/** "Visa, mobile money, Visa" -> unique trimmed entries. */
export function splitList(text: string): string[] {
  return [...new Set(text.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean))];
}

/** Form -> API body. Empty optional strings become null (clears them on PATCH). */
export function partnerBody(f: PartnerForm) {
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  return {
    name: f.name.trim(), ...(f.slug.trim() ? { slug: f.slug.trim() } : {}), affiliateUrl: f.affiliateUrl.trim(),
    promoCode: opt(f.promoCode), bonusHeadline: opt(f.bonusHeadline), bonusTerms: opt(f.bonusTerms),
    paymentMethods: splitList(f.paymentMethods), countries: [...f.countries], placements: PLACEMENTS.filter((x) => f.placements.includes(x)),
    weight: Number(f.weight), active: f.active, startsAt: localInputToIso(f.startsAt), endsAt: localInputToIso(f.endsAt),
  };
}

/** Where a partner stands now, for the admin list. */
export function partnerStatus(p: { active: boolean; startsAt: string | null; endsAt: string | null }, now = Date.now()): "off" | "scheduled" | "ended" | "live" {
  if (!p.active) return "off";
  if (p.startsAt && +new Date(p.startsAt) > now) return "scheduled";
  if (p.endsAt && +new Date(p.endsAt) <= now) return "ended";
  return "live";
}
