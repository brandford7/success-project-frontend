import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  normalizePromotions, hiddenForViewer, adSlotVisible, listRowIndex, apiUrl, withTipId, isApiPath, logoBox,
  createViewReporter, postViews, COUNTRIES, sniffImageType, logoProblem, parseCountries, partnerFormProblems, partnerBody,
  partnerStatus, statsRange, formatCtr, moveId, LIST_ROW_AFTER, isBeforeKickoff, listHasBetLine, type PartnerForm,
} from "../app/utils/promotions";
import { buildSsrHeaders, clientCountryFrom } from "../app/utils/ssr";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const TIP = "6f1c2a8e-1111-4222-8333-444455556666";
const item = (o: Record<string, unknown> = {}) => ({
  id: "p1", name: "1xBet", slug: "1xbet", logoUrl: "/api/promotions/logo/p1/abc", logoWidth: 240, logoHeight: 80,
  promoCode: "SSB", bonusHeadline: "200% up to GHS 1,000", bonusTerms: "New customers.", paymentMethods: ["MTN MoMo"],
  placement: "tip_line", clickUrl: "/api/go/1xbet?p=tip_line", ...o,
});

describe("normalizePromotions (GET /promotions response)", () => {
  it("keeps valid items and caps each placement", () => {
    const raw = { placement: "home", items: [item({ id: "a" }), item({ id: "b" })] };
    expect(normalizePromotions(raw, "home")).toHaveLength(1);
    expect(normalizePromotions({ items: Array.from({ length: 5 }, (_, i) => item({ id: String(i) })) }, "tip_line")).toHaveLength(3);
  });
  it("drops malformed items and unsafe URLs, never throws", () => {
    const raw = { items: [item({ id: "" }), item({ id: "x", clickUrl: "javascript:alert(1)" }), item({ id: "y", clickUrl: "https://evil.example/go" }), item({ id: "z", clickUrl: "//evil.example/api/go" }), item({ id: "ok" }), item({ id: "ok" })] };
    expect(normalizePromotions(raw, "bookmakers").map((i) => i.id)).toEqual(["ok"]);
    expect(normalizePromotions(null, "footer")).toEqual([]);
    expect(normalizePromotions({ items: "nope" }, "footer")).toEqual([]);
  });
  it("a missing or unsafe logo becomes null (name shown as text) with no size", () => {
    const [a] = normalizePromotions({ items: [item({ logoUrl: "data:image/png;base64,xx" })] }, "footer");
    expect(a.logoUrl).toBeNull();
    expect(a.logoWidth).toBeNull();
    const [b] = normalizePromotions({ items: [item({ logoUrl: null, promoCode: "  ", paymentMethods: ["", " Visa "] })] }, "footer");
    expect(b.logoUrl).toBeNull();
    expect(b.promoCode).toBeNull();
    expect(b.paymentMethods).toEqual(["Visa"]);
  });
  it("stamps the requested placement", () => {
    expect(normalizePromotions({ items: [item({ placement: "footer" })] }, "bookmakers")[0].placement).toBe("bookmakers");
  });
});

describe("URLs", () => {
  it("absolute URL from the API origin, never doubling /api", () => {
    expect(apiUrl("/api/go/1xbet?p=home", "https://api.example.com/api")).toBe("https://api.example.com/api/go/1xbet?p=home");
    expect(apiUrl("/api/go/x", "")).toBe("/api/go/x");
    expect(apiUrl("https://evil.example", "https://api.example.com/api")).toBe("");
  });
  it("adds a tip id only when it is a UUID", () => {
    expect(withTipId("/api/go/1xbet?p=tip_line", TIP)).toBe(`/api/go/1xbet?p=tip_line&t=${TIP}`);
    expect(withTipId("/api/go/1xbet?p=tip_line", "../../x")).toBe("/api/go/1xbet?p=tip_line");
    expect(withTipId("/api/go/1xbet?p=tip_line", undefined)).toBe("/api/go/1xbet?p=tip_line");
  });
  it("isApiPath rejects other schemes and hosts", () => {
    for (const bad of ["javascript:x", "/apix", "//h/api/", "/api/ x", "/api\\x", 5, null]) expect(isApiPath(bad)).toBe(false);
  });
});

