import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  BOOKING_NOTE, REWARD_LINE, bookingFormProblems, claimFormProblems, claimState, groupAdminCodes, joinLabel, normalizeAccountId, normalizeSlips,
  slipLive, slipOdds, telegramPost, withPlacement, type AdminBookingCode,
} from "../app/utils/booking";
import { goQuery, siteClickPath } from "../app/utils/promo-proxy";
import { CLICK_PLACEMENT_LABEL, isClickPlacement, isPlacement } from "../app/utils/promotions";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const TIP = "6f1c2a8e-1111-4222-8333-444455556666";
const code = (o: Record<string, unknown> = {}) => ({
  id: "c1", code: "ABC123", clickUrl: "/api/go/1xbet?p=booking",
  partner: { id: "p1", name: "1xBet", slug: "1xbet", logoUrl: null, logoWidth: null, logoHeight: null, promoCode: "1XBSUCCESS" }, ...o,
});
const slip = (o: Record<string, unknown> = {}) => ({
  key: "free:t1", label: "Today's free tips", isVip: false, totalOdds: 3.24, validUntil: "2027-03-10T15:00:00Z",
  tips: [{ id: TIP, match: "Arsenal vs Chelsea", league: "Premier League", pick: "Home win", odds: 1.8, kickoffTime: "2027-03-10T15:00:00Z" }],
  codes: [code()], ...o,
});

describe("normalizeSlips (GET /promotions/booking-codes)", () => {
  it("keeps valid slips", () => {
    const out = normalizeSlips({ slips: [slip()] });
    expect(out).toHaveLength(1);
    expect(out[0]!.codes[0]!.code).toBe("ABC123");
    expect(out[0]!.totalOdds).toBe(3.24);
  });
  it("drops unsafe links, bad codes, duplicate partners and empty slips; never throws", () => {
    const raw = { slips: [slip({ codes: [code({ clickUrl: "https://evil.example/go" }), code({ id: "c2", code: "<b>" }), code({ id: "c3" }), code({ id: "c4" })] })] };
    expect(normalizeSlips(raw)[0]!.codes.map((c) => c.id)).toEqual(["c3"]);
    expect(normalizeSlips({ slips: [slip({ codes: [] })] })).toEqual([]);
    expect(normalizeSlips({ slips: [slip({ tips: [] })] })).toEqual([]);
    expect(normalizeSlips(null)).toEqual([]);
    expect(normalizeSlips({ slips: "x" })).toEqual([]);
  });
  it("a slip stops showing once its valid-until time has passed", () => {
    expect(slipLive({ validUntil: "2027-03-10T15:00:00Z" }, Date.parse("2027-03-10T14:59:00Z"))).toBe(true);
    expect(slipLive({ validUntil: "2027-03-10T15:00:00Z" }, Date.parse("2027-03-10T15:00:00Z"))).toBe(false);
  });
});

describe("clicks: booking and reward placements", () => {
  it("are click-only (not partner placements) and pass through /go", () => {
    expect(isClickPlacement("booking")).toBe(true);
    expect(isClickPlacement("reward")).toBe(true);
    expect(isPlacement("booking")).toBe(false);
    expect(goQuery("booking", TIP)).toBe(`?p=booking&t=${TIP}`);
    expect(siteClickPath("/api/go/1xbet?p=booking")).toBe("/go/1xbet?p=booking");
    expect(siteClickPath(withPlacement("/api/go/melbet?p=bookmakers", "reward"))).toBe("/go/melbet?p=reward");
    expect(goQuery("elsewhere", null)).toBe("");
  });
  it("the stats table names them", () => {
    expect(CLICK_PLACEMENT_LABEL.booking).toBe("Booking code");
    expect(CLICK_PLACEMENT_LABEL.reward).toBe("Reward page");
  });
});

describe("wording", () => {
  it("the tip-line button uses the partner's real promo code, else the old text", () => {
    expect(joinLabel({ name: "1xBet", promoCode: "1XBSUCCESS" })).toBe("Join 1xBet (code 1XBSUCCESS)");
    expect(joinLabel({ name: "Melbet", promoCode: null })).toBe("Get bonus");
  });
  it("is honest: no promise of a win anywhere in the new copy", () => {
    const sources = [
      BOOKING_NOTE, REWARD_LINE,
      read("app/utils/booking.ts"), read("app/components/promo/SlipRow.vue"), read("app/components/promo/TipBetLine.vue"),
      read("app/components/promo/RewardLine.vue"), read("app/pages/bookmakers/reward.vue"), read("app/components/admin/BookingCodes.vue"),
    ];
    for (const s of sources) expect(s).not.toMatch(/sure win|guarantee|100%|\block\b|more likely to win|risk[- ]free/i);
    expect(BOOKING_NOTE).toBe("Booking code loads these selections into your bet slip. Check the odds before you place the bet. 18+, bet only what you can afford.");
  });
  it("the reward page states the rules: one per member, new accounts through our link or code, reviewed by hand", () => {
    const page = read("app/pages/bookmakers/reward.vue");
    expect(page).toMatch(/One reward per member\./);
    expect(page).toMatch(/Only new accounts opened through our link or with our promo code count/);
    expect(page).toMatch(/reviewed by hand/);
  });
  it("offer units carry the reward line", () => {
    for (const f of ["TipBetLine", "OfferStrip", "BookmakerRow", "SlipRow"]) expect(read(`app/components/promo/${f}.vue`)).toMatch(/<PromoRewardLine/);
  });
});

