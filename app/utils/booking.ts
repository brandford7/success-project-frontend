// Booking codes ("Load this slip") and the 7-day VIP sign-up reward: pure helpers shared by the composable,
// components, admin page and tests (contract: backend/PROMOTIONS_API.md, "Booking codes and the sign-up reward").
// No Nuxt auto-imports here, so Vitest can import this file directly.
import { isApiPath, type ClickPlacement } from "./promotions";

export const BOOKING_PLACEMENTS = ["home", "today", "dashboard", "tip", "vip"] as const;
export type BookingPlacement = (typeof BOOKING_PLACEMENTS)[number];
export const isBookingPlacement = (p: unknown): p is BookingPlacement => typeof p === "string" && (BOOKING_PLACEMENTS as readonly string[]).includes(p);

/** The line shown with every booking code (plan wording; honest, no promise of a win). */
export const BOOKING_NOTE = "Booking code loads these selections into your bet slip. Check the odds before you place the bet. 18+, bet only what you can afford.";
/** "How to use a booking code": three short steps. */
export const BOOKING_STEPS = [
  "Open the bookmaker and sign in, or join with our promo code.",
  "Find “Load booking code” (or “Booking code”) on the bet slip and paste the code.",
  "Check each selection and the odds, choose your stake, then place the bet.",
] as const;

export const REWARD_DAYS = 7;
export const REWARD_LINE = `Sign up with our code, get ${REWARD_DAYS} days VIP free`;
export const REWARD_PATH = "/bookmakers/reward";
export const ACCOUNT_ID_RE = /^[A-Za-z0-9-]{3,40}$/;
export const REWARD_NOTE_MAX = 300;
export const REWARD_REASON_MAX = 300;
export const BOOKING_CODE_RE = /^[A-Za-z0-9-]{3,40}$/;
export const BOOKING_LABEL_MAX = 80;
export const BOOKING_MAX_TIPS = 30;

export interface SlipTip { id: string; match: string; league: string; pick: string; odds: number; kickoffTime: string }
export interface SlipPartner { id: string; name: string; slug: string; logoUrl: string | null; logoWidth: number | null; logoHeight: number | null; promoCode: string | null }
export interface SlipCode { id: string; code: string; partner: SlipPartner; clickUrl: string }
export interface Slip { key: string; label: string; isVip: boolean; totalOdds: number | null; validUntil: string; tips: SlipTip[]; codes: SlipCode[] }

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const pos = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** GET /promotions/booking-codes -> safe slips (drops malformed entries, unsafe links and codes). Never throws. */
export function normalizeSlips(raw: unknown): Slip[] {
  const list = Array.isArray((raw as any)?.slips) ? (raw as any).slips : [];
  const out: Slip[] = [];
  for (const s of list) {
    const key = str(s?.key), label = str(s?.label), validUntil = str(s?.validUntil);
    if (!key || !label || !validUntil || Number.isNaN(Date.parse(validUntil))) continue;
    const tips: SlipTip[] = (Array.isArray(s?.tips) ? s.tips : [])
      .map((t: any) => ({ id: str(t?.id), match: str(t?.match), league: str(t?.league) ?? "", pick: str(t?.pick), odds: pos(t?.odds), kickoffTime: str(t?.kickoffTime) }))
      .filter((t: any) => t.id && t.match && t.pick && t.odds && t.kickoffTime) as SlipTip[];
    const seen = new Set<string>();
    const codes: SlipCode[] = [];
    for (const c of Array.isArray(s?.codes) ? s.codes : []) {
      const code = str(c?.code), p = c?.partner, id = str(c?.id);
      const clickUrl = c?.clickUrl;
      if (!id || !code || !BOOKING_CODE_RE.test(code) || !str(p?.id) || !str(p?.name) || seen.has(p.id)) continue;
      if (!isApiPath(clickUrl) || !clickUrl.startsWith("/api/go/")) continue;
      seen.add(p.id);
      const logoUrl = isApiPath(p?.logoUrl) ? p.logoUrl : null;
      codes.push({
        id, code, clickUrl,
        partner: { id: p.id, name: p.name.trim(), slug: str(p?.slug) ?? "", logoUrl, logoWidth: logoUrl ? pos(p?.logoWidth) : null, logoHeight: logoUrl ? pos(p?.logoHeight) : null, promoCode: str(p?.promoCode) },
      });
    }
    if (!tips.length || !codes.length) continue;
    out.push({ key, label, isVip: s?.isVip === true, totalOdds: pos(s?.totalOdds), validUntil, tips, codes });
  }
  return out;
}

