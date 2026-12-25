import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import { createRefresher, RefreshFailedError, sleep, parseRetryAfter } from "~/utils/refresh";
import { withLock, readCooldown, writeCooldown } from "~/utils/session";

declare module "axios" {
  interface AxiosRequestConfig {
    /** do not attempt token refresh / auth header on this call */
    skipAuthRefresh?: boolean;
    /** allow retry on 409 even for POST (serialization conflicts) */
    retryConflict?: boolean;
    _retried?: boolean;
    _raRetried?: boolean;
    _conflictRetries?: number;
  }
}

const IDEMPOTENT = new Set(["get", "head", "put", "delete", "options"]);

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  // NOT at plugin init: restoring the session before hydration would make the client DOM differ from the
  // (logged-out, cacheable) SSR HTML. Hydrate after the app is mounted instead.
  // `app:mounted` is NOT late enough: pages with an async setup (top-level await) are hydrated later, inside <Suspense>,
  // so a session restored at app:mounted changed `auth.*` while such a page was still hydrating (hydration mismatch and a
  // blank premium-tip page for signed-in VIPs). `app:suspense:resolve` fires once the initial page has hydrated.
  let sessionRestored = false;
  nuxtApp.hook("app:suspense:resolve", () => {
    if (sessionRestored || !import.meta.client) return;
    sessionRestored = true;
    authStore.hydrate();
    if (authStore.refreshToken) authStore.fetchUser(); // refresh the user snapshot from the server
  });

  const api: AxiosInstance = axios.create({
    baseURL: config.public.apiBase as string,
    headers: { "Content-Type": "application/json" },
    timeout: 20000,
  });

  // raw client for the refresh call itself (no interceptors => no loops)
  const raw = axios.create({ baseURL: config.public.apiBase as string, timeout: 15000 });

  const refresh = createRefresher({
    getRefreshToken: () => authStore.getLatestRefreshToken(),
    getAccessToken: () => authStore.token,
    callRefresh: async (rt) => (await raw.post("/auth/refresh", { refreshToken: rt })).data,
    onTokens: (t) => authStore.setSession(t),
    lock: withLock,
    readCooldown,
    writeCooldown,
  });

  // foreground / back online: the only automatic events allowed to retry after the attempts are exhausted
  if (import.meta.client) {
    const wake = () => { if (authStore.sessionTransient) authStore.ensureSession(true); };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
  }

  // Server-side rendering only: the shared secret (private runtime config, never in the browser bundle, HTML or
  // payload) and the visitor's IP, so the API limits each visitor rather than the Nuxt server as one IP.
  let ssrHeaders: Record<string, string> = {};
  if (import.meta.server) {
    const event = useRequestEvent();
    ssrHeaders = buildSsrHeaders({
      isServer: true,
      secret: String((config as any).ssrProxySecret || ""),
      headers: (event?.node.req.headers ?? {}) as Record<string, string | string[] | undefined>,
      remoteAddress: event?.node.req.socket?.remoteAddress,
    });
  }

  // After a 429 the API says how long to wait (Retry-After). Short waits hold back later reads instead of firing
  // them into the same limit; longer ones surface a friendly message (utils/errors.ts).
  let blockedUntil = 0;

  api.interceptors.request.use(async (cfg: InternalAxiosRequestConfig) => {
    if (import.meta.server) for (const [k, v] of Object.entries(ssrHeaders)) cfg.headers[k] = v;
    if (import.meta.client && IDEMPOTENT.has((cfg.method || "get").toLowerCase())) {
      const wait = blockedUntil - Date.now();
      if (wait > 0 && wait <= 10_000) await sleep(wait);
    }
    if (cfg.skipAuthRefresh) return cfg;
    if (import.meta.client && !nuxtApp.isHydrating) authStore.hydrate();
    // Proactive refresh shortly before expiry (30s skew)
    if (authStore.refreshToken && (!authStore.token || Date.now() > authStore.tokenExpiresAt - 30_000)) {
      try {
        await refresh(authStore.token);
      } catch {
        /* handled on 401 */
      }
    }
    if (authStore.token) cfg.headers.Authorization = `Bearer ${authStore.token}`;
    return cfg;
  });

  api.interceptors.response.use(
    (r) => r,
    async (error) => {
      const cfg = error.config;
      const status = error.response?.status;
      if (!cfg) return Promise.reject(error);

      // 409: retry with small backoff (idempotent verbs, or explicitly opted in)
      if (status === 409 && (IDEMPOTENT.has((cfg.method || "get").toLowerCase()) || cfg.retryConflict)) {
        cfg._conflictRetries = (cfg._conflictRetries || 0) + 1;
        if (cfg._conflictRetries <= 2) {
          await sleep(120 * cfg._conflictRetries + Math.random() * 80);
          return api(cfg);
        }
      }

      // 429 / 503: honour Retry-After once for idempotent calls when it is short; otherwise surface it (no retry storm)
      if (status === 429 || status === 503) {
        const h = error.response?.headers;
        const ra = parseRetryAfter(h?.["retry-after"] ?? h?.["retry-after-short"]);
        error.retryAfterMs = ra;
        if (ra !== null && import.meta.client) blockedUntil = Math.max(blockedUntil, Date.now() + ra);
      }
      if ((status === 429 || status === 503) && IDEMPOTENT.has((cfg.method || "get").toLowerCase()) && !cfg._raRetried) {
        const ra = error.retryAfterMs as number | null;
        if (ra !== null && ra <= 10_000) {
          cfg._raRetried = true;
          await sleep(ra + Math.random() * 250);
          return api(cfg);
        }
      }

      if (status === 401 && !cfg.skipAuthRefresh && !cfg._retried && authStore.getLatestRefreshToken()) {
        cfg._retried = true;
        const stale = (cfg.headers?.Authorization as string | undefined)?.replace("Bearer ", "") ?? null;
        try {
          const fresh = await refresh(stale);
          cfg.headers.Authorization = `Bearer ${fresh}`;
          return api(cfg);
        } catch (e) {
          // log out only when the refresh itself was rejected (not on network errors)
          if (e instanceof RefreshFailedError && [400, 401, 403].includes(e.status ?? 0)) {
            authStore.forceLogout(true);
          }
          return Promise.reject(error);
        }
      }
      return Promise.reject(error);
    },
  );

  return { provide: { api, refreshSession: refresh } };
});
