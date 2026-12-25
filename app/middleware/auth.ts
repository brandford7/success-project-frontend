export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return; // personalised routes are client-rendered (routeRules ssr:false)
  const auth = useAuthStore();
  auth.hydrate();
  const state = await auth.ensureSession();
  if (state === "none" || state === "rejected") {
    return navigateTo({ path: "/auth/login", query: { redirect: to.fullPath } });
  }
  // "transient": keep the session and let the page load; the layout shows a retry banner.
  // We deliberately do NOT redirect to /auth/login here (it would bounce back via the guest guard: a loop).
});