describe("VIP hiding", () => {
  it("VIPs do not get home, dashboard or list rows; they keep tip_line, bookmakers and footer", () => {
    for (const p of ["home", "dashboard", "list_row"] as const) { expect(hiddenForViewer(p, true)).toBe(true); expect(hiddenForViewer(p, false)).toBe(false); }
    for (const p of ["tip_line", "bookmakers", "footer"] as const) expect(hiddenForViewer(p, true)).toBe(false);
  });
  it("the AdSense slot needs a client id and consent, and is hidden for VIPs", () => {
    expect(adSlotVisible({ client: "ca-pub-1", consent: "granted", isVip: false })).toBe(true);
    expect(adSlotVisible({ client: "ca-pub-1", consent: "granted", isVip: true })).toBe(false);
    expect(adSlotVisible({ client: "ca-pub-1", consent: "denied", isVip: false })).toBe(false);
    expect(adSlotVisible({ client: "", consent: "granted", isVip: false })).toBe(false);
  });
  it("components use the shared rule (AdSlot, composable)", () => {
    expect(read("app/components/ui/AdSlot.vue")).toMatch(/adSlotVisible\(\{[^}]*isVip: !!auth\.hasActiveVip/);
    expect(read("app/composables/usePromotions.ts")).toMatch(/hiddenForViewer\(placement, isVip\(\)\)/);
  });
});

describe("sponsored list row", () => {
  const on = { enabled: true, isVip: false, hasItem: true };
  it("goes after the 8th row, only in a longer list", () => {
    expect(LIST_ROW_AFTER).toBe(8);
    expect(listRowIndex({ ...on, total: 20 })).toBe(7);
    expect(listRowIndex({ ...on, total: 9 })).toBe(7);
    expect(listRowIndex({ ...on, total: 8 })).toBe(-1);
    expect(listRowIndex({ ...on, total: 3 })).toBe(-1);
  });
  it("never when off, for a VIP, or without a partner", () => {
    expect(listRowIndex({ ...on, total: 20, enabled: false })).toBe(-1);
    expect(listRowIndex({ ...on, total: 20, isVip: true })).toBe(-1);
    expect(listRowIndex({ ...on, total: 20, hasItem: false })).toBe(-1);
  });
  it("FixtureList renders at most one sponsored row (a single index compared per tip)", () => {
    const src = read("app/components/tips/FixtureList.vue");
    expect(src.match(/<PromoSponsoredRow/g)).toHaveLength(1);
    expect(src).toMatch(/flat\.get\(t\.id\) === slot/);
  });
});

describe("view reporter", () => {
  afterEach(() => vi.useRealTimers());
  it("batches, deduplicates per page view, and flushes after the delay", () => {
    vi.useFakeTimers();
    const sent: unknown[][] = [];
    const r = createViewReporter((items) => sent.push(items), { delay: 2000 });
    r.add({ partnerId: "a", placement: "home" });
    r.add({ partnerId: "a", placement: "home" });
    r.add({ partnerId: "a", placement: "footer" });
    r.add({ partnerId: "", placement: "home" });
    r.add({ partnerId: "b", placement: "nope" as any });
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(2000);
    expect(sent).toEqual([[{ partnerId: "a", placement: "home" }, { partnerId: "a", placement: "footer" }]]);
    r.add({ partnerId: "a", placement: "home" });
    r.flush();
    expect(sent).toHaveLength(1); // already counted on this page
    r.reset();
    r.add({ partnerId: "a", placement: "home" });
    r.flush(true);
    expect(sent).toHaveLength(2);
  });
  it("sends at most 20 per request", () => {
    const sent: unknown[][] = [];
    const r = createViewReporter((items) => sent.push(items));
    for (let i = 0; i < 25; i++) r.add({ partnerId: `p${i}`, placement: "bookmakers" });
    r.flush();
    expect(sent.map((s) => s.length)).toEqual([20, 5]);
  });
  it("postViews: fetch keepalive with a JSON body, never sendBeacon, at most 20 items", () => {
    const fetcher = vi.fn().mockResolvedValue({ status: 204 });
    const sendBeacon = vi.fn();
    (globalThis as any).navigator ??= {};
    const nav = (globalThis as any).navigator;
    const orig = nav.sendBeacon; nav.sendBeacon = sendBeacon;
    postViews("https://api.example.com/api/promotions/views", [{ partnerId: "a", placement: "home" }], fetcher as any);
    expect(fetcher).toHaveBeenCalledWith("https://api.example.com/api/promotions/views", expect.objectContaining({ method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: [{ partnerId: "a", placement: "home" }] }) }));
    const many = Array.from({ length: 25 }, (_, i) => ({ partnerId: `p${i}`, placement: "home" as const }));
    postViews("u", many, fetcher as any);
    expect(JSON.parse(fetcher.mock.calls[1][1].body).items).toHaveLength(20);
    postViews("u", [], fetcher as any);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(sendBeacon).not.toHaveBeenCalled();
    nav.sendBeacon = orig;
    expect(read("app/utils/promotions.ts") + read("app/composables/usePromotions.ts")).not.toMatch(/sendBeacon\(/);
  });
  it("logo upload: field 'logo', multipart, friendly 413", () => {
    expect(read("app/composables/useApiServices.ts")).toMatch(/fd\.append\("logo", file\)/);
    expect(read("app/components/admin/PartnerDrawer.vue")).toMatch(/status === 413/);
  });
});

