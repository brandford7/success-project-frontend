import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  resolvePushState,
  shouldShowPushPrePrompt,
  shouldShowInstallPrompt,
  emptyMemory,
  recordVisit,
  isIosSafari,
  nextUpdateState,
  shouldReloadOnControllerChange,
  urlBase64ToUint8Array,
} from "../app/utils/pwaRules";

const PUB = path.resolve(__dirname, "../app/public");
const rulesSrc = fs.readFileSync(path.join(PUB, "sw-rules.js"), "utf8");
const swSrc = fs.readFileSync(path.join(PUB, "sw.js"), "utf8");

function loadRules() {
  const self: any = {};
  vm.runInNewContext(rulesSrc, { self, URL, Object, JSON, Date, isFinite, Promise }); // same shape as a worker scope
  return self.SWRules;
}
const R = loadRules();
const ORIGIN = "https://app.example";
const req = (o: any) => ({ method: "GET", mode: "no-cors", hasAuthorization: false, ...o });

describe("push opt-in state machine", () => {
  const base = { supported: true, serverEnabled: true as boolean | null, permission: "default" as const, isIos: false, isStandalone: false, hasSubscription: false };
  it("permission default -> ready", () => expect(resolvePushState(base)).toBe("ready"));
  it("granted + subscription -> subscribed", () => expect(resolvePushState({ ...base, permission: "granted", hasSubscription: true })).toBe("subscribed"));
  it("granted without subscription -> ready (can re-subscribe, no prompt)", () => expect(resolvePushState({ ...base, permission: "granted" })).toBe("ready"));
  it("denied -> denied (never re-prompt)", () => expect(resolvePushState({ ...base, permission: "denied" })).toBe("denied"));
  it("unsupported browser hides everything", () => expect(resolvePushState({ ...base, supported: false })).toBe("unsupported"));
  it("backend disabled hides the UI", () => expect(resolvePushState({ ...base, serverEnabled: false })).toBe("server-disabled"));
  it("iOS Safari tab (not installed) -> install guidance, even though PushManager is missing", () => expect(resolvePushState({ ...base, supported: false, isIos: true })).toBe("ios-install"));
  it("iOS installed app behaves like a normal browser", () => expect(resolvePushState({ ...base, isIos: true, isStandalone: true })).toBe("ready"));
  it("detects iOS Safari but not Chrome/in-app browsers on iOS", () => {
    const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
    expect(isIosSafari(safari)).toBe(true);
    expect(isIosSafari(safari.replace("Version/17.0", "CriOS/120") )).toBe(false);
    expect(isIosSafari("Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537.36")).toBe(false);
  });
});

describe("contextual prompts never nag", () => {
  const now = Date.now();
  it("push pre-prompt: not before a prediction, not when signed out, not within 14 days of dismissal", () => {
    const ok = { state: "ready" as const, signedIn: true, predictions: 1, dismissedAt: null, now };
    expect(shouldShowPushPrePrompt(ok)).toBe(true);
    expect(shouldShowPushPrePrompt({ ...ok, predictions: 0 })).toBe(false);
    expect(shouldShowPushPrePrompt({ ...ok, signedIn: false })).toBe(false);
    expect(shouldShowPushPrePrompt({ ...ok, dismissedAt: now - 864e5 })).toBe(false);
    expect(shouldShowPushPrePrompt({ ...ok, dismissedAt: now - 20 * 864e5 })).toBe(true);
    expect(shouldShowPushPrePrompt({ ...ok, state: "denied" })).toBe(false);
  });
  it("install prompt: not on the first visit, after the second day or first prediction, dismissal remembered", () => {
    const a = { mem: emptyMemory(), now, standalone: false, canPrompt: true, iosSafari: false, consentDecided: true };
    expect(shouldShowInstallPrompt({ ...a, mem: recordVisit(emptyMemory(), "2026-01-01") })).toBe(false);
    const two = recordVisit(recordVisit(emptyMemory(), "2026-01-01"), "2026-01-02");
    expect(shouldShowInstallPrompt({ ...a, mem: two })).toBe(true);
    expect(shouldShowInstallPrompt({ ...a, mem: { ...emptyMemory(), predictions: 1 } })).toBe(true);
    expect(shouldShowInstallPrompt({ ...a, mem: { ...two, installDismissedAt: now - 864e5 } })).toBe(false);
    expect(shouldShowInstallPrompt({ ...a, mem: two, standalone: true })).toBe(false);
    expect(shouldShowInstallPrompt({ ...a, mem: two, consentDecided: false })).toBe(false);
    expect(shouldShowInstallPrompt({ ...a, mem: two, canPrompt: false, iosSafari: false })).toBe(false);
    expect(shouldShowInstallPrompt({ ...a, mem: two, canPrompt: false, iosSafari: true })).toBe(true);
  });
  it("visits on the same day count once", () => {
    const m = recordVisit(recordVisit(emptyMemory(), "2026-01-01"), "2026-01-01");
    expect(m.days).toHaveLength(1);
  });
});

