/**
 * Token-refresh coordinator (framework agnostic so it can be unit tested).
 *
 * Guarantees:
 *  - one in-flight refresh per tab, shared by every concurrent 401
 *  - one refresh at a time across tabs (injected `lock`, Web Locks API in the browser)
 *  - inside the lock we always read the NEWEST refresh token from shared storage,
 *    so a token rotated by another tab is never replayed (reuse detection safe)
 *  - if another tab already refreshed while we waited for the lock, we reuse its
 *    access token instead of rotating again
 */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RefreshDeps {
  getRefreshToken: () => string | null;
  getAccessToken: () => string | null;
  /** calls backend POST /auth/refresh */
  callRefresh: (refreshToken: string) => Promise<TokenPair>;
  onTokens: (t: TokenPair) => void;
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
  /** shared (cross-tab) cooldown state, e.g. localStorage; read on every call so all tabs see the same one */
  readCooldown?: () => Cooldown | null;
  writeCooldown?: (c: Cooldown | null) => void;
  now?: () => number;
  random?: () => number;
}

export interface Cooldown {
  until: number; // epoch ms: no automatic refresh before this
  failures: number; // consecutive transient failures
}

export const MAX_AUTO_ATTEMPTS = 3; // per cooldown window; then wait for user action / online / foreground
export const BACKOFF_BASE_MS = 2000;
export const BACKOFF_CAP_MS = 60_000;
export const RETRY_AFTER_CAP_MS = 5 * 60_000;

/** Parse a Retry-After header (delta-seconds or HTTP-date) into milliseconds, or null. Capped. */
export function parseRetryAfter(value: unknown, now = Date.now()): number | null {
  if (value == null) return null;
  const v = String(value).trim();
  if (!v) return null;
  let ms: number;
  if (/^\d+$/.test(v)) ms = Number(v) * 1000;
  else {
    const t = Date.parse(v);
    if (Number.isNaN(t)) return null;
    ms = t - now;
  }
  return Math.min(Math.max(ms, 0), RETRY_AFTER_CAP_MS);
}

/** Exponential backoff with full-ish jitter and a hard cap. failures >= 1. */
export function backoffMs(failures: number, random = Math.random): number {
  const exp = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, failures - 1));
  return Math.round(exp * (0.5 + random() * 0.5));
}

export class RefreshFailedError extends Error {
  status?: number;
  /** epoch ms when automatic retries resume (cooling down), if applicable */
  retryAt?: number;
  /** true when automatic attempts are exhausted: only a user action / online / foreground event retries */
  blocked?: boolean;
  constructor(status?: number, retryAt?: number, blocked?: boolean) {
    super("Session refresh failed");
    this.status = status;
    this.retryAt = retryAt;
    this.blocked = blocked;
  }
}

export function createRefresher(deps: RefreshDeps) {
  let inflight: Promise<string> | null = null;
  const lock = deps.lock ?? (<T>(fn: () => Promise<T>) => fn());
  const now = deps.now ?? Date.now;
  const rnd = deps.random ?? Math.random;

  /**
   * @param staleAccessToken the token that produced the 401 (or null)
   * @param opts.force user action / online / foreground event: bypass the cooldown (still never in parallel)
   */
  return function refresh(staleAccessToken: string | null, opts: { force?: boolean } = {}): Promise<string> {
    if (inflight) return inflight;
    inflight = lock(async () => {
      const current = deps.getAccessToken();
      // another tab / request already replaced the token we failed with
      if (current && current !== staleAccessToken) return current;
      const rt = deps.getRefreshToken();
      if (!rt) throw new RefreshFailedError();
      // shared cooldown: read INSIDE the lock so a tab that waited sees the failure another tab just recorded
      const cd = deps.readCooldown?.() ?? null;
      if (cd && !opts.force) {
        if (cd.failures >= MAX_AUTO_ATTEMPTS) throw new RefreshFailedError(undefined, cd.until, true);
        if (now() < cd.until) throw new RefreshFailedError(undefined, cd.until, false);
      }
      try {
        const t = await deps.callRefresh(rt);
        deps.writeCooldown?.(null);
        deps.onTokens(t);
        return t.accessToken;
      } catch (e: any) {
        const status = e?.response?.status ?? e?.status;
        if (isDefinitiveRejection(status)) {
          deps.writeCooldown?.(null);
          throw new RefreshFailedError(status);
        }
        // transient (network, 429, 5xx): record a shared cooldown; honour Retry-After, else exponential backoff + jitter
        const failures = (opts.force ? 0 : cd?.failures ?? 0) + 1;
        const ra = parseRetryAfter(e?.response?.headers?.["retry-after"] ?? e?.response?.headers?.get?.("retry-after"), now());
        const wait = Math.max(ra ?? 0, backoffMs(failures, rnd));
        const next = { until: now() + wait, failures };
        deps.writeCooldown?.(next);
        throw new RefreshFailedError(status, next.until, failures >= MAX_AUTO_ATTEMPTS);
      }
    }).finally(() => {
      inflight = null;
    });
    return inflight;
  };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Only these answers from /auth/refresh mean "this session is gone" (invalid, expired, reused/revoked). */
export const isDefinitiveRejection = (status?: number | null) => status === 400 || status === 401 || status === 403;

export type SessionState = "ok" | "none" | "transient" | "rejected";

/**
 * Decide what the app should do about the session without ever treating a transient failure
 * (network, 5xx, 429, timeout) as a logout.
 */
export async function resolveSession(d: {
  hasAccess: () => boolean;
  hasRefresh: () => boolean;
  refresh: () => Promise<unknown>;
  onTransient?: (e: { retryAt?: number; blocked?: boolean }) => void;
}): Promise<SessionState> {
  if (d.hasAccess()) return "ok";
  if (!d.hasRefresh()) return "none";
  try {
    await d.refresh();
    return "ok";
  } catch (e: any) {
    if (isDefinitiveRejection(e?.status ?? e?.response?.status)) return "rejected";
    d.onTransient?.({ retryAt: e?.retryAt, blocked: e?.blocked });
    return "transient";
  }
}
