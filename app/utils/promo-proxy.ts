// Same-origin promotion routes on the Nuxt server (app/server/routes/promo/*, app/server/routes/go/[slug].get.ts).
// The API is not behind Cloudflare, so it only trusts the visitor country and IP when the Nuxt server forwards them
// with X-SSR-Auth (backend/PROMOTIONS_API.md, "Visitor country and calling through the Nuxt server").
// Pure helpers only (no Nuxt/Nitro auto-imports), so Vitest imports this file directly.
import { isClickPlacement, isPlacement, type ViewItem } from "./promotions";

export const SLUG = /^[a-z0-9-]{1,60}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/**
 * The contract's click URL (`/api/go/<slug>?p=..&t=..`) -> the site's own redirect route (`/go/<slug>?p=..&t=..`).
 * Only `p` and `t` are kept. Anything else (another path, a bad slug, an absolute URL) -> "" (no link).
 */
export function siteClickPath(clickUrl: unknown): string {
  if (typeof clickUrl !== "string" || !clickUrl.startsWith("/api/go/") || /[\s\\]/.test(clickUrl)) return "";
  let u: URL;
  try { u = new URL(clickUrl, "http://x"); } catch { return ""; }
  if (u.origin !== "http://x") return "";
  const slug = u.pathname.slice("/api/go/".length);
  if (!SLUG.test(slug)) return "";
  return `/go/${slug}${goQuery(u.searchParams.get("p"), u.searchParams.get("t"))}`;
}

/** `?p=<placement>&t=<uuid>` with only valid values (the API ignores bad ones anyway). */
export function goQuery(p: unknown, t: unknown): string {
  const q = new URLSearchParams();
  if (isClickPlacement(p)) q.set("p", p);
  if (isUuid(t)) q.set("t", t);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * Where /go may send the browser: an absolute https URL (the affiliate URL), or a URL on the site's own origin
 * (the API's `<FRONTEND_URL>/bookmakers` fallback). Anything else (http elsewhere, javascript:, relative, a
 * look-alike host such as `https://site.example.evil`) -> null.
 */
export function safeGoLocation(location: string | null | undefined, siteUrl: string | null | undefined): string | null {
  if (!location || /[\s\\]/.test(location) || location.length > 4096) return null;
  let u: URL;
  try { u = new URL(location); } catch { return null; }
  if (u.username || u.password) return null;
  if (u.protocol === "https:") return u.toString();
  try {
    if (siteUrl && u.origin === new URL(siteUrl).origin) return u.toString();
  } catch { /* no site URL configured */ }
  return null;
}

/** The redirect /go answers with: the API's Location when it is a 3xx with an allowed Location, else /bookmakers. */
export function goTarget(res: { status: number; location: string | null } | null, siteUrl: string | null | undefined): string {
  if (!res || res.status < 300 || res.status > 399) return "/bookmakers";
  return safeGoLocation(res.location, siteUrl) ?? "/bookmakers";
}

/** Body of POST /promo/views -> at most 20 unique, well-formed items (empty = nothing to send). */
export function sanitizeViews(body: unknown): ViewItem[] {
  const list = Array.isArray((body as any)?.items) ? (body as any).items : [];
  const out: ViewItem[] = [];
  const seen = new Set<string>();
  for (const v of list) {
    if (!isUuid(v?.partnerId) || !isPlacement(v?.placement)) continue;
    const k = `${v.partnerId}:${v.placement}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ partnerId: v.partnerId, placement: v.placement });
    if (out.length >= 20) break;
  }
  return out;
}

/** A browser's Authorization header, forwarded only when it is a plain Bearer token. */
export function bearerFrom(v: string | string[] | undefined | null): string {
  const s = String((Array.isArray(v) ? v[0] : v) ?? "");
  return /^Bearer [A-Za-z0-9._~+/=-]{10,4096}$/.test(s) ? s : "";
}