describe("update flow: never a surprise reload", () => {
  it("a waiting worker only becomes 'ready'; reload happens only after accept", () => {
    let s = nextUpdateState("idle", "waiting");
    expect(s).toBe("ready");
    expect(shouldReloadOnControllerChange(s)).toBe(false); // controllerchange while merely ready: no reload
    s = nextUpdateState(s, "accept");
    expect(s).toBe("applying");
    expect(shouldReloadOnControllerChange(s)).toBe(true);
  });
  it("accept without a waiting worker does nothing", () => expect(nextUpdateState("idle", "accept")).toBe("idle"));
});

describe("base64url key decoding", () => {
  it("decodes a VAPID-style key to bytes", () => {
    const k = urlBase64ToUint8Array("BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U");
    expect(k.length).toBe(65);
    expect(k[0]).toBe(4);
  });
});

describe("service worker: deep-link validation (no open redirects from payloads)", () => {
  it.each(["/", "/tips/abc", "/tips/vip", "/vip/pricing", "/tips?x=1"])("allows %s", (u) => expect(R.safeDeepLink(u)).toBe(u));
  it.each(["//evil.com", "https://evil.com/x", "http://evil.com", "javascript:alert(1)", "/\\evil.com", "\\\\evil.com", "tips", "", "/ok\nSet-Cookie: x", null, 5, {}, "/" + "a".repeat(3000)])("rejects %j", (u) => expect(R.safeDeepLink(u)).toBe("/"));
});

describe("service worker: push payload", () => {
  const good = { v: 1, type: "kickoff_reminder", title: "Kickoff reminder", body: "A match starts soon.", url: "/tips/1", tag: "kickoff-1", timestamp: 1790000000000 };
  it("parses the contract payload", () => expect(R.parsePushPayload(JSON.stringify(good))).toMatchObject({ title: "Kickoff reminder", url: "/tips/1", tag: "kickoff-1" }));
  it("sanitises a hostile url", () => expect(R.parsePushPayload(JSON.stringify({ ...good, url: "https://evil.example" })).url).toBe("/"));
  it("falls back to a generic notification for bad JSON, wrong version or empty body", () => {
    for (const t of ["", "not json", "{}", JSON.stringify({ ...good, v: 2 }), "null"]) {
      const p = R.parsePushPayload(t);
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.url).toBe("/");
    }
  });
  it("uses the tag for collapsing and puts only a safe path in notification data", () => {
    const o = R.notificationOptions(R.parsePushPayload(JSON.stringify(good)));
    expect(o.tag).toBe("kickoff-1");
    expect(o.data.url).toBe("/tips/1");
  });
  it("picks only same-origin windows to focus", () => {
    expect(R.pickClient([{ url: "https://evil.example/a" }, { url: ORIGIN + "/tips" }], ORIGIN).url).toBe(ORIGIN + "/tips");
    expect(R.pickClient([{ url: "https://evil.example/a" }], ORIGIN)).toBeNull();
  });
});