describe("logos", () => {
  it("display box keeps the aspect ratio with explicit width and height", () => {
    expect(logoBox({ logoWidth: 240, logoHeight: 80 }, 24)).toEqual({ width: 72, height: 24 });
    expect(logoBox({ logoWidth: 1000, logoHeight: 50 }, 24, 96)).toEqual({ width: 96, height: 5 });
    expect(logoBox({ logoWidth: null, logoHeight: null }, 24)).toEqual({ width: 72, height: 24 });
  });
  it("magic bytes and admin upload checks (type, 200 KB, pixel size)", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffImageType(png)).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(webp)).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns"))).toBeNull();
    expect(logoProblem({ type: "image/png", size: 10_000, head: png, width: 240, height: 80 })).toBeNull();
    expect(logoProblem({ type: "image/svg+xml", size: 100 })).toMatch(/PNG, JPEG or WebP/);
    expect(logoProblem({ type: "image/png", size: 100, head: new TextEncoder().encode("<svg xmlns=") })).toMatch(/not a real/);
    expect(logoProblem({ type: "image/png", size: 204_801, head: png })).toMatch(/200 KB/);
    expect(logoProblem({ type: "image/png", size: 204_800, head: png })).toBeNull();
    expect(logoProblem({ type: "image/png", size: 100, head: png, width: 10, height: 80 })).toMatch(/16 and 2000/);
  });
});

