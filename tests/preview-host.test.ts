import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isPlatformHost, realSiteOrigin, previewHostAction } from "../app/utils/previewHost";

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");
const PROD = "https://successsecretbet.com";
const STAGING = "https://staging.success-project-frontend.pages.dev";

describe("preview hosts", () => {
  it("recognises Cloudflare platform addresses only", () => {
    expect(isPlatformHost("success-project-frontend.pages.dev")).toBe(true);
    expect(isPlatformHost("staging.success-project-frontend.pages.dev:443")).toBe(true);
    expect(isPlatformHost("ab12cd.success-project-frontend.pages.dev")).toBe(true);
    expect(isPlatformHost("app.someone.workers.dev")).toBe(true);
    expect(isPlatformHost("successsecretbet.com")).toBe(false);
    expect(isPlatformHost("pages.dev.example.com")).toBe(false);
    expect(isPlatformHost("localhost:3000")).toBe(false);
    expect(isPlatformHost(undefined)).toBe(false);
  });

  it("only treats an https, non-platform, non-local siteUrl as the real site", () => {
    expect(realSiteOrigin(PROD)).toBe(PROD);
    expect(realSiteOrigin(STAGING)).toBeNull();
    expect(realSiteOrigin("http://localhost:3000")).toBeNull();
    expect(realSiteOrigin("")).toBeNull();
  });

  it("does nothing on the real domain or locally", () => {
    expect(previewHostAction("successsecretbet.com", "/tips", "GET", PROD)).toEqual({ kind: "none" });
    expect(previewHostAction("localhost:3000", "/tips", "GET", "http://localhost:3000")).toEqual({ kind: "none" });
  });

  it("redirects the production build's pages.dev alias to the real domain, keeping path and query", () => {
    expect(previewHostAction("success-project-frontend.pages.dev", "/tips?page=2", "GET", PROD)).toEqual({
      kind: "redirect",
      location: `${PROD}/tips?page=2`,
    });
    expect(previewHostAction("success-project-frontend.pages.dev", "/", "HEAD", PROD)).toEqual({ kind: "redirect", location: `${PROD}/` });
  });

  it("never builds an off-site redirect from the request path", () => {
    for (const url of ["//evil.example/x", "/\\evil.example", "\\\\evil.example"]) {
      const a = previewHostAction("success-project-frontend.pages.dev", url, "GET", PROD);
      expect(a.kind).toBe("redirect");
      if (a.kind === "redirect") expect(new URL(a.location).origin).toBe(PROD);
    }
  });

  it("marks preview/staging copies noindex, and non-GET requests on the alias", () => {
    expect(previewHostAction("staging.success-project-frontend.pages.dev", "/tips", "GET", STAGING)).toEqual({ kind: "noindex" });
    expect(previewHostAction("success-project-frontend.pages.dev", "/promo/views", "POST", PROD)).toEqual({ kind: "noindex" });
  });

  it("covers prerendered static pages with host-specific _headers rules and no catch-all", () => {
    const h = read("app/public/_headers");
    expect(h).toContain("https://:project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow");
    expect(h).toContain("https://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow");
    // a "/* " line would make Nitro skip its own routeRules headers
    expect(h).not.toMatch(/^\/\* /m);
  });

  it("robots.txt drops the sitemap on platform hosts", () => {
    const r = read("app/server/routes/robots.txt.ts");
    expect(r).toContain("isPlatformHost(getRequestHost(event, { xForwardedHost: false }))");
  });
});