/** Still worth showing at `now` (the API already filters; this stops a page left open from showing a dead code). */
export const slipLive = (s: Pick<Slip, "validUntil">, now: number | null) => now === null || Date.parse(s.validUntil) > now;

/** Button text on an offer: "Join 1xBet (code 1XBSUCCESS)", or the old text when the partner has no code. */
export function joinLabel(p: { name: string; promoCode: string | null }, fallback = "Get bonus"): string {
  return p.promoCode ? `Join ${p.name} (code ${p.promoCode})` : fallback;
}

/** Sets the `p` (placement) of a click URL, keeping `t`: the reward page reuses the bookmakers list's click URLs. */
export function withPlacement(clickUrl: string, p: ClickPlacement): string {
  if (!isApiPath(clickUrl)) return clickUrl;
  const u = new URL(clickUrl, "http://x");
  u.searchParams.set("p", p);
  return u.pathname + u.search;
}

/** Odds with 2 decimals ("1.85"). */
export const oddsText = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(2) : "");

/* ---------- admin ---------- */

export interface AdminBookingTip { id: string; match: string; league: string; pick: string; odds: number; kickoffTime: string; isVip: boolean; status: string; scheduled: boolean }
export interface AdminBookingCode {
  id: string; code: string; label: string; isVip: boolean; totalOdds: number | null; validUntil: string; live: boolean; createdAt: string;
  partner: { id: string; name: string; slug: string; promoCode: string | null };
  tips: AdminBookingTip[];
}
export interface BookingCodeInput { partnerId: string; code: string; label: string; tipIds: string[]; totalOdds?: number | null; validUntil?: string | null; isVip?: boolean }

/** Product of the ticked tips' odds, 2 decimals; null when nothing is ticked. */
export function slipOdds(odds: number[]): number | null {
  if (!odds.length) return null;
  let p = 1;
  for (const o of odds) { if (!(o > 1)) return null; p *= o; }
  return Math.round(p * 100) / 100;
}

/** Problems in the admin form, by field ("" = fine). */
export function bookingFormProblems(f: { partnerId: string; code: string; label: string; tipIds: string[] }): Partial<Record<"partnerId" | "code" | "label" | "tipIds", string>> {
  const e: Partial<Record<"partnerId" | "code" | "label" | "tipIds", string>> = {};
  if (!f.partnerId) e.partnerId = "Choose the bookmaker";
  const code = f.code.replace(/\s+/g, "");
  if (!code) e.code = "Paste the booking code";
  else if (!BOOKING_CODE_RE.test(code)) e.code = "3 to 40 letters, digits or dashes";
  if (!f.label.trim()) e.label = "Give the slip a name, e.g. Today's free tips";
  else if (f.label.trim().length > BOOKING_LABEL_MAX) e.label = `At most ${BOOKING_LABEL_MAX} characters`;
  if (!f.tipIds.length) e.tipIds = "Tick the tips in this slip";
  else if (f.tipIds.length > BOOKING_MAX_TIPS) e.tipIds = `At most ${BOOKING_MAX_TIPS} tips`;
  return e;
}

/** Codes for the same tips (and VIP flag) form one slip, like the public answer. */
export function groupAdminCodes(codes: AdminBookingCode[]): { key: string; label: string; isVip: boolean; tips: AdminBookingTip[]; totalOdds: number | null; codes: AdminBookingCode[] }[] {
  const map = new Map<string, { key: string; label: string; isVip: boolean; tips: AdminBookingTip[]; totalOdds: number | null; codes: AdminBookingCode[] }>();
  for (const c of [...codes].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
    const key = `${c.isVip ? "vip" : "free"}:${c.tips.map((t) => t.id).sort().join(",")}`;
    const g = map.get(key) ?? { key, label: c.label, isVip: c.isVip, tips: c.tips, totalOdds: c.totalOdds, codes: [] };
    if (g.totalOdds == null && c.totalOdds != null) g.totalOdds = c.totalOdds;
    g.codes.push(c);
    map.set(key, g);
  }
  return [...map.values()];
}