describe("admin partner form", () => {
  const form = (o: Partial<PartnerForm> = {}): PartnerForm => ({ name: "1xBet", slug: "", affiliateUrl: "https://refpa.example.com/L?tag=1", promoCode: "SSB", bonusHeadline: "", bonusTerms: "", paymentMethods: "MTN MoMo, Visa, MTN MoMo", countries: ["GH"], placements: ["footer", "tip_line"], weight: 10, active: true, startsAt: "", endsAt: "", ...o });
  it("accepts a valid form and builds the API body", () => {
    expect(partnerFormProblems(form())).toEqual({});
    expect(partnerBody(form({ startsAt: "2027-01-01T00:00" }))).toMatchObject({ name: "1xBet", promoCode: "SSB", bonusHeadline: null, paymentMethods: ["MTN MoMo", "Visa"], placements: ["tip_line", "footer"], weight: 10, startsAt: "2027-01-01T00:00:00.000Z", endsAt: null });
    expect(partnerBody(form())).not.toHaveProperty("slug");
  });
  it("mirrors the API rules", () => {
    expect(partnerFormProblems(form({ affiliateUrl: "http://x.example" }))).toHaveProperty("affiliateUrl");
    expect(partnerFormProblems(form({ affiliateUrl: "javascript:alert(1)" }))).toHaveProperty("affiliateUrl");
    expect(partnerFormProblems(form({ affiliateUrl: "https://u:p@x.example" }))).toHaveProperty("affiliateUrl");
    expect(partnerFormProblems(form({ name: " " }))).toHaveProperty("name");
    expect(partnerFormProblems(form({ slug: "-bad" }))).toHaveProperty("slug");
    expect(partnerFormProblems(form({ promoCode: "has space" }))).toHaveProperty("promoCode");
    expect(partnerFormProblems(form({ weight: 0 }))).toHaveProperty("weight");
    expect(partnerFormProblems(form({ weight: "101" }))).toHaveProperty("weight");
    expect(partnerFormProblems(form({ startsAt: "2027-01-02T00:00", endsAt: "2027-01-01T00:00" }))).toHaveProperty("endsAt");
  });
  it("countries from names or codes", () => {
    expect(parseCountries("gh, Nigeria; KE, gh, Narnia")).toEqual({ codes: ["GH", "NG", "KE"], unknown: ["Narnia"] });
    expect(parseCountries("Ivory Coast, cote d'ivoire, UK, usa, DRC, Brazil, Japan")).toEqual({ codes: ["CI", "GB", "US", "CD", "BR", "JP"], unknown: [] });
  });
  it("status, stats window, CTR and reorder helpers", () => {
    const now = Date.parse("2027-01-10T12:00:00Z");
    expect(partnerStatus({ active: false, startsAt: null, endsAt: null }, now)).toBe("off");
    expect(partnerStatus({ active: true, startsAt: "2027-02-01T00:00:00Z", endsAt: null }, now)).toBe("scheduled");
    expect(partnerStatus({ active: true, startsAt: null, endsAt: "2027-01-01T00:00:00Z" }, now)).toBe("ended");
    expect(partnerStatus({ active: true, startsAt: null, endsAt: null }, now)).toBe("live");
    expect(statsRange(7, new Date(now))).toEqual({ from: "2027-01-04", to: "2027-01-10" });
    expect(statsRange(30, new Date(now))).toEqual({ from: "2026-12-12", to: "2027-01-10" });
    expect(formatCtr(0.0375)).toBe("3.8%");
    expect(formatCtr(0)).toBe("0.0%");
    expect(moveId(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveId(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });
});

describe("SSR country header", () => {
  it("forwards cf-ipcountry as X-SSR-Client-Country only on the server with the secret", () => {
    const secret = "s".repeat(40);
    expect(buildSsrHeaders({ isServer: true, secret, headers: { "cf-ipcountry": "gh" } })).toMatchObject({ "X-SSR-Client-Country": "GH" });
    expect(buildSsrHeaders({ isServer: false, secret, headers: { "cf-ipcountry": "GH" } })).toEqual({});
    expect(clientCountryFrom({ "cf-ipcountry": "T1" })).toBe("T1");
    expect(clientCountryFrom({ "cf-ipcountry": "<x>" })).toBe("");
    expect(clientCountryFrom({})).toBe("");
  });
  it("/bookmakers is cached per country and listed in the sitemap", () => {
    expect(read("nuxt.config.ts")).toMatch(/"\/bookmakers": \{ cache: \{ swr: true, maxAge: 60, varies: \["cf-ipcountry"\] \} \}/);
    expect(read("app/utils/sitemap.ts")).toMatch(/loc: "\/bookmakers"/);
  });
});

describe("bet lines only before kickoff", () => {
  const NOW = Date.parse("2026-12-28T15:00:00Z");
  const tip = (o: Record<string, unknown> = {}) => ({ status: "pending", kickoffTime: "2026-12-28T16:00:00Z", pick: "Home win", ...o });
  it("a pending tip qualifies only while kickoff is still in the future", () => {
    expect(isBeforeKickoff(tip(), NOW)).toBe(true);
    expect(isBeforeKickoff(tip({ kickoffTime: "2026-12-28T15:00:00Z" }), NOW)).toBe(false); // kickoff now = Live in the fixture row
    expect(isBeforeKickoff(tip({ kickoffTime: "2026-12-28T14:00:00Z" }), NOW)).toBe(false); // started, not settled
    for (const status of ["won", "lost", "void"]) expect(isBeforeKickoff(tip({ status }), NOW)).toBe(false);
    expect(isBeforeKickoff(tip({ kickoffTime: "not a date" }), NOW)).toBe(false);
  });
  it("nothing before mount (now unknown), so SSR and cached pages never show a stale line", () => {
    expect(isBeforeKickoff(tip(), null)).toBe(false);
    expect(listHasBetLine([tip()], null)).toBe(false);
  });
  it("a list needs at least one unlocked tip before kickoff", () => {
    const live = tip({ kickoffTime: "2026-12-28T14:30:00Z" });
    expect(listHasBetLine([live, tip({ status: "won" })], NOW)).toBe(false);
    expect(listHasBetLine([live, tip()], NOW)).toBe(true);
    expect(listHasBetLine([tip({ pick: "" })], NOW)).toBe(false); // locked VIP teaser
    expect(listHasBetLine([], NOW)).toBe(false);
  });
  it("the tip page and lists use these rules with a mounted, minute-refreshed now", () => {
    const line = read("app/components/promo/TipBetLine.vue");
    expect(line).toMatch(/isBeforeKickoff\(/);
    expect(line).toMatch(/v-if="open && items\.length"/);
    expect(read("app/pages/tips/[id].vue")).toMatch(/<PromoTipBetLine[^>]*:kickoff-time="tip\.kickoffTime"/);
    const list = read("app/components/tips/FixtureList.vue");
    expect(list).toMatch(/listHasBetLine\(props\.tips, now\.value\)/);
    expect(list).toMatch(/<PromoListBetLine v-if="betAt && hasOpen"/);
    for (const src of [line, list]) expect(src).toMatch(/setInterval\(\(\) => \(now\.value = Date\.now\(\)\), 60_000\)/);
  });
});

describe("promo markup rules", () => {
  const files = ["TipBetLine", "OfferStrip", "FooterPartners", "SponsoredRow", "ListBetLine", "BookmakerRow"].map((f) => read(`app/components/promo/${f}.vue`));
  const withAffiliateLinks = [...files.filter((_, i) => i !== 2), read("app/components/promo/SlipRow.vue"), read("app/pages/bookmakers/reward.vue")];
  it("every affiliate link is sponsored, nofollow, noopener, new tab", () => {
    for (const src of withAffiliateLinks) {
      const links = src.match(/<a [^>]*>/g) ?? [];
      expect(links.length).toBeGreaterThan(0);
      for (const a of links) { expect(a).toMatch(/rel="sponsored nofollow noopener"/); expect(a).toMatch(/target="_blank"/); }
    }
  });
  it("footer logos link to the bookmakers page, not straight to a bookmaker", () => {
    expect(files[2]).not.toMatch(/<a |promo\.href/);
    expect(files[2]).toMatch(/<NuxtLink to="\/bookmakers" class="partner-logo/);
  });
  it("units carry the Sponsored/Ad label line", () => {
    for (const src of files.slice(0, 5)) expect(src).toMatch(/<PromoMeta label="(Sponsored|Ad)"/);
    expect(files[3]).toMatch(/fx-time[^\n]*>Ad</);
    expect(read("app/components/promo/PromoMeta.vue")).toMatch(/to="\/responsible-gambling"[^>]*>18\+ · T&amp;Cs apply · Play responsibly/);
  });
  it("tips lists carry one bet line under the list, never a link per row", () => {
    expect(read("app/components/tips/FixtureRow.vue")).not.toMatch(/sponsored|betAt|PromoItem/i);
    const list = read("app/components/tips/FixtureList.vue");
    expect(list.match(/<PromoListBetLine/g)).toHaveLength(1);
    expect(list.slice(list.indexOf("<PromoListBetLine") - 200, list.indexOf("<PromoListBetLine"))).toMatch(/<\/section>/); // after the day sections, not inside a row loop
    expect(read("app/components/promo/ListBetLine.vue")).toMatch(/Bet these tips at/);
  });
  it("the partner name is always shown as text beside the logo", () => {
    const logo = read("app/components/promo/PartnerLogo.vue");
    expect(logo).toMatch(/\{\{ item\.name \}\}/);
    expect(logo).not.toMatch(/v-else[^>]*>\{\{ item\.name/); // not only as a fallback when there is no logo
  });
  it("no placeholder copy", () => {
    for (const src of files) expect(src).not.toMatch(/your ad here|advertise here|placeholder/i);
  });
});

describe("country list", () => {
  it("covers every ISO country once, with a readable name", () => {
    const codes = COUNTRIES.map((c) => c[0]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(249);
    for (const c of ["GH", "NG", "KE", "ZA", "EG", "IN", "PK", "BD", "BR", "JP", "XK"]) expect(codes).toContain(c);
    for (const [c, n] of COUNTRIES) { expect(c).toMatch(/^[A-Z]{2}$/); expect(n).not.toMatch(/ - /); }
  });
});
