import {
  emptyMemory,
  recordVisit,
  shouldShowInstallPrompt,
  isIosSafari,
  nextUpdateState,
  shouldReloadOnControllerChange,
  type PwaMemory,
  type UpdateState,
} from "~/utils/pwaRules";

const MEM_KEY = "ssb.pwa.v1";
let deferredPrompt: any = null; // BeforeInstallPromptEvent (not serialisable, so not in useState)
let registration: ServiceWorkerRegistration | null = null;
let initialised = false;

function loadMem(): PwaMemory {
  try {
    const raw = localStorage.getItem(MEM_KEY);
    return raw ? { ...emptyMemory(), ...JSON.parse(raw) } : emptyMemory();
  } catch {
    return emptyMemory();
  }
}

/** Shared PWA state: service worker registration and update flow, install prompt, "meaningful moment" memory. */
export function usePwa() {
  const update = useState<UpdateState>("pwa-update", () => "idle");
  const canPrompt = useState("pwa-can-prompt", () => false);
  const standalone = useState("pwa-standalone", () => false);
  const iosSafari = useState("pwa-ios-safari", () => false);
  const mem = useState<PwaMemory>("pwa-mem", emptyMemory);
  const { decided: consentDecided } = useConsent();

  function saveMem() {
    try {
      localStorage.setItem(MEM_KEY, JSON.stringify(mem.value));
    } catch {
      /* storage blocked */
    }
  }

  /** Client only, after hydration. */
  function init() {
    if (!import.meta.client || initialised) return;
    initialised = true;
    const ua = navigator.userAgent;
    standalone.value = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    iosSafari.value = isIosSafari(ua, navigator.maxTouchPoints, navigator.platform);
    mem.value = recordVisit(loadMem(), new Date().toISOString().slice(0, 10));
    saveMem();
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault(); // we show our own, never-nagging prompt
      deferredPrompt = e;
      canPrompt.value = true;
    });
    window.addEventListener("appinstalled", () => {
      mem.value = { ...mem.value, installed: true };
      canPrompt.value = false;
      deferredPrompt = null;
      saveMem();
    });
  }

  /** Register late (after load + idle) so the worker never competes with LCP/TBT. */
  function register() {
    if (!import.meta.client || import.meta.dev || !("serviceWorker" in navigator)) return;
    const go = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        if (registration.waiting && navigator.serviceWorker.controller) update.value = nextUpdateState(update.value, "waiting");
        registration.addEventListener("updatefound", () => {
          const w = registration!.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) update.value = nextUpdateState(update.value, "waiting");
          });
        });
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          // reload ONLY if the user accepted the update; never a surprise reload mid-prediction
          if (shouldReloadOnControllerChange(update.value)) window.location.reload();
        });
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") registration?.update().catch(() => {});
        });
      } catch {
        /* registration failed (private mode, blocked): the site works without it */
      }
    };
    const idle = () => ("requestIdleCallback" in window ? (window as any).requestIdleCallback(go, { timeout: 8000 }) : setTimeout(go, 4000));
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  }

  function applyUpdate() {
    update.value = nextUpdateState(update.value, "accept");
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  }

  function recordPrediction() {
    mem.value = { ...mem.value, predictions: mem.value.predictions + 1 };
    saveMem();
  }

  const showInstall = computed(() =>
    shouldShowInstallPrompt({
      mem: mem.value,
      now: Date.now(),
      standalone: standalone.value,
      canPrompt: canPrompt.value,
      iosSafari: iosSafari.value,
      consentDecided: consentDecided.value && useConsent().state.value !== null,
    }),
  );

  async function promptInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null;
    canPrompt.value = false;
    if (choice?.outcome === "accepted") mem.value = { ...mem.value, installed: true };
    else mem.value = { ...mem.value, installDismissedAt: Date.now() };
    saveMem();
  }

  function dismissInstall() {
    mem.value = { ...mem.value, installDismissedAt: Date.now() };
    saveMem();
  }

  function dismissPush() {
    mem.value = { ...mem.value, pushDismissedAt: Date.now() };
    saveMem();
  }

  /** Called on logout: drop the runtime caches (they hold no user data by design, but the contract says clear them). */
  async function clearCaches() {
    if (!import.meta.client) return;
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("ssb-assets-")).map((k) => caches.delete(k)));
      (await navigator.serviceWorker?.getRegistration())?.active?.postMessage({ type: "CLEAR_CACHES" });
    } catch {
      /* ignore */
    }
  }

  return { update, canPrompt, standalone, iosSafari, mem, showInstall, init, register, applyUpdate, recordPrediction, promptInstall, dismissInstall, dismissPush, clearCaches };
}
