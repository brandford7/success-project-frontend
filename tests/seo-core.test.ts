import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { tipPath, tipSlug, tipIdFromSlug, slugify, matchTeams } from "../app/utils/tipUrl";
import { tipTitle, lockedTipTitle, tipDescription, lockedTipDescription, organizationLd, tipBreadcrumbLd, sportsEventLd, ldJson, seoDate } from "../app/utils/seo";
import { sitemapEntries, sitemapXml, leagueSlug, MARKET_HUBS, SITEMAP_TIP_CAP } from "../app/utils/sitemap";
import { trailingSlashTarget } from "../app/utils/trailingSlash";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const ID = "0b6e1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";
const SITE = "https://successsecretbet.com";
const tip = {
  id: ID,
  match: "Arsenal vs Chelsea",
  league: "Premier League",
  kickoffTime: "2026-12-28T20:00:00.000Z",
  pick: "Home win",
  category: "Full Time",
  odds: "1.85",
  status: "pending",
  isVip: false,
  updatedAt: "2026-12-27T10:00:00.000Z",
};

describe("tipPath / slugs", () => {
  it("builds /tips/<home>-vs-<away>-<yyyy-mm-dd>-<uuid>", () => {
    expect(tipPath(tip)).toBe(`/tips/arsenal-vs-chelsea-2026-12-28-${ID}`);
  });
  it("normalises separators, accents, symbols and case", () => {
    expect(tipSlug({ id: ID, match: "Atlético Madrid v Brighton & Hove Albion", kickoffTime: "2026-01-05T23:30:00Z" })).toBe(
      `atletico-madrid-vs-brighton-and-hove-albion-2026-01-05-${ID}`,
    );
    expect(tipSlug({ id: ID, match: "Paris SG - Lens", kickoffTime: "2026-03-01T12:00:00Z" })).toBe(`paris-sg-vs-lens-2026-03-01-${ID}`);
    expect(slugify("  St. Pauli (U23) ")).toBe("st-pauli-u23");
  });
  it("uses the UTC calendar date", () => {
    expect(tipSlug({ id: ID, match: "A vs B", kickoffTime: "2026-12-28T23:59:00-02:00" })).toBe(`a-vs-b-2026-12-29-${ID}`);
  });
  it("degrades gracefully without teams or date", () => {
    expect(tipPath({ id: ID, match: "Weekend special", kickoffTime: null })).toBe(`/tips/weekend-special-${ID}`);
    expect(tipPath({ id: ID })).toBe(`/tips/${ID}`);
    expect(tipPath({ id: ID, match: "A vs B", kickoffTime: "nope" })).toBe(`/tips/a-vs-b-${ID}`);
  });
  it("reads the uuid from the end of any spelling, old or new", () => {
    expect(tipIdFromSlug(ID)).toBe(ID);
    expect(tipIdFromSlug(`arsenal-vs-chelsea-2026-12-28-${ID}`)).toBe(ID);
    expect(tipIdFromSlug(`old-team-names-2025-01-01-${ID.toUpperCase()}`)).toBe(ID);
    expect(tipIdFromSlug("does-not-exist")).toBeNull();
    expect(tipIdFromSlug(`${ID}-trailing`)).toBeNull();
    expect(tipIdFromSlug("")).toBeNull();
  });
  it("names without Latin letters fall back to date + uuid", () => {
    expect(tipSlug({ id: ID, match: "東京 vs 大阪", kickoffTime: "2026-12-28T00:00:00Z" })).toBe(`2026-12-28-${ID}`);
  });
    it("splits teams", () => {
    expect(matchTeams("Arsenal vs. Chelsea")).toEqual(["Arsenal", "Chelsea"]);
    expect(matchTeams("Arsenal")).toBeNull();
  });
  it("only ever produces URL-safe slugs (no redirect loops through encoding)", () => {
    for (const m of ["Ñublense vs São Paulo", "FC Köln vs 1. FSV Mainz 05", "東京 vs 大阪", "A/B vs C?D#E"]) {
      expect(tipSlug({ id: ID, match: m, kickoffTime: "2026-12-28T00:00:00Z" })).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe("tip page redirects and metadata wiring", () => {
  const page = read("app/pages/tips/[id].vue");
  it("301s any non-canonical spelling to tipPath on the server", () => {
    expect(page).toContain("tipIdFromSlug(param)");
    expect(page).toMatch(/param !== tipSlug\(canonicalOf\)/);
    expect(page).toMatch(/navigateTo\(\{ path: tipPath\(canonicalOf\)[^)]*\}, \{ redirectCode: 301, replace: true \}\)/);
  });
  it("a bare uuid is never canonical once the tip is known", () => {
    expect(tipSlug(tip)).not.toBe(ID);
    expect(tipSlug(tip)).not.toBe(`chelsea-vs-arsenal-2026-12-28-${ID}`);
  });
  it("locked VIP pages are noindex (meta and header) and the h1 is visible", () => {
    expect(page).toContain('setResponseHeader(ev, "X-Robots-Tag", "noindex, follow")');
    expect(page).toMatch(/locked\.value \|\| tip\.value\?\.isVip \? "noindex, follow"/);
    expect(page).not.toMatch(/<h1 class="sr-only"/);
  });
  it("every link to a tip goes through tipPath", () => {
    expect(read("app/components/tips/FixtureRow.vue")).toContain("tipPath(props.tip)");
    expect(read("app/pages/predictions.vue")).toContain("tipPath(p.tip)");
  });
});

describe("titles and descriptions", () => {
  it("free tip title: match, date with year, league", () => {
    expect(tipTitle(tip)).toBe("Arsenal vs Chelsea prediction, 28 Dec 2026 · Premier League");
    expect(tipTitle(tip, "Full time result")).toBe("Arsenal vs Chelsea prediction, 28 Dec 2026 · Full time result · Premier League");
    expect(tipTitle({ ...tip, match: "Arsenal v Chelsea" })).toContain("Arsenal vs Chelsea prediction");
  });
  it("two meetings of the same teams get different titles", () => {
    expect(tipTitle(tip)).not.toBe(tipTitle({ ...tip, kickoffTime: "2027-04-11T14:00:00Z" }));
  });
  it("free description carries the pick and odds; settled says the result", () => {
    expect(tipDescription(tip, "Home win")).toBe(
      "Our pick for Arsenal vs Chelsea (Premier League, Mon 28 Dec 2026): Home win at 1.85. Reasoning, kickoff time and the result once settled. 18+.",
    );
    const won = tipDescription({ ...tip, status: "won", homeScore: 2, awayScore: 1 });
    expect(won).toContain("The tip won (2-1)");
  });
  it("VIP: neutral title and description, never the pick", () => {
    expect(lockedTipTitle(tip)).toBe("VIP tip: Arsenal vs Chelsea, 28 Dec 2026");
    expect(lockedTipTitle(null)).toBe("VIP tip");
    expect(tipDescription({ ...tip, isVip: true })).not.toMatch(/Home win|1\.85/);
    expect(lockedTipDescription(tip)).not.toMatch(/Home win|1\.85/);
    expect(lockedTipDescription(null)).toBe("A VIP football tip for members.");
  });
  it("dates are UTC with the year", () => {
    expect(seoDate("2026-12-31T23:30:00Z")).toBe("31 Dec 2026");
  });
});

describe("JSON-LD", () => {
  it("Organization with the alternate spellings and logo, no empty sameAs", () => {
    const o = organizationLd(SITE + "/");
    expect(o).toMatchObject({ "@type": "Organization", name: "Success Secrets Bet", alternateName: ["Success Secret Bet", "successsecretbet"], url: `${SITE}/`, logo: `${SITE}/android-chrome-512x512.png` });
    expect(o).not.toHaveProperty("sameAs");
    expect(organizationLd(SITE, ["https://t.me/x", "javascript:x"]).sameAs).toEqual(["https://t.me/x"]);
  });
  it("BreadcrumbList Home > Tips > League > Match", () => {
    const b = tipBreadcrumbLd(SITE, tip);
    expect(b.itemListElement.map((x) => x.name)).toEqual(["Home", "Tips", "Premier League", "Arsenal vs Chelsea"]);
    expect(b.itemListElement[2]!.item).toBe(`${SITE}/tips/league/premier-league`);
    expect(b.itemListElement[3]!.item).toBe(`${SITE}${tipPath(tip)}`);
  });
  it("SportsEvent has teams and UTC start, no offers, odds or ratings", () => {
    const e = sportsEventLd(SITE, tip);
    expect(e).toMatchObject({ "@type": "SportsEvent", startDate: "2026-12-28T20:00:00.000Z", homeTeam: { "@type": "SportsTeam", name: "Arsenal" }, awayTeam: { name: "Chelsea" } });
    expect(e).not.toHaveProperty("location");
    const s = JSON.stringify(e);
    for (const bad of ["offers", "aggregateRating", "review", "Product", "1.85", "Home win"]) expect(s).not.toContain(bad);
  });
  it("no Review, AggregateRating or Product anywhere in the app source", () => {
    const files = ["app/app.vue", "app/pages/index.vue", "app/pages/tips/[id].vue", "app/utils/seo.ts"];
    for (const f of files) expect(read(f)).not.toMatch(/"@type":\s*"(Review|AggregateRating|Product)"/);
  });
  it("ldJson cannot close the script element", () => {
    expect(ldJson({ name: "</script><script>x" })).not.toContain("</script>");
  });
  it("Organization is on every page (app.vue)", () => {
    expect(read("app/app.vue")).toContain("organizationLd(");
  });
});

describe("sitemap", () => {
  const vip = { ...tip, id: "11111111-2222-4333-8444-555555555555", isVip: true, match: "Secret vs Hidden" };
  const result = { ...tip, id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", match: "Liverpool vs Everton", league: "Premier League", status: "won", kickoffTime: "2026-12-26T15:00:00Z", updatedAt: "2026-12-26T18:00:00Z" };
  const entries = sitemapEntries({ upcoming: [tip, vip], results: [result, tip], leagues: ["Premier League", "Ghana Premier League", "premier league"], now: new Date("2026-12-28T12:00:00Z") });
  const locs = entries.map((e) => e.loc);
  it("lists hubs, static pages and free tip pages", () => {
    for (const p of ["/", "/tips", "/tips/today", "/results", "/leaderboard", "/vip/pricing", "/bookmakers", "/terms", "/privacy", "/responsible-gambling"]) expect(locs).toContain(p);
    expect(locs).toContain("/tips/league/premier-league");
    expect(locs).toContain("/tips/league/ghana-premier-league");
    for (const m of MARKET_HUBS) expect(locs).toContain(`/tips/market/${m}`);
    expect(locs).toContain(tipPath(tip));
    expect(locs).toContain(tipPath(result));
  });
  it("never lists VIP tips, and lists each URL once", () => {
    expect(locs.some((l) => l.includes(vip.id))).toBe(false);
    expect(new Set(locs).size).toBe(locs.length);
  });
  it("every entry has a lastmod; tips use updatedAt", () => {
    for (const e of entries) expect(e.lastmod).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(entries.find((e) => e.loc === tipPath(result))!.lastmod).toBe("2026-12-26T18:00:00.000Z");
    expect(entries.find((e) => e.loc === "/")!.lastmod).toBe("2026-12-27T10:00:00.000Z");
  });
  it("caps tip URLs", () => {
    const many = Array.from({ length: SITEMAP_TIP_CAP + 50 }, (_, i) => ({ ...tip, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));
    const n = sitemapEntries({ upcoming: many, results: [], leagues: [] }).filter((e) => /\/tips\/arsenal/.test(e.loc)).length;
    expect(n).toBe(SITEMAP_TIP_CAP);
  });
  it("renders escaped XML with absolute URLs and no changefreq/priority", () => {
    const xml = sitemapXml(SITE + "/", [{ loc: "/a&b", lastmod: "2026-12-28T00:00:00.000Z" }]);
    expect(xml).toContain(`<loc>${SITE}/a&amp;b</loc><lastmod>2026-12-28T00:00:00.000Z</lastmod>`);
    expect(xml).not.toMatch(/changefreq|priority/);
  });
  it("league slug is the lowercase hyphenated name", () => {
    expect(leagueSlug("UEFA Champions League")).toBe("uefa-champions-league");
  });
});

describe("trailing slash", () => {
  it("301 targets drop the slash and keep the query", () => {
    expect(trailingSlashTarget("/tips/")).toBe("/tips");
    expect(trailingSlashTarget("/tips/league/premier-league/?x=1")).toBe("/tips/league/premier-league?x=1");
    expect(trailingSlashTarget("/tips///")).toBe("/tips");
  });
  it("leaves canonical URLs and the root alone", () => {
    expect(trailingSlashTarget("/")).toBeNull();
    expect(trailingSlashTarget("/?a=b/")).toBeNull();
    expect(trailingSlashTarget("/tips")).toBeNull();
    expect(trailingSlashTarget("/tips?next=/x/")).toBeNull();
  });
  it("can never redirect off-site", () => {
    expect(trailingSlashTarget("//evil.example/")).toBe("/evil.example");
    expect(trailingSlashTarget("///evil.example/path/")).toBe("/evil.example/path");
    expect(trailingSlashTarget("/\\evil.example/")).toBe("/evil.example");
    expect(trailingSlashTarget("\\/\\evil.example/")).toBe("/evil.example");
  });
  it("is wired as a Nitro server middleware with a 301", () => {
    expect(read("app/server/middleware/trailing-slash.ts")).toMatch(/sendRedirect\(event, target, 301\)/);
  });
});

describe("private pages and robots", () => {
  const cfg = read("nuxt.config.ts");
  it("private routes send X-Robots-Tag noindex, nofollow", () => {
    expect(cfg).toMatch(/const PRIVATE = \{[^}]*"X-Robots-Tag": "noindex, nofollow"/);
    for (const r of ["/dashboard", "/profile", "/predictions", "/achievements", "/tips/vip", "/admin/**", "/vip/callback", "/vip/success"]) {
      expect(cfg).toMatch(new RegExp(`"${r.replace(/\*/g, "\\*")}": \\{ ssr: false, headers: PRIVATE \\}`));
    }
    for (const r of ["/auth/**", "/go/**", "/promo/**"]) expect(cfg).toMatch(new RegExp(`"${r.replace(/\*/g, "\\*")}": \\{ headers: NOINDEX \\}`));
  });
  it("robots.txt blocks /tips/vip exactly (not tip slugs that start with vip)", () => {
    const robots = read("app/server/routes/robots.txt.ts");
    expect(robots).toContain("Disallow: /tips/vip$\\n");
  });
  it("default title is the brand alone", () => {
    expect(cfg).toMatch(/title: "Success Secrets Bet",/);
  });
});

describe("home renders record and upcoming tips on the server", () => {
  it("no server:false on the record or upcoming tips", () => {
    expect(read("app/composables/useTrackRecord.ts")).not.toMatch(/server:\s*false/);
    const home = read("app/pages/index.vue");
    expect(home).toMatch(/useAsyncData\("home-upcoming", [^\n]*\{ lazy: true \}\)/);
  });
});
