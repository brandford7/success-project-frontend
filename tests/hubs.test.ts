import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  MARKET_INFO, MARKET_KEYS, isMarketKey, marketOfTip, findLeagueBySlug, leagueHubPath, marketHubPath, leagueIntro,
  leagueHubMeta, TODAY_META, RESULTS_META, LEAGUES_META, hubBreadcrumbLd, recordFromFacets, tallyLine, winRateCell, pageParam,
} from "../app/utils/hubs";
import { MARKET_HUBS, leagueSlug } from "../app/utils/sitemap";

const LEAGUES = [
  { name: "Premier League", count: 5 },
  { name: "Ghana Premier League", country: "Ghana", count: 2 },
  { name: "Ligue 1", count: 1 },
  { name: "Süper Lig", count: 1 },
  { name: "Brighton & Hove League", count: 1 },
];

describe("league slugs", () => {
  it("are lowercase and hyphenated, the same as the sitemap", () => {
    expect(leagueHubPath("Premier League")).toBe("/tips/league/premier-league");
    expect(leagueHubPath("Ghana Premier League")).toBe("/tips/league/ghana-premier-league");
    expect(leagueHubPath("Süper Lig")).toBe("/tips/league/super-lig");
    expect(leagueHubPath("Premier League")).toBe(`/tips/league/${leagueSlug("Premier League")}`);
  });

  it("match a facets league exactly (no partial matches), case-insensitively", () => {
    expect(findLeagueBySlug("premier-league", LEAGUES)?.name).toBe("Premier League");
    expect(findLeagueBySlug("PREMIER-LEAGUE", LEAGUES)?.name).toBe("Premier League");
    expect(findLeagueBySlug("ghana-premier-league", LEAGUES)?.country).toBe("Ghana");
    expect(findLeagueBySlug("ligue-1", LEAGUES)?.name).toBe("Ligue 1");
    expect(findLeagueBySlug("super-lig", LEAGUES)?.name).toBe("Süper Lig");
    expect(findLeagueBySlug("brighton-and-hove-league", LEAGUES)?.name).toBe("Brighton & Hove League");
  });

  it("unknown, partial or malformed slugs are a 404 (null)", () => {
    expect(findLeagueBySlug("premier", LEAGUES)).toBeNull();
    expect(findLeagueBySlug("la-liga", LEAGUES)).toBeNull();
    expect(findLeagueBySlug("", LEAGUES)).toBeNull();
    expect(findLeagueBySlug("premier league", LEAGUES)).toBeNull();
    expect(findLeagueBySlug("../admin", LEAGUES)).toBeNull();
  });
});

describe("market keys", () => {
  it("are exactly the sitemap's (and the API's) market hubs", () => {
    expect([...MARKET_KEYS].sort()).toEqual([...MARKET_HUBS].sort());
    for (const k of MARKET_HUBS) expect(MARKET_INFO[k].key).toBe(k);
    expect(isMarketKey("btts")).toBe(true);
    expect(isMarketKey("over-1-5")).toBe(false);
    expect(isMarketKey(undefined)).toBe(false);
    expect(marketHubPath("over-2-5")).toBe("/tips/market/over-2-5");
  });

  it("map canonical tips to their hub, like the API filter", () => {
    expect(marketOfTip({ category: "BTTS", pick: "Both teams to score: Yes" })).toBe("btts");
    expect(marketOfTip({ category: "BTTS", pick: "Both teams to score: No" })).toBe("btts");
    expect(marketOfTip({ category: "Full Time Goals", pick: "Over 2.5" })).toBe("over-2-5");
    expect(marketOfTip({ category: "full time goals", pick: "under 2.5" })).toBe("under-2-5");
    expect(marketOfTip({ category: "Full Time", pick: "Home win" })).toBe("home-win");
    expect(marketOfTip({ category: "Full Time", pick: "Away win" })).toBe("away-win");
    expect(marketOfTip({ category: "Full Time", pick: "Draw" })).toBe("draw");
    expect(marketOfTip({ category: "Correct Score", pick: "2-1" })).toBe("correct-score");
    expect(marketOfTip({ category: "Full Time Goals", pick: "Over 1.5" })).toBeNull();
    expect(marketOfTip({ category: "1st Half", pick: "Home win" })).toBeNull();
    expect(marketOfTip({ category: "", pick: "" })).toBeNull();
  });
});

