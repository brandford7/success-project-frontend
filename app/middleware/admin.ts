export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return;
  const auth = useAuthStore();
  auth.hydrate();
  const state = await auth.ensureSession();
  if (state === "none" || state === "rejected") {
    return navigateTo({ path: "/auth/login", query: { redirect: to.fullPath } });
  }
  // The server-verified /users/me answer is the authority, never the localStorage snapshot.
  const ok = await auth.fetchUser();
  if (!ok) {
    return abortNavigation(createError({ statusCode: 503, message: "Could not verify your permissions. Check your connection and retry." }));
  }
  if (!auth.isAdmin) return navigateTo("/");
});
