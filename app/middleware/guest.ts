import { readSession } from "~/utils/session";

// Reads the stored session directly (does not hydrate the store, so SSR pages still hydrate cleanly).
// A stale token cannot loop: the dashboard guard clears the session on a definitive refresh rejection and
// keeps it (without redirecting) on transient failures.
export default defineNuxtRouteMiddleware(() => {
  if (import.meta.server) return;
  if (readSession()?.refreshToken) return navigateTo("/dashboard", { replace: true });
});