describe("service worker: cache-exclusion rules (security critical)", () => {
  const cls = (o: any) => R.classifyRequest(req(o), ORIGIN);
  it("caches only hashed build assets and logos", () => {
    expect(cls({ url: ORIGIN + "/_nuxt/BPH1Tlwm.js" })).toBe("asset");
    expect(cls({ url: ORIGIN + "/_nuxt/entry.abc.css" })).toBe("asset");
    expect(cls({ url: ORIGIN + "/brand/logo-40.webp" })).toBe("asset");
    expect(cls({ url: ORIGIN + "/fonts/ibm-plex-sans-latin-400-normal.woff2" })).toBe("asset");
    expect(cls({ url: ORIGIN + "/android-chrome-192x192.png" })).toBe("asset");
  });
  it("never touches API calls, even without an Authorization header", () => {
    expect(cls({ url: ORIGIN + "/api/tips" })).toBe("bypass");
    expect(cls({ url: ORIGIN + "/api/tips/123" })).toBe("bypass");
    expect(cls({ url: "https://api.example/api/tips" })).toBe("bypass"); // cross-origin
  });
  it("never caches anything that carries an Authorization header, even a static-looking path", () => {
    expect(cls({ url: ORIGIN + "/_nuxt/BPH1Tlwm.js", hasAuthorization: true })).toBe("bypass");
    expect(cls({ url: ORIGIN + "/tips/123", hasAuthorization: true, mode: "navigate" })).toBe("bypass");
  });
  it("never caches SSR payloads or build metadata", () => {
    expect(cls({ url: ORIGIN + "/tips/123/_payload.json?abc" })).toBe("bypass");
    expect(cls({ url: ORIGIN + "/_payload.json" })).toBe("bypass");
    expect(cls({ url: ORIGIN + "/_nuxt/builds/latest.json" })).toBe("bypass");
  });
  it("navigations (HTML pages, tip detail) are network-first, never stored", () => {
    expect(cls({ url: ORIGIN + "/tips/00000000-0000-4000-8000-000000000001", mode: "navigate" })).toBe("navigate");
    expect(cls({ url: ORIGIN + "/dashboard", mode: "navigate" })).toBe("navigate");
  });
  it("mutations and unknown paths are bypassed", () => {
    expect(cls({ url: ORIGIN + "/_nuxt/a.js", method: "POST" })).toBe("bypass");
    expect(cls({ url: ORIGIN + "/tips/123" })).toBe("bypass"); // a non-navigation fetch of a page/JSON
    expect(cls({ url: ORIGIN + "/profile" })).toBe("bypass");
  });
  it("private / no-store / cookie-setting / non-200 / opaque responses are not cacheable", () => {
    const res = (o: any) => ({ status: 200, type: "basic", headers: new Headers(o.h || {}), ...o });
    expect(R.isCacheableResponse(res({}))).toBe(true);
    expect(R.isCacheableResponse(res({ h: { "cache-control": "private, max-age=0" } }))).toBe(false);
    expect(R.isCacheableResponse(res({ h: { "cache-control": "no-store" } }))).toBe(false);
    expect(R.isCacheableResponse(res({ h: { "set-cookie": "a=b" } }))).toBe(false);
    expect(R.isCacheableResponse(res({ status: 404 }))).toBe(false);
    expect(R.isCacheableResponse(res({ type: "opaque" }))).toBe(false);
  });
});

