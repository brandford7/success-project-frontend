import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildSsrHeaders, clientIpFrom } from "../app/utils/ssr";

const root = path.resolve(__dirname, "..");

describe("SSR proxy headers", () => {
  it("are never built in the browser or without a secret", () => {
    expect(buildSsrHeaders({ isServer: false, secret: "s".repeat(40), headers: { "cf-connecting-ip": "1.2.3.4" } })).toEqual({});
    expect(buildSsrHeaders({ isServer: true, secret: "", headers: { "cf-connecting-ip": "1.2.3.4" } })).toEqual({});
  });
  it("send the secret and the visitor IP on the server", () => {
    expect(buildSsrHeaders({ isServer: true, secret: "s".repeat(40), headers: { "cf-connecting-ip": "41.66.1.2" } })).toEqual({ "X-SSR-Auth": "s".repeat(40), "X-SSR-Client-IP": "41.66.1.2" });
  });
  it("visitor IP: cf-connecting-ip, then the first X-Forwarded-For entry, then the socket; junk is ignored", () => {
    expect(clientIpFrom({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" })).toBe("1.1.1.1");
    expect(clientIpFrom({ "x-forwarded-for": "2.2.2.2, 10.0.0.1" })).toBe("2.2.2.2");
    expect(clientIpFrom({}, "::ffff:127.0.0.1")).toBe("127.0.0.1");
    expect(clientIpFrom({ "cf-connecting-ip": "<script>" }, "2001:db8::1")).toBe("2001:db8::1");
    expect(clientIpFrom({})).toBe("");
  });
});

describe("the SSR secret stays out of client output", () => {
  const config = fs.readFileSync(path.join(root, "nuxt.config.ts"), "utf8");
  it("is private runtime config (not under public) with no baked-in value", () => {
    const pub = config.slice(config.indexOf("public: {"), config.indexOf("}", config.indexOf("public: {")));
    expect(pub).not.toMatch(/ssrProxySecret|SSR_PROXY/i);
    expect(config).toMatch(/ssrProxySecret: ""/);
    expect(config).not.toMatch(/NUXT_PUBLIC_SSR/);
  });
  it("the header code is not in the browser bundle (checked when a build exists)", () => {
    const dir = path.join(root, ".output", "public", "_nuxt");
    if (!fs.existsSync(dir)) return;
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
    const leaks = files.filter((f) => /X-SSR-Auth|ssrProxySecret/.test(fs.readFileSync(path.join(dir, f), "utf8")));
    expect(leaks).toEqual([]);
  });
});