describe("admin booking codes", () => {
  const admin = (o: Partial<AdminBookingCode> = {}): AdminBookingCode => ({
    id: "a1", code: "ABC123", label: "Today's free tips", isVip: false, totalOdds: 3.24, validUntil: "2027-03-10T15:00:00Z", live: true, createdAt: "2027-03-10T08:00:00Z",
    partner: { id: "p1", name: "1xBet", slug: "1xbet", promoCode: "1XBSUCCESS" },
    tips: [
      { id: "t2", match: "Lyon vs Nice", league: "Ligue 1", pick: "Over 2.5", odds: 1.8, kickoffTime: "2027-03-10T19:00:00Z", isVip: false, status: "pending", scheduled: false },
      { id: "t1", match: "Arsenal vs Chelsea", league: "Premier League", pick: "Home win", odds: 1.8, kickoffTime: "2027-03-10T15:00:00Z", isVip: false, status: "pending", scheduled: false },
    ],
    ...o,
  });
  it("total odds are the product of the ticked tips", () => {
    expect(slipOdds([1.8, 1.8])).toBe(3.24);
    expect(slipOdds([])).toBeNull();
  });
  it("form problems", () => {
    expect(bookingFormProblems({ partnerId: "", code: "", label: "", tipIds: [] })).toMatchObject({ partnerId: expect.any(String), code: expect.any(String), label: expect.any(String), tipIds: expect.any(String) });
    expect(bookingFormProblems({ partnerId: "p", code: " AB C1 ", label: "x", tipIds: ["t"] })).toEqual({});
    expect(bookingFormProblems({ partnerId: "p", code: "a!", label: "x", tipIds: ["t"] }).code).toBeTruthy();
  });
  it("groups codes of the same tips into one slip", () => {
    const g = groupAdminCodes([admin(), admin({ id: "a2", code: "MEL9", partner: { id: "p2", name: "Melbet", slug: "melbet", promoCode: null } })]);
    expect(g).toHaveLength(1);
    expect(g[0]!.codes).toHaveLength(2);
  });
  it("Telegram post: tips in kickoff order (GMT), one code per bookmaker with its tracked link, the reward and the note", () => {
    const g = groupAdminCodes([admin(), admin({ id: "a2", code: "MEL9", partner: { id: "p2", name: "Melbet", slug: "melbet", promoCode: null } })])[0]!;
    const post = telegramPost(g, "https://successsecretbet.com/");
    const lines = post.split("\n");
    expect(lines[0]).toBe("Today's free tips");
    expect(lines[2]).toBe("15:00 GMT  Arsenal vs Chelsea: Home win @ 1.80");
    expect(lines[3]).toBe("19:00 GMT  Lyon vs Nice: Over 2.5 @ 1.80");
    expect(post).toContain("Total odds when posted: 3.24");
    expect(post).toContain("1xBet: ABC123 (new account? use promo code 1XBSUCCESS)");
    expect(post).toContain("https://successsecretbet.com/go/1xbet?p=booking");
    expect(post).toContain("Melbet: MEL9\nhttps://successsecretbet.com/go/melbet?p=booking");
    expect(post).toContain("https://successsecretbet.com/bookmakers/reward");
    expect(post.endsWith(BOOKING_NOTE)).toBe(true);
  });
});

describe("reward claim form", () => {
  it("account IDs are normalised and checked", () => {
    expect(normalizeAccountId(" ab 12-3 ")).toBe("AB12-3");
    expect(claimFormProblems({ partnerId: "", accountId: "", note: "" })).toMatchObject({ partnerId: expect.any(String), accountId: expect.any(String) });
    expect(claimFormProblems({ partnerId: "p", accountId: "12 34 56", note: "" })).toEqual({});
    expect(claimFormProblems({ partnerId: "p", accountId: "1<2>3", note: "" }).accountId).toBeTruthy();
    expect(claimFormProblems({ partnerId: "p", accountId: "123", note: "n".repeat(301) }).note).toBeTruthy();
  });
  it("state: approved wins, then pending; a rejection allows a new request", () => {
    const c = (status: "pending" | "approved" | "rejected") => ({ id: status, partner: { id: "p", name: "1xBet" }, accountId: "1", status, createdAt: "", reviewedAt: null, reason: null });
    expect(claimState([])).toBe("none");
    expect(claimState([c("rejected")])).toBe("rejected");
    expect(claimState([c("pending"), c("rejected")])).toBe("pending");
    expect(claimState([c("rejected"), c("approved")])).toBe("approved");
  });
});

describe("placement of the booking rows", () => {
  it("home and dashboard show the slip row, falling back to the single offer; /tips/today and the VIP page show slips", () => {
    expect(read("app/pages/index.vue")).toMatch(/<PromoSlipRow placement="home">\s*<template #fallback><PromoOfferStrip placement="home" \/>/);
    expect(read("app/pages/dashboard.vue")).toMatch(/<PromoSlipRow placement="dashboard"[^>]*>\s*<template #fallback><PromoOfferStrip placement="dashboard"/);
    expect(read("app/pages/tips/today.vue")).toMatch(/<PromoSlipRow placement="today"/);
    expect(read("app/pages/tips/vip.vue")).toMatch(/<PromoSlipRow placement="vip"/);
  });
  it("booking codes are never part of a cached server render", () => {
    const c = read("app/composables/useBookingSlips.ts");
    expect(c).toMatch(/server: false/);
    expect(c).toMatch(/\/promo\/booking/);
  });
});
