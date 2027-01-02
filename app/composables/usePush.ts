import { detectIos, resolvePushState, shouldShowPushNudge, shouldShowPushPrePrompt, urlBase64ToUint8Array, type PushPermission } from "~/utils/pwaRules";
import type { NotificationPreferences } from "~/types/notifications";

let syncedThisSession = false;

async function getReg(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

/**
 * Local cleanup used on logout. `server=true` also removes the subscription server side (needs a valid token).
 * Safe to call when push is unsupported or never enabled.
 */
export async function teardownPwaSession(server: boolean) {
  if (!import.meta.client) return;
  try {
    const reg = await getReg();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      if (server) {
        try {
          await useNuxtApp().$api.delete("/notifications/subscribe", { data: { endpoint: sub.endpoint } });
        } catch {
          /* the server also drops dead endpoints itself (404/410) */
        }
      }
      await sub.unsubscribe();
    }
  } catch {
    /* ignore */
  }
  await usePwa().clearCaches();
}

/** Promise form everywhere (older Safari only had the callback form). Call synchronously inside the tap handler. */
function requestPermissionCompat(): Promise<PushPermission> {
  return new Promise((resolve) => {
    try {
      const r = Notification.requestPermission((p) => resolve(p as PushPermission));
      if (r && typeof (r as Promise<NotificationPermission>).then === "function") (r as Promise<NotificationPermission>).then((p) => resolve(p as PushPermission), () => resolve("default"));
    } catch {
      resolve("default");
    }
  });
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then((v) => (clearTimeout(t), resolve(v)), (e) => (clearTimeout(t), reject(e)));
  });
}

