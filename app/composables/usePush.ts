import { resolvePushState, shouldShowPushPrePrompt, urlBase64ToUint8Array, type PushPermission } from "~/utils/pwaRules";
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
      isIos: !!(pwa.iosSafari.value || (import.meta.client && /iPad|iPhone|iPod/.test(navigator.userAgent))),
      isStandalone: pwa.standalone.value,
      hasSubscription: hasSubscription.value,
    }),
  );

  const showPrePrompt = computed(() =>
    shouldShowPushPrePrompt({ state: state.value, signedIn: auth.isAuthenticated, predictions: pwa.mem.value.predictions, dismissedAt: pwa.mem.value.pushDismissedAt, now: Date.now() }),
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

  /** Must be called from a user gesture (button click). */
  async function enable(): Promise<boolean> {
    error.value = null;
    busy.value = true;
    try {
      await refresh();
      if (state.value !== "ready" || !publicKey.value) return false;
      if (Notification.permission === "default") {
        const p = (await Notification.requestPermission()) as PushPermission;
        permission.value = p;
        if (p !== "granted") return false; // denied: show instructions, do not re-prompt
      }
      const reg = (await getReg()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey.value) as BufferSource });
      await api.notifications.subscribe(subscriptionBody(sub));
      hasSubscription.value = true;
      try {
        await api.notifications.putPreferences({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      } catch {
        /* optional */
      }
      return true;
    } catch (e: any) {
      error.value = e?.response?.status === 503 ? "Notifications are not available right now." : apiMessage(e, "Could not turn on notifications on this device.");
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

  return { state, serverEnabled, permission, hasSubscription, busy, error, showPrePrompt, refresh, syncSubscription, enable, disable, sendTest };
}

export type { NotificationPreferences };
