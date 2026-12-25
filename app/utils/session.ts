/** Persisted session snapshot: refresh token + small user snapshot only. Access token lives in memory. */
export const SESSION_KEY = "ssb.session.v1";
const CHANNEL = "ssb-auth";

export interface StoredSession {
  refreshToken: string;
  user?: any;
}

export function readSession(): StoredSession | null {
  if (!import.meta.client) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(s: StoredSession | null) {
  if (!import.meta.client) return;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage blocked: session lasts for this tab only */
  }
}

export function openChannel(): BroadcastChannel | null {
  if (!import.meta.client || typeof BroadcastChannel === "undefined") return null;
  return new BroadcastChannel(CHANNEL);
}

export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = import.meta.client ? (navigator as any).locks : null;
  if (locks?.request) return locks.request("ssb-token-refresh", fn);
  return fn();
}

const CD_KEY = "ssb.refresh.cooldown.v1";
export function readCooldown(): { until: number; failures: number } | null {
  if (!import.meta.client) return null;
  try {
    const raw = localStorage.getItem(CD_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function writeCooldown(c: { until: number; failures: number } | null) {
  if (!import.meta.client) return;
  try {
    if (c) localStorage.setItem(CD_KEY, JSON.stringify(c));
    else localStorage.removeItem(CD_KEY);
  } catch {
    /* ignore */
  }
}
