import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { resolvePushState, shouldShowPushNudge } from "../app/utils/pwaRules";

const root = path.resolve(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("iOS states", () => {
  const base = { supported: true, serverEnabled: true as boolean | null, permission: "default" as const, isIos: true, isStandalone: true, hasSubscription: false };
  it("installed iOS app with Web Push (16.4+) can turn notifications on", () => expect(resolvePushState(base)).toBe("ready"));
  it("installed iOS app without PushManager (older than 16.4) explains the update instead of hiding everything", () =>
    expect(resolvePushState({ ...base, supported: false })).toBe("ios-update"));
  it("Safari tab on iPhone -> Add to Home Screen guidance", () => expect(resolvePushState({ ...base, isStandalone: false, supported: false })).toBe("ios-install"));
  it("non-iOS browsers without push stay hidden", () => expect(resolvePushState({ ...base, isIos: false, supported: false })).toBe("unsupported"));
});

describe("notifications nudge (installed app and browser tabs)", () => {
  const now = Date.UTC(2026, 5, 10);
  const base = { state: "ready" as const, serverEnabled: true as boolean | null, signedIn: true, standalone: true, path: "/", dismissedAt: null as number | null, now };
  it("shows in the installed app, signed in, push ready", () => expect(shouldShowPushNudge(base)).toBe(true));
  it("browser tab: from the second visit day or first prediction, never on the first visit", () => {
    const tab = { ...base, standalone: false };
    expect(shouldShowPushNudge(tab)).toBe(false);
    expect(shouldShowPushNudge({ ...tab, visitDays: 1 })).toBe(false);
    expect(shouldShowPushNudge({ ...tab, visitDays: 2 })).toBe(true);
    expect(shouldShowPushNudge({ ...tab, visitDays: 1, predictions: 1 })).toBe(true);
    expect(shouldShowPushNudge({ ...tab, visitDays: 5, signedIn: false })).toBe(false);
  });
  it("iPhone Safari tab (no Web Push) gets no nudge", () => expect(shouldShowPushNudge({ ...base, standalone: false, visitDays: 5, state: "ios-install" })).toBe(false));
  it("never on top of the install banner", () => {
    expect(shouldShowPushNudge({ ...base, installPromptVisible: true })).toBe(false);
    expect(shouldShowPushNudge({ ...base, standalone: false, visitDays: 3, installPromptVisible: true })).toBe(false);
  });
  it("never signed out", () => expect(shouldShowPushNudge({ ...base, signedIn: false })).toBe(false));
  it("never once subscribed, denied or unsupported", () => {
    for (const state of ["subscribed", "denied", "unsupported", "server-disabled", "ios-install", "ios-update"] as const) expect(shouldShowPushNudge({ ...base, state })).toBe(false);
  });
  it("waits until the server config is known to be enabled", () => {
    expect(shouldShowPushNudge({ ...base, serverEnabled: null })).toBe(false);
    expect(shouldShowPushNudge({ ...base, serverEnabled: false })).toBe(false);
  });
  it("not on pages that already show the settings or the pre-prompt", () => {
    for (const p of ["/profile", "/admin/tips", "/auth/login", "/predictions"]) expect(shouldShowPushNudge({ ...base, path: p })).toBe(false);
    expect(shouldShowPushNudge({ ...base, path: "/tips" })).toBe(true);
    expect(shouldShowPushNudge({ ...base, path: "/profiles-of-tipsters" })).toBe(true);
  });
  it("quiet for 14 days after Not now", () => {
    expect(shouldShowPushNudge({ ...base, dismissedAt: now - 13 * 864e5 })).toBe(false);
    expect(shouldShowPushNudge({ ...base, dismissedAt: now - 15 * 864e5 })).toBe(true);
  });
});

describe("enable(): the permission request is in the same user gesture (iOS requirement)", () => {
  const src = read("app/composables/usePush.ts");
  const body = src.slice(src.indexOf("async function enable()"), src.indexOf("async function disable()"));
  it("requests permission before ANY await", () => {
    const ask = body.indexOf("requestPermissionCompat()");
    const firstAwait = body.indexOf("await ");
    expect(ask).toBeGreaterThan(0);
    expect(firstAwait).toBeGreaterThan(ask);
  });
  it("tap handlers call enable() first", () => {
    for (const f of ["app/components/pwa/PushNudge.vue", "app/components/pwa/PushPrePrompt.vue"]) {
      const s = read(f);
      const fn = s.slice(s.indexOf("async function turnOn()"));
      expect(fn.indexOf("await push.enable()")).toBe(fn.indexOf("await "));
    }
  });
  it("a missing server key is an error the user can see, not a silent no-op", () => expect(body).toMatch(/Could not reach the server/));
  it("does not hang forever if the service worker never activates", () => expect(body).toMatch(/withTimeout\(navigator\.serviceWorker\.ready/));
});

describe("service worker", () => {
  const rulesSrc = read("app/public/sw-rules.js");
  const self: any = {};
  vm.runInNewContext(rulesSrc, { self, URL, Object, JSON, Date, isFinite, Promise });
  const R = self.SWRules;
  it("knows the new_free_tips type (shows it with its own title/body/link)", () => {
    const p = R.parsePushPayload(JSON.stringify({ v: 1, type: "new_free_tips", title: "New free tips", body: "3 new free tips are up: A v B, C v D and E v F.", url: "/tips", tag: "new-free-tips", timestamp: 1 }));
    expect(p).toMatchObject({ type: "new_free_tips", title: "New free tips", url: "/tips", tag: "new-free-tips" });
  });
  it("every push shows a notification (iOS revokes subscriptions that show nothing)", () => {
    const sw = read("app/public/sw.js");
    const handler = sw.slice(sw.indexOf('addEventListener("push"'), sw.indexOf('addEventListener("notificationclick"'));
    expect(handler).toMatch(/event\.waitUntil\(self\.registration\.showNotification\(/);
    expect(R.parsePushPayload("not json").title).toBeTruthy(); // garbage still yields something showable
  });
});

describe("settings", () => {
  const s = read("app/components/pwa/NotificationSettings.vue");
  it("has the New free tips switch, and VIP tips for VIP members and admins", () => {
    expect(s).toMatch(/key: "newFreeTips", label: "New free tips"/);
    expect(s).toMatch(/auth\.hasActiveVip \|\| auth\.isAdmin/);
  });
  it("iOS help: Add to Home Screen first, open from the icon, sign in there", () => {
    expect(s).toMatch(/Add to Home Screen/);
    expect(s).toMatch(/Open the app from the new icon/);
    expect(s).toMatch(/keeps its own sign-in/);
  });
  it("the layout mounts the installed-app nudge", () => expect(read("app/layouts/default.vue")).toMatch(/<LazyPwaPushNudge \/>/));
});
