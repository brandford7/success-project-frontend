import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { siteClickPath, goQuery, safeGoLocation, goTarget, sanitizeViews, bearerFrom } from "../app/utils/promo-proxy";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const TIP = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
const SITE = "https://successsecrets.example";

describe("click URL mapping (/api/go -> same-origin /go)", () => {
  it("maps the contract's clickUrl to the site's route, keeping only p and t", () => {
    expect(siteClickPath("/api/go/1xbet?p=tip_line")).toBe("/go/1xbet?p=tip_line");
    expect(siteClickPath(`/api/go/mel-bet?p=bookmakers&t=${TIP}&x=1`)).toBe(`/go/mel-bet?p=bookmakers&t=${TIP}`);
    expect(siteClickPath("/api/go/1xbet")).toBe("/go/1xbet");
    expect(siteClickPath("/api/go/1xbet?p=nope&t=../../x")).toBe("/go/1xbet");
  });
  it("refuses anything that is not an /api/go/<slug> path", () => {
    for (const bad of ["javascript:alert(1)", "https://evil.example/api/go/x", "//evil.example/api/go/x", "/api/promotions", "/api/go/", "/api/go/UPPER", "/api/go/a/b", "/api/go/a b", "/api/go/..%2Fadmin", null, 42]) {
      expect(siteClickPath(bad)).toBe("");
    }
  });
  it("goQuery drops invalid values", () => {
    expect(goQuery("footer", TIP)).toBe(`?p=footer&t=${TIP}`);
    expect(goQuery("x", "y")).toBe("");
  });
});

describe("/go Location allow-list", () => {
  it("accepts absolute https URLs and URLs on the site's own origin", () => {
    expect(safeGoLocation("https://refpa.example.com/L?tag=1", SITE)).toBe("https://refpa.example.com/L?tag=1");
    expect(safeGoLocation(`${SITE}/bookmakers`, SITE)).toBe(`${SITE}/bookmakers`);
    expect(safeGoLocation("http://localhost:3100/bookmakers", "http://localhost:3100")).toBe("http://localhost:3100/bookmakers");
  });
  it("refuses http elsewhere, scripts, relative paths, credentials and look-alike hosts", () => {
    for (const bad of ["http://evil.example/", "javascript:alert(1)", "data:text/html,x", "/bookmakers", "//evil.example", "https://user:pw@evil.example/", "http://localhost:3100.evil.example/", "https://a.example/\\x", "", null]) {
      expect(safeGoLocation(bad as any, "http://localhost:3100")).toBeNull();
    }
  });
});

describe("/go fallback", () => {
  it("redirects to the API's Location only for a 3xx with an allowed Location", () => {
    expect(goTarget({ status: 302, location: "https://refpa.example.com/L" }, SITE)).toBe("https://refpa.example.com/L");
    expect(goTarget({ status: 302, location: `${SITE}/bookmakers` }, SITE)).toBe(`${SITE}/bookmakers`);
  });
  it("falls back to /bookmakers when the API is down, answers without a redirect, or sends no or an unsafe Location", () => {
    expect(goTarget(null, SITE)).toBe("/bookmakers");
    expect(goTarget({ status: 200, location: "https://refpa.example.com/L" }, SITE)).toBe("/bookmakers");
    expect(goTarget({ status: 500, location: null }, SITE)).toBe("/bookmakers");
    expect(goTarget({ status: 302, location: null }, SITE)).toBe("/bookmakers");
    expect(goTarget({ status: 302, location: "http://evil.example/" }, SITE)).toBe("/bookmakers");
  });
  it("the route asks the API without following its redirect, and sends no cookies", () => {
    const src = read("app/server/routes/go/[slug].get.ts");
    expect(src).toMatch(/redirect: "manual"/);
    expect(src).toMatch(/goTarget\(res, siteUrl\)/);
    expect(src).toMatch(/SLUG\.test\(slug\)/);
    expect(src).toMatch(/"cache-control", "no-store"/);
    expect(src).toMatch(/"x-robots-tag", "noindex/);
    expect(src).not.toMatch(/getCookie|headers\.cookie|Cookie:/);
  });
});

describe("proxy inputs", () => {
  it("views: at most 20 unique, well-formed items", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ partnerId: `3f2b8c1e-4d5a-4b6c-8d7e-${String(i).padStart(12, "0")}`, placement: "home" }));
    expect(sanitizeViews({ items: many })).toHaveLength(20);
    expect(sanitizeViews({ items: [{ partnerId: TIP, placement: "home" }, { partnerId: TIP, placement: "home" }, { partnerId: "x", placement: "home" }, { partnerId: TIP, placement: "nope" }] })).toEqual([{ partnerId: TIP, placement: "home" }]);
    expect(sanitizeViews(null)).toEqual([]);
  });
  it("forwards only a plain Bearer token", () => {
    expect(bearerFrom("Bearer abc.def-ghi_jkl")).toBe("Bearer abc.def-ghi_jkl");
    expect(bearerFrom("Basic dXNlcjpwYXNz")).toBe("");
    expect(bearerFrom("Bearer abc\r\nX-Evil: 1")).toBe("");
    expect(bearerFrom(undefined)).toBe("");
  });
  it("the list route never caches and forwards the visitor's trusted headers", () => {
    const src = read("app/server/routes/promo/list.get.ts");
    expect(src).toMatch(/"cache-control", "private, no-store"/);
    expect(src).toMatch(/promoUpstream\(event\)/);
    expect(read("app/server/utils/promoUpstream.ts")).toMatch(/buildSsrHeaders\(/);
  });
  it("the browser calls same-origin routes only (list, views, clicks)", () => {
    const c = read("app/composables/usePromotions.ts");
    expect(c).toMatch(/\$fetch<unknown>\("\/promo\/list"/);
    expect(c).toMatch(/const url = "\/promo\/views"/);
    expect(c).toMatch(/siteClickPath\(withTipId\(/);
  });
});
