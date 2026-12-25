import { parseRetryAfter } from "./refresh";

/** Retry-After in ms from an API error (set by the API plugin, or read from the headers), or null. */
export function retryAfterMs(error: any): number | null {
  if (typeof error?.retryAfterMs === "number") return error.retryAfterMs;
  const h = error?.response?.headers;
  return parseRetryAfter(h?.["retry-after"] ?? h?.["retry-after-short"] ?? h?.get?.("retry-after"));
}

export const isRateLimited = (error: any) => error?.response?.status === 429;

/** "Too many requests" in plain words, with the wait when the API says how long. */
export function rateLimitMessage(error: any): string {
  const ms = retryAfterMs(error);
  const s = ms === null ? null : Math.max(1, Math.ceil(ms / 1000));
  const wait = s === null ? "a moment" : s < 60 ? `${s} ${s === 1 ? "second" : "seconds"}` : `${Math.ceil(s / 60)} ${Math.ceil(s / 60) === 1 ? "minute" : "minutes"}`;
  return `Too many requests right now. Please wait ${wait} and try again.`;
}

// Server internals (exception class names, stack-like text) are never shown to people.
const INTERNAL = /exception|error:|stack|sql|typeorm|econn|throttl/i;

export function apiMessage(error: any, fallback = "Something went wrong"): string {
  if (!error?.response) return "Network error. Check your connection and try again.";
  const status = error.response.status;
  if (status === 429) return rateLimitMessage(error);
  if (status >= 500) return "Our server had a problem. Please try again in a moment.";
  const m = error.response.data?.message;
  const text = Array.isArray(m) ? m.join(", ") : typeof m === "string" ? m : "";
  return text && !INTERNAL.test(text) ? text : fallback;
}
