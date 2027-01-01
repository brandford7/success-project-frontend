// A notification tap leaves its target here (see public/sw.js, notificationclick). Must match sw-rules.js.
export const NAV_CACHE = "ssb-nav";
export const PENDING_NAV_KEY = "/__pending-nav";
export const PENDING_NAV_MAX_AGE_MS = 2 * 60 * 1000;

const safePath = (u: unknown): u is string => typeof u === "string" && u.length <= 2048 && /^\/(?![/\\])/.test(u) && !/[\u0000-\u001f\u007f\\]/.test(u);

/**
 * Reads and clears the pending notification target. Returns the path to open, or null when there is none,
 * it is older than two minutes, unsafe, or the app is already on it.
 */
export async function consumePendingNav(currentPath: string, now = Date.now(), store: CacheStorage | undefined = globalThis.caches): Promise<string | null> {
  if (!store) return null;
  try {
    const cache = await store.open(NAV_CACHE);
    const res = await cache.match(PENDING_NAV_KEY);
    if (!res) return null;
    await cache.delete(PENDING_NAV_KEY);
    const { url, t } = (await res.json()) as { url?: unknown; t?: unknown };
    if (!safePath(url) || typeof t !== "number" || now - t > PENDING_NAV_MAX_AGE_MS || now < t - 60_000) return null;
    return url === currentPath ? null : url;
  } catch {
    return null;
  }
}

/** Drops the pending target, e.g. once a NAVIGATE message from the worker has already opened it. */
export async function clearPendingNav(store: CacheStorage | undefined = globalThis.caches): Promise<void> {
  try {
    if (store) await (await store.open(NAV_CACHE)).delete(PENDING_NAV_KEY);
  } catch {
    /* nothing to clear */
  }
}
