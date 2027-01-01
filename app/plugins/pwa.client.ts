// PWA bootstrap. Runs after hydration (app:mounted) and registers the service worker only after load + idle,
// so it can never delay LCP/TBT.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook("app:mounted", () => {
    const pwa = usePwa();
    pwa.init();
    pwa.register();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (e) => {
        if (e.data?.type === "PUSH_RESUBSCRIBED") usePush().syncSubscription(true);
        if (e.data?.type === "NAVIGATE" && typeof e.data.url === "string" && /^\/(?![/\\])/.test(e.data.url)) {
          clearPendingNav(); // the message got through, so a later start must not re-open it
          navigateTo(e.data.url);
        }
      });
    }
    // notification taps: the worker also leaves the target in the cache (iOS may ignore navigate/openWindow URLs)
    const router = useRouter();
    const takePendingNav = () => consumePendingNav(router.currentRoute.value.fullPath).then((url) => { if (url) navigateTo(url); });
    takePendingNav();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") takePendingNav(); });
    // after sign-in/app start: upsert the browser subscription (no prompt, no-op when push is off)
    const auth = useAuthStore();
    watch(() => auth.isAuthenticated, (on) => { if (on) setTimeout(() => usePush().syncSubscription(), 3000); }, { immediate: true });
  });
});
