// Cloudflare serves every deployment on a *.pages.dev (or *.workers.dev) address as well as the real domain.
// Those copies must never compete with successsecretbet.com in search. Used by server/middleware/preview-hosts.ts
// and the robots.txt route.

const PLATFORM_HOST = /(^|\.)(pages|workers)\.dev$/i;

/** Host name without port, lower-cased. */
export function bareHost(host: string | undefined | null): string {
  return String(host || "").trim().toLowerCase().replace(/:\d+$/, "");
}

/** True for Cloudflare platform addresses (*.pages.dev, *.workers.dev). */
export function isPlatformHost(host: string | undefined | null): boolean {
  return PLATFORM_HOST.test(bareHost(host));
}

/** The site's real https origin, or null when siteUrl is unset, http, localhost or itself a platform address. */
export function realSiteOrigin(siteUrl: string | undefined | null): string | null {
  try {
    const u = new URL(String(siteUrl || ""));
    if (u.protocol !== "https:") return null;
    if (isPlatformHost(u.hostname) || /^(localhost|127\.|0\.0\.0\.0)/.test(u.hostname)) return null;
    return u.origin;
  } catch {
    return null;
  }
}

export type PreviewHostAction = { kind: "none" } | { kind: "redirect"; location: string } | { kind: "noindex" };

/**
 * What to do with a request:
 * - real domain or local dev: nothing;
 * - platform address of a deployment that has a real domain (the production build's *.pages.dev alias):
 *   301 to the real domain for GET/HEAD, so this copy shares nothing with search engines and its responses
 *   never enter the page cache the real domain uses (otherwise a cached "noindex" could reach the real site);
 *   other methods just get noindex;
 * - platform address of a preview/staging build (siteUrl is itself a platform address): noindex.
 * Only the path and query of the request are reused, appended to a fixed origin, so this cannot redirect off-site.
 */
export function previewHostAction(host: string | undefined | null, url: string, method: string, siteUrl: string | undefined | null): PreviewHostAction {
  if (!isPlatformHost(host)) return { kind: "none" };
  const origin = realSiteOrigin(siteUrl);
  if (origin && (method === "GET" || method === "HEAD")) {
    const path = "/" + String(url || "/").replace(/^[\/\\]+/, "");
    return { kind: "redirect", location: origin + path };
  }
  return { kind: "noindex" };
}