describe("sw.js end to end with a fake worker scope", () => {
  function boot() {
    const handlers: Record<string, Function> = {};
    const store = new Map<string, Map<string, any>>();
    const put = vi.fn(async (c: string, r: any) => { (store.get(c) ?? store.set(c, new Map()).get(c)!).set(typeof r === "string" ? r : r.url, true); });
    const self: any = {
      location: { origin: ORIGIN },
      addEventListener: (n: string, f: Function) => (handlers[n] = f),
      skipWaiting: vi.fn(),
      registration: { showNotification: vi.fn(async () => {}) },
      clients: { matchAll: async () => [], openWindow: vi.fn(async () => {}) },
    };
    const caches = {
      open: async (name: string) => ({ put: (r: any) => put(name, r), add: async () => {}, addAll: async () => {} }),
      match: async () => undefined,
      keys: async () => [],
      delete: vi.fn(async () => true),
    };
    const fetchImpl = vi.fn(async () => ({ status: 200, type: "basic", headers: new Headers(), clone() { return this; } }));
    const importScripts = () => vm.runInContext(rulesSrc, ctx);
    const ctx: any = vm.createContext({ self, caches, fetch: fetchImpl, importScripts, URL, Request: class { url: string; constructor(u: string) { this.url = u; } }, Response, Headers, Promise, Object, JSON, Date, isFinite });
    vm.runInContext(swSrc, ctx);
    return { handlers, put, fetchImpl, self, caches };
  }
  const fetchEvent = (url: string, o: any = {}) => {
    const headers = new Headers(o.headers || {});
    const e: any = { request: { url, method: o.method || "GET", mode: o.mode || "no-cors", headers, destination: "" }, respondWith: vi.fn() };
    return e;
  };

  it("does not intercept authenticated API calls or tip detail data", async () => {
    const { handlers } = boot();
    const a = fetchEvent(ORIGIN + "/api/tips/123", { headers: { authorization: "Bearer x" } });
    handlers.fetch(a);
    expect(a.respondWith).not.toHaveBeenCalled();
    const b = fetchEvent(ORIGIN + "/api/tips/123");
    handlers.fetch(b);
    expect(b.respondWith).not.toHaveBeenCalled();
  });

  it("tip detail navigation goes to the network and the response is never written to a cache", async () => {
    const { handlers, put, fetchImpl } = boot();
    const e = fetchEvent(ORIGIN + "/tips/00000000-0000-4000-8000-000000000001", { mode: "navigate" });
    handlers.fetch(e);
    expect(e.respondWith).toHaveBeenCalledTimes(1);
    await e.respondWith.mock.calls[0][0];
    expect(fetchImpl).toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it("offline navigation falls back to the offline page", async () => {
    const { handlers, fetchImpl, caches } = boot();
    fetchImpl.mockRejectedValueOnce(new Error("offline"));
    (caches as any).match = async (u: string) => (u === "/offline" ? { status: 200, text: async () => '<html><head><script src="/_nuxt/a.js"></script><link rel="modulepreload" href="/_nuxt/b.js"><script>var x=1</script></head><body>offline</body></html>' } : undefined);
    const e = fetchEvent(ORIGIN + "/tips", { mode: "navigate" });
    handlers.fetch(e);
    const res = await e.respondWith.mock.calls[0][0];
    const html = await res.text();
    expect(html).toContain("offline");
    expect(html).not.toContain("/_nuxt/"); // external scripts and preloads are stripped
    expect(html).toContain("var x=1");
  });

  it("hashed assets are the only thing written to the runtime cache", async () => {
    const { handlers, put } = boot();
    const e = fetchEvent(ORIGIN + "/_nuxt/BPH1Tlwm.js");
    handlers.fetch(e);
    await e.respondWith.mock.calls[0][0];
    await new Promise((r) => setTimeout(r, 0));
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0][0]).toBe("ssb-assets-v1");
  });

  it("does not call skipWaiting on install, only when told to", async () => {
    const { handlers, self } = boot();
    const waits: Promise<any>[] = [];
    handlers.install({ waitUntil: (p: Promise<any>) => waits.push(p) });
    await Promise.all(waits);
    expect(self.skipWaiting).not.toHaveBeenCalled();
    handlers.message({ data: { type: "SKIP_WAITING" }, waitUntil() {} });
    expect(self.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("CLEAR_CACHES (logout) deletes the runtime cache", async () => {
    const { handlers, caches } = boot();
    const waits: Promise<any>[] = [];
    handlers.message({ data: { type: "CLEAR_CACHES" }, waitUntil: (p: Promise<any>) => waits.push(p) });
    await Promise.all(waits);
    expect(caches.delete).toHaveBeenCalledWith("ssb-assets-v1");
  });

  it("push always shows a notification (userVisibleOnly) and click focuses/opens only a same-origin path", async () => {
    const { handlers, self } = boot();
    const waits: Promise<any>[] = [];
    handlers.push({ data: { text: () => "garbage" }, waitUntil: (p: Promise<any>) => waits.push(p) });
    await Promise.all(waits);
    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);

    const w2: Promise<any>[] = [];
    handlers.notificationclick({ notification: { close() {}, data: { url: "https://evil.example/x" } }, waitUntil: (p: Promise<any>) => w2.push(p) });
    await Promise.all(w2);
    expect(self.clients.openWindow).toHaveBeenCalledWith(ORIGIN + "/");
  });

  it("click with no open window opens the tip and leaves it in the cache for iOS cold starts", async () => {
    const { handlers, self, put } = boot();
    const w: Promise<any>[] = [];
    handlers.notificationclick({ notification: { close() {}, data: { url: "/tips/abc" } }, waitUntil: (p: Promise<any>) => w.push(p) });
    await Promise.all(w);
    expect(put).toHaveBeenCalledWith("ssb-nav", ORIGIN + "/__pending-nav");
    expect(self.clients.openWindow).toHaveBeenCalledWith(ORIGIN + "/tips/abc");
  });

  it("click on a resumed window falls back to a NAVIGATE message when navigate() fails or is missing", async () => {
    for (const nav of [vi.fn(async () => { throw new Error("iOS"); }), vi.fn(async () => null), undefined]) {
      const { handlers, self } = boot();
      const postMessage = vi.fn();
      const win: any = { url: ORIGIN + "/", postMessage, focus: vi.fn(async () => { throw new Error("not allowed"); }), navigate: nav };
      self.clients.matchAll = async () => [win];
      const w: Promise<any>[] = [];
      handlers.notificationclick({ notification: { close() {}, data: { url: "/tips/abc" } }, waitUntil: (p: Promise<any>) => w.push(p) });
      await Promise.all(w);
      expect(postMessage).toHaveBeenCalledWith({ type: "NAVIGATE", url: "/tips/abc" });
      expect(self.clients.openWindow).not.toHaveBeenCalled();
    }
  });

  it("click on a resumed window that navigates does not also post a message", async () => {
    const { handlers, self } = boot();
    const postMessage = vi.fn();
    const win: any = { url: ORIGIN + "/", postMessage, focus: vi.fn(async function (this: any) { return win; }), navigate: vi.fn(async () => win) };
    self.clients.matchAll = async () => [win];
    const w: Promise<any>[] = [];
    handlers.notificationclick({ notification: { close() {}, data: { url: "/tips/abc" } }, waitUntil: (p: Promise<any>) => w.push(p) });
    await Promise.all(w);
    expect(win.navigate).toHaveBeenCalledWith(ORIGIN + "/tips/abc");
    expect(postMessage).not.toHaveBeenCalled();
  });
});

import { consumePendingNav, clearPendingNav, NAV_CACHE, PENDING_NAV_KEY, PENDING_NAV_MAX_AGE_MS } from "../app/utils/pendingNav";
describe("pending notification target (page side)", () => {
  const R2 = R;
  function store(value: unknown) {
    let entry: any = value === undefined ? undefined : { json: async () => value };
    const cache = { match: vi.fn(async () => entry), delete: vi.fn(async () => { entry = undefined; return true; }) };
    return { s: { open: vi.fn(async () => cache) } as any, cache };
  }
  const now = 1_800_000_000_000;
  it("matches the worker's names", () => {
    expect([NAV_CACHE, PENDING_NAV_KEY, PENDING_NAV_MAX_AGE_MS]).toEqual([R2.NAV_CACHE, R2.PENDING_NAV_KEY, R2.PENDING_NAV_MAX_AGE_MS]);
  });
  it("returns a fresh target once and clears it", async () => {
    const { s, cache } = store({ url: "/tips/abc", t: now - 5000 });
    expect(await consumePendingNav("/", now, s)).toBe("/tips/abc");
    expect(cache.delete).toHaveBeenCalledWith(PENDING_NAV_KEY);
    expect(await consumePendingNav("/", now, s)).toBeNull();
  });
  it("ignores stale, unsafe or already-open targets, and clears them", async () => {
    for (const [v, cur] of [[{ url: "/tips/abc", t: now - 3 * 60_000 }, "/"], [{ url: "//evil.example", t: now }, "/"], [{ url: "https://evil.example", t: now }, "/"], [{ url: "/tips/abc", t: now }, "/tips/abc"], [{ url: "/x" }, "/"]] as const) {
      const { s, cache } = store(v);
      expect(await consumePendingNav(cur, now, s)).toBeNull();
      expect(cache.delete).toHaveBeenCalled();
    }
  });
  it("clearPendingNav drops the entry (NAVIGATE message already opened it)", async () => {
    const { s, cache } = store({ url: "/tips/abc", t: now });
    await clearPendingNav(s);
    expect(cache.delete).toHaveBeenCalledWith(PENDING_NAV_KEY);
    expect(await consumePendingNav("/", now, s)).toBeNull();
    await expect(clearPendingNav(undefined)).resolves.toBeUndefined();
  });
  it("does nothing without Cache Storage or an entry", async () => {
    expect(await consumePendingNav("/", now, undefined)).toBeNull();
    expect(await consumePendingNav("/", now, store(undefined).s)).toBeNull();
  });
});

import { formatKickoff } from "../app/utils/format";
describe("kickoff formatting is runtime independent (SSR on Workers vs browser)", () => {
  it("has a fixed shape", () => expect(formatKickoff(new Date("2026-12-25T02:50:00Z"))).toBe("Fri 25 Dec, 02:50 GMT"));
  it("pads hours and uses 24h", () => expect(formatKickoff(new Date("2026-01-01T00:05:00Z"))).toBe("Thu 1 Jan, 00:05 GMT"));
});

import { formatMoney } from "../app/utils/format";
describe("formatMoney (priceMinor is pesewas)", () => {
  it("daily plan 5000 pesewas is GHS 50", () => expect(formatMoney(5000, "GHS")).toBe("GHS 50"));
  it("monthly plan 50000 is GHS 500", () => expect(formatMoney(50000, "GHS")).toBe("GHS 500"));
  it("annual 400000 is GHS 4,000 with a thousands separator", () => expect(formatMoney(400000, "GHS")).toBe("GHS 4,000"));
  it("fractional amounts show two decimals", () => expect(formatMoney(125050, "GHS")).toBe("GHS 1,250.50"));
  it("other currencies use their sign", () => {
    expect(formatMoney(415, "USD")).toBe("$4.15");
    expect(formatMoney(1_200_000, "NGN")).toBe("₦12,000");
    expect(formatMoney(130000, "KES")).toBe("KSh 1,300");
    expect(formatMoney(500000, "XOF")).toBe("XOF 5,000");
  });
});

import { buildRecord } from "../app/utils/trackRecord";
describe("track record: counts and strip come from the same data", () => {
  const tip = (status: string, day: number) => ({ id: status + day, status, kickoffTime: new Date(Date.UTC(2026, 11, day)).toISOString() }) as any;
  it("5 settled tips -> strip of 5 in kickoff order, counts match", () => {
    const r = buildRecord([
      { status: "won", total: 3, data: [tip("won", 1), tip("won", 3), tip("won", 5)] },
      { status: "lost", total: 1, data: [tip("lost", 2)] },
      { status: "void", total: 1, data: [tip("void", 4)] },
    ]);
    expect(r.stats).toMatchObject({ won: 3, lost: 1, voided: 1, settled: 5 });
    expect(r.form).toEqual(["won", "lost", "won", "void", "won"]);
    expect(r.form.length).toBe(r.stats.settled);
  });
  it("more than 10 settled -> strip is capped at the latest 10", () => {
    const won = Array.from({ length: 12 }, (_, i) => tip("won", i + 1));
    const r = buildRecord([{ status: "won", total: 12, data: won.slice(2) }, { status: "lost", total: 0, data: [] }, { status: "void", total: 0, data: [] }]);
    expect(r.form.length).toBe(10);
    expect(r.stats.settled).toBe(12);
  });
});

import { loadRecord } from "../app/utils/trackRecord";
describe("track record never turns a failed request into zeros", () => {
  const ok = (status: string, n: number) => Promise.resolve({ data: Array.from({ length: n }, (_, i) => ({ id: status + i, status, kickoffTime: new Date(Date.UTC(2026, 11, i + 1)).toISOString() }) as any), meta: { total: n } });
  it("one list failing (e.g. 429) rejects the whole record", async () => {
    await expect(loadRecord((s) => (s === "lost" ? Promise.reject(Object.assign(new Error("429"), { response: { status: 429 } })) : ok(s, 2)))).rejects.toThrow();
  });
  it("all lists succeeding gives matching counts and strip", async () => {
    const r = await loadRecord((s) => ok(s, s === "won" ? 5 : s === "lost" ? 2 : 1));
    expect(r.stats).toMatchObject({ won: 5, lost: 2, voided: 1, settled: 8 });
    expect(r.form.length).toBe(8);
  });
});

import { rankLabels, myRankLabel } from "../app/utils/ranking";
describe("competition ranking", () => {
  const rows = [{ rank: 1, points: 90 }, { rank: 2, points: 50 }, { rank: 3, points: 28 }, { rank: 4, points: 28 }, { rank: 5, points: 5 }, { rank: 6, points: 5 }];
  it("ordinal API ranks become 1, 2, =3, =3, =5, =5", () => {
    const f = rankLabels(rows);
    expect(rows.map((r) => f(r).label)).toEqual(["1", "2", "=3", "=3", "=5", "=5"]);
  });
  it("competition ranks from the API are shown unchanged", () => {
    const c = rows.map((r, i) => ({ ...r, rank: [1, 2, 3, 3, 5, 5][i] }));
    const f = rankLabels(c);
    expect(c.map((r) => f(r).label)).toEqual(["1", "2", "=3", "=3", "=5", "=5"]);
  });
  it("the You bar shares the tie label", () => {
    expect(myRankLabel(rows, { rank: 6, points: 5 })).toBe("=5");
    expect(myRankLabel(rows, { rank: 2, points: 50 })).toBe("2");
    expect(myRankLabel(rows, { rank: 9, points: 1 })).toBe("9");
  });
});

import { formatPick } from "../app/utils/format";
describe("formatPick shows the stored label, never a raw code", () => {
  it.each([["1", "Home win"], ["X", "Draw"], ["2", "Away win"], ["O2.5", "Over 2.5"], ["u1.5", "Under 1.5"], ["GG", "Both teams to score: Yes"], ["NG", "Both teams to score: No"], ["BTTS", "Both teams to score: Yes"], ["1X", "Home or draw"], ["x2", "Draw or away"], ["DNB 1", "Home (draw no bet)"]])("code %s -> %s", (a, b) => expect(formatPick(a)).toBe(b));
  it.each([["Both teams to score: Yes"], ["Over 2.5"], ["Home (draw no bet)"], ["2-1"], ["Asian handicap -1"], ["PSG win"]])("label %s is shown as stored", (a) => expect(formatPick(a)).toBe(a));
  it("empty stays empty", () => expect(formatPick("")).toBe(""));
});

describe("competition ranking from the new API shape", () => {
  it("uses rank + tied as given (1, 2, =3, =3, 5)", () => {
    const rows = [{ rank: 1, points: 90, tied: false }, { rank: 2, points: 70, tied: false }, { rank: 3, points: 28, tied: true }, { rank: 3, points: 28, tied: true }, { rank: 5, points: 5, tied: false }];
    const f = rankLabels(rows);
    expect(rows.map((r) => f(r).label)).toEqual(["1", "2", "=3", "=3", "5"]);
    expect(myRankLabel(rows, { rank: 3, points: 28, tied: true })).toBe("=3");
  });
});

describe("offline fallback distinguishes offline from server failure", () => {
  const html = '<h1>You are offline</h1><p>We cannot reach the server right now. Tips, predictions and your account need a connection, so nothing is shown from memory.</p><a href="/" class="btn btn-primary mt-5">Try again</a>';
  it("device offline keeps the offline copy", () => expect(R.offlineVariant(html, false, "/tips/vip")).toContain("You are offline"));
  it("device online says the site did not respond and retries the same page", () => {
    const out = R.offlineVariant(html, true, "/tips/vip");
    expect(out).toContain("The site did not respond");
    expect(out).toContain('href="/tips/vip"');
  });
  it("never links off-site", () => expect(R.offlineVariant(html, true, "//evil.example")).toContain('href="/"'));
});