const hhmm = (iso: string, timeZone: string) => {
  try { return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(new Date(iso)); } catch { return ""; }
};

/**
 * Ready-to-paste Telegram post for one slip: the tips, one code per bookmaker with its tracked link, the honest note.
 * Kickoff times are in GMT (the channel is read across time zones). Plain text only: Telegram keeps the line breaks.
 */
export function telegramPost(
  slip: { label: string; isVip: boolean; tips: Pick<AdminBookingTip, "match" | "pick" | "odds" | "kickoffTime">[]; totalOdds: number | null; codes: Pick<AdminBookingCode, "code" | "partner">[] },
  siteUrl: string,
): string {
  const site = String(siteUrl || "").replace(/\/+$/, "");
  const lines: string[] = [`${slip.label}${slip.isVip ? " (VIP)" : ""}`, ""];
  for (const t of [...slip.tips].sort((a, b) => Date.parse(a.kickoffTime) - Date.parse(b.kickoffTime))) {
    lines.push(`${hhmm(t.kickoffTime, "UTC")} GMT  ${t.match}: ${t.pick} @ ${oddsText(t.odds)}`);
  }
  if (slip.totalOdds) lines.push("", `Total odds when posted: ${oddsText(slip.totalOdds)}`);
  lines.push("", "Booking codes:");
  for (const c of slip.codes) {
    const join = c.partner.promoCode ? ` (new account? use promo code ${c.partner.promoCode})` : "";
    lines.push(`${c.partner.name}: ${c.code}${join}`);
    if (c.partner.slug) lines.push(`${site}/go/${c.partner.slug}?p=booking`);
  }
  lines.push("", `New accounts through our link or code can claim ${REWARD_DAYS} days of VIP free: ${site}${REWARD_PATH}`);
  lines.push("", BOOKING_NOTE);
  return lines.join("\n");
}

/* ---------- reward claims ---------- */

export type RewardClaimStatus = "pending" | "approved" | "rejected";
export interface MyRewardClaim { id: string; partner: { id: string; name: string }; accountId: string; status: RewardClaimStatus; createdAt: string; reviewedAt: string | null; reason: string | null }
export interface AdminRewardClaim extends MyRewardClaim {
  note: string | null;
  user: { id: string; email: string | null; phoneNumber: string | null; vipExpiresAt: string | null };
  reviewedBy: string | null;
  vipEndsAt?: string;
}
export interface AdminRewardClaimList { items: AdminRewardClaim[]; total: number; page: number; pageSize: number; pending: number }

/** Spaces removed, upper case (the API stores it the same way). */
export const normalizeAccountId = (v: string) => v.replace(/\s+/g, "").toUpperCase();

export function claimFormProblems(f: { partnerId: string; accountId: string; note: string }): Partial<Record<"partnerId" | "accountId" | "note", string>> {
  const e: Partial<Record<"partnerId" | "accountId" | "note", string>> = {};
  if (!f.partnerId) e.partnerId = "Choose the bookmaker you joined";
  const id = normalizeAccountId(f.accountId);
  if (!id) e.accountId = "Enter your bookmaker account ID";
  else if (!ACCOUNT_ID_RE.test(id)) e.accountId = "3 to 40 letters, digits or dashes";
  if (f.note.trim().length > REWARD_NOTE_MAX) e.note = `At most ${REWARD_NOTE_MAX} characters`;
  return e;
}

/** The member's standing: nothing sent, waiting, rewarded, or free to send again after a rejection. */
export function claimState(items: MyRewardClaim[]): "none" | "pending" | "approved" | "rejected" {
  if (items.some((c) => c.status === "approved")) return "approved";
  if (items.some((c) => c.status === "pending")) return "pending";
  return items.length ? "rejected" : "none";
}