/** Was this subscription made with the server's current VAPID key? */
function sameKey(sub: PushSubscription, publicKey: string): boolean {
  const k = sub.options?.applicationServerKey;
  if (!k) return true; // not exposed by this browser: assume it matches
  const a = new Uint8Array(k);
  const b = urlBase64ToUint8Array(publicKey);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Push opt-in state machine wired to the browser and the notifications API (contract in BACKEND_CHANGES.md). */
export function usePush() {
  const api = useApiServices();
  const auth = useAuthStore();
  const pwa = usePwa();

  const serverEnabled = useState<boolean | null>("push-server-enabled", () => null);
  const publicKey = useState<string | null>("push-public-key", () => null);
  const permission = useState<PushPermission>("push-permission", () => "default");
  const hasSubscription = useState("push-has-sub", () => false);
  const supported = useState("push-supported", () => false);
  const busy = useState("push-busy", () => false);
  const error = useState<string | null>("push-error", () => null);

  const state = computed(() =>
    resolvePushState({
      supported: supported.value,
      serverEnabled: serverEnabled.value,
      permission: permission.value,
      isIos: !!(pwa.iosSafari.value || (import.meta.client && detectIos(navigator.userAgent, navigator.maxTouchPoints, navigator.platform))),
      isStandalone: pwa.standalone.value,
      hasSubscription: hasSubscription.value,
    }),
  );

  const showPrePrompt = computed(() =>
    shouldShowPushPrePrompt({ state: state.value, signedIn: auth.isAuthenticated, predictions: pwa.mem.value.predictions, dismissedAt: pwa.mem.value.pushDismissedAt, now: Date.now() }),
  );

  const route = useRoute();
  const showNudge = computed(() =>
    shouldShowPushNudge({ state: state.value, serverEnabled: serverEnabled.value, signedIn: auth.isAuthenticated, standalone: pwa.standalone.value, path: route.path, dismissedAt: pwa.mem.value.pushDismissedAt, now: Date.now(), visitDays: pwa.mem.value.days.length, predictions: pwa.mem.value.predictions, installPromptVisible: pwa.showInstall.value }),
  );

  /** Reads browser + server state. Safe to call often; never prompts. */
  async function refresh() {
    if (!import.meta.client) return;
    supported.value = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    permission.value = "Notification" in window ? (Notification.permission as PushPermission) : "default";
    if (serverEnabled.value === null && auth.isAuthenticated) {
      try {
        const cfg = await useNuxtApp().$api.get<{ enabled: boolean; publicKey: string | null }>("/notifications/config").then((r) => r.data);
        serverEnabled.value = !!cfg.enabled && !!cfg.publicKey;
        publicKey.value = cfg.publicKey;
      } catch (e: any) {
        serverEnabled.value = e?.response?.status === 503 ? false : null; // 503 = disabled; network errors: stay hidden/unknown
      }
    }
    if (supported.value) {
      const reg = await getReg();
      hasSubscription.value = !!(await reg?.pushManager?.getSubscription());
    }
  }

  function subscriptionBody(sub: PushSubscription) {
    const j = sub.toJSON() as { endpoint: string; expirationTime?: number | null; keys: { p256dh: string; auth: string } };
    // strict DTO: only these fields
    return { endpoint: j.endpoint, ...(j.expirationTime != null ? { expirationTime: j.expirationTime } : {}), keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } };
  }

  /** Upsert the existing browser subscription on the server (login, app start, pushsubscriptionchange). No prompt. */
  async function syncSubscription(force = false) {
    if (!import.meta.client || (syncedThisSession && !force) || !auth.isAuthenticated) return;
    await refresh();
    if (state.value !== "subscribed" || !serverEnabled.value) return;
    syncedThisSession = true;
    try {
      const sub = await (await getReg())?.pushManager.getSubscription();
      if (sub) await api.notifications.subscribe(subscriptionBody(sub));
    } catch {
      syncedThisSession = false;
    }
  }

  /**
   * Must be called DIRECTLY from a user gesture (button click), with no await before the call.
   *
   * Safari (iOS/iPadOS 16.4+ home-screen apps, macOS) only shows the permission prompt while the tap's user activation
   * is still live, so Notification.requestPermission() is the very first thing here: nothing (no config fetch, no
   * service-worker lookup) is awaited before it. Everything else happens after the user has answered.
   */
  async function enable(): Promise<boolean> {
    error.value = null;
    const askNow = import.meta.client && "Notification" in window && Notification.permission === "default" && state.value === "ready";
    const answer = askNow ? requestPermissionCompat() : null;
    busy.value = true;
    try {
      if (answer) {
        const p = await answer;
        permission.value = p;
        if (p !== "granted") {
          if (p === "default") error.value = "Notifications were not allowed. Tap Turn on again and choose Allow.";
          return false; // denied: the settings show how to re-enable; never re-prompt
        }
      }
      await refresh();
      if (state.value === "subscribed") return true;
      if (state.value !== "ready") return false;
      if (!publicKey.value) {
        error.value = "Could not reach the server. Check your connection and try again.";
        return false;
      }
      const reg = (await getReg()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }));
      await withTimeout(navigator.serviceWorker.ready, 15000, "The app is still starting up. Try again in a few seconds.");
      const key = urlBase64ToUint8Array(publicKey.value) as BufferSource;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub, publicKey.value)) {
        await sub.unsubscribe(); // subscribed with an old server key: it would never receive anything
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await api.notifications.subscribe(subscriptionBody(sub));
      hasSubscription.value = true;
      syncedThisSession = true;
      try {
        await api.notifications.putPreferences({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      } catch {
        /* optional */
      }
      return true;
    } catch (e: any) {
      error.value =
        e?.response?.status === 503
          ? "Notifications are not available right now."
          : e?.name === "NotAllowedError"
            ? "This device did not allow notifications. Check the notification settings for this app, then try again."
            : e?.message && !e?.response
              ? e.message
              : apiMessage(e, "Could not turn on notifications on this device.");
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function disable(): Promise<boolean> {
    busy.value = true;
    error.value = null;
    try {
      await teardownPwaSession(true);
      hasSubscription.value = false;
      return true;
    } catch (e) {
      error.value = apiMessage(e, "Could not turn off notifications.");
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function sendTest(): Promise<{ ok: boolean; message: string }> {
    try {
      const r = await api.notifications.test();
      if (!r.devices) return { ok: false, message: "No active device is registered." };
      return { ok: true, message: `Sent to ${r.devices} device${r.devices === 1 ? "" : "s"} (${r.delivered} delivered).` };
    } catch (e: any) {
      const s = e?.response?.status;
      return { ok: false, message: s === 429 ? "Test limit reached (3 per hour). Try again later." : s === 503 ? "Notifications are not available right now." : apiMessage(e, "Test failed.") };
    }
  }

  return { state, serverEnabled, permission, hasSubscription, busy, error, showPrePrompt, showNudge, refresh, syncSubscription, enable, disable, sendTest };
}

export type { NotificationPreferences };
