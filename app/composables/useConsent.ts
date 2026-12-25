/**
 * Minimal consent + deferred third-party loading.
 * Nothing (analytics, ads) is loaded until the visitor accepts; scripts are injected
 * with async after the page is idle, so they never block rendering.
 */
export type ConsentState = "granted" | "denied" | null;
const KEY = "ssb.consent.v1";

function loadScript(src: string, attrs: Record<string, string> = {}) {
  if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v));
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export function useConsent() {
  const state = useState<ConsentState>("consent", () => null);
  const decided = useState("consent-decided", () => false);
  const config = useRuntimeConfig();

  function read() {
    try {
      const v = localStorage.getItem(KEY);
      state.value = v === "granted" || v === "denied" ? v : null;
    } catch {
      state.value = null;
    }
    decided.value = true;
  }

  function set(v: "granted" | "denied") {
    state.value = v;
    try {
      localStorage.setItem(KEY, v);
    } catch {}
    if (v === "granted") loadAnalytics();
  }

  let analyticsLoaded = false;
  function loadAnalytics() {
    const id = config.public.gaMeasurementId as string;
    if (!import.meta.client || analyticsLoaded || !id || state.value !== "granted") return;
    analyticsLoaded = true;
    const run = () => {
      const w = window as any;
      w.dataLayer = w.dataLayer || [];
      w.gtag = function () { w.dataLayer.push(arguments); };
      w.gtag("js", new Date());
      w.gtag("config", id, { anonymize_ip: true });
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`).catch(() => {});
    };
    "requestIdleCallback" in window ? (window as any).requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 2500);
  }

  /** Only call on pages that show ad slots. */
  function loadAdsense() {
    const client = config.public.adsenseClient as string;
    if (!import.meta.client || !client || state.value !== "granted") return Promise.resolve(false);
    return loadScript(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`, { crossorigin: "anonymous" })
      .then(() => true)
      .catch(() => false);
  }

  return { state, decided, read, set, loadAnalytics, loadAdsense };
}

export { loadScript };