describe("page meta", () => {
  const BANNED = /\b(sure|guarantee[ds]?|100%|fixed|risk[- ]free|can'?t lose)\b/i;
  const metas = [
    TODAY_META, RESULTS_META, LEAGUES_META,
    ...MARKET_KEYS.map((k) => MARKET_INFO[k]),
    ...["Premier League", "Ghana Premier League", "Serie A"].map(leagueHubMeta),
  ];

  it("titles are unique, descriptive and short enough for results pages", () => {
    const titles = metas.map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeGreaterThan(10);
    // fixed pages stay within ~60 characters including the " | Success Secrets Bet" suffix the app adds
    for (const m of [TODAY_META, RESULTS_META, LEAGUES_META, ...MARKET_KEYS.map((k) => MARKET_INFO[k])]) expect(`${m.title} | Success Secrets Bet`.length).toBeLessThanOrEqual(60);
  });

  it("descriptions are unique and 70-170 characters", () => {
    const d = metas.map((m) => m.description);
    expect(new Set(d).size).toBe(d.length);
    for (const s of d) { expect(s.length).toBeGreaterThanOrEqual(70); expect(s.length).toBeLessThanOrEqual(170); }
  });

  it("copy is honest and global: no sure-win claims, no single-country framing on global pages", () => {
    const copy = [...metas.flatMap((m) => [m.title, m.description, m.h1]), ...MARKET_KEYS.map((k) => MARKET_INFO[k].intro), leagueIntro("Premier League"), leagueIntro("Some Cup")];
    for (const c of copy) expect(c).not.toMatch(BANNED);
    for (const m of [TODAY_META, RESULTS_META, LEAGUES_META, ...MARKET_KEYS.map((k) => MARKET_INFO[k])]) expect(`${m.title} ${m.description}`).not.toMatch(/Ghana|Nigeria|Kenya|India|GHS|MoMo/);
  });

  it("h1s carry the target phrase", () => {
    expect(TODAY_META.h1).toBe("Football predictions today");
    expect(RESULTS_META.h1).toBe("Tips results and track record");
    expect(leagueHubMeta("La Liga").h1).toBe("La Liga predictions and tips");
    expect(MARKET_INFO.btts.h1).toBe("BTTS tips");
    expect(MARKET_INFO["over-2-5"].h1).toBe("Over 2.5 goals tips");
  });

  it("intros are 2-4 sentences; unknown leagues get a neutral fallback", () => {
    const sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean).length;
    for (const k of MARKET_KEYS) { const n = sentences(MARKET_INFO[k].intro); expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(4); }
    expect(leagueIntro("Premier League")).toMatch(/England/);
    expect(leagueIntro("Some Cup")).toMatch(/Some Cup/);
    expect(sentences(leagueIntro("Some Cup"))).toBe(2);
  });

  it("every landing page renders one visible h1 (HubsHeader), sets its own meta and breadcrumb JSON-LD", () => {
    const pages = ["pages/tips/today.vue", "pages/results.vue", "pages/tips/leagues.vue", "pages/tips/league/[slug].vue", "pages/tips/market/[market].vue"];
    for (const p of pages) {
      const src = readFileSync(fileURLToPath(new URL(`../app/${p}`, import.meta.url)), "utf8");
      expect(src, p).toMatch(/useSeoMeta\(\{ title:/);
      expect(src, p).toMatch(/hubBreadcrumbLd\(/);
      expect((src.match(/<HubsHeader /g) ?? []).length, p).toBe(1);
      expect(src, p).not.toMatch(/<h1/);
      // the owner's results disclaimer is a denial, not a promise ("Past results don't guarantee future results."),
      // so that one exact sentence is the only exception; any other use of these words still fails
      expect(src.replace("Past results don't guarantee future results.", ""), p).not.toMatch(BANNED);
    }
    const league = readFileSync(fileURLToPath(new URL("../app/pages/tips/league/[slug].vue", import.meta.url)), "utf8");
    expect(league).toMatch(/statusCode: 404/);
    const market = readFileSync(fileURLToPath(new URL("../app/pages/tips/market/[market].vue", import.meta.url)), "utf8");
    expect(market).toMatch(/statusCode: 404/);
  });
});

describe("breadcrumb JSON-LD", () => {
  it("starts at Home and uses absolute URLs without double slashes", () => {
    const ld = hubBreadcrumbLd("https://successsecretbet.com/", [{ name: "Tips", path: "/tips" }, { name: "Premier League", path: "/tips/league/premier-league" }]);
    expect(ld["@type"]).toBe("BreadcrumbList");
    expect(ld.itemListElement.map((x) => x.item)).toEqual(["https://successsecretbet.com/", "https://successsecretbet.com/tips", "https://successsecretbet.com/tips/league/premier-league"]);
    expect(ld.itemListElement.map((x) => x.position)).toEqual([1, 2, 3]);
  });
});

describe("record from facets", () => {
  const won = { leagues: [{ name: "Premier League", count: 20 }, { name: "Serie A", count: 2 }], markets: [{ market: "btts", count: 12 }, { market: "draw", count: 0 }] };
  const lost = { leagues: [{ name: "premier league", count: 9 }, { name: "La Liga", count: 3 }], markets: [{ market: "btts", count: 5 }] };
  const voided = { leagues: [{ name: "Premier League", count: 1 }], markets: [] };

  it("totals, per league (case-insensitive) and per market", () => {
    const r = recordFromFacets(won, lost, voided);
    expect(r.overall).toMatchObject({ won: 22, lost: 12, voided: 1, settled: 35 });
    expect(r.leagues[0]).toMatchObject({ name: "Premier League", won: 20, lost: 9, voided: 1, settled: 30 });
    expect(r.leagues.find((l) => l.name === "La Liga")).toMatchObject({ won: 0, lost: 3, settled: 3 });
    expect(r.markets?.find((m) => m.market === "btts")).toMatchObject({ won: 12, lost: 5, voided: 0, settled: 17 });
    expect(r.markets).toHaveLength(MARKET_KEYS.length);
  });

  it("an API without market facets gives no market record (not zeros)", () => {
    const r = recordFromFacets({ leagues: won.leagues }, { leagues: lost.leagues, markets: null }, { leagues: [] });
    expect(r.markets).toBeNull();
  });

  it("a win rate shows only from 30 settled tips", () => {
    const r = recordFromFacets(won, lost, voided);
    expect(tallyLine(r.overall)).toBe("22 won, 12 lost, 1 void, 63% won");
    expect(winRateCell(r.leagues[0]!)).toBe("67%");
    const small = r.leagues.find((l) => l.name === "La Liga")!;
    expect(winRateCell(small)).toBeNull();
    expect(tallyLine(small)).toBe("0 won, 3 lost, 0 void");
    expect(tallyLine({ won: 0, lost: 0, voided: 0, settled: 0, winRate: 0 })).toBe("No settled tips yet");
  });
});

describe("pageParam", () => {
  it("accepts 1..500, anything else is page 1", () => {
    expect(pageParam("3")).toBe(3);
    expect(pageParam(["2"])).toBe(2);
    for (const v of [undefined, "", "0", "-1", "1.5", "abc", "501"]) expect(pageParam(v)).toBe(1);
  });
});
