import { SLUG, goQuery, goTarget } from "../../../utils/promo-proxy";
import { promoUpstream } from "../../utils/promoUpstream";

// GET /go/:slug?p=&t= : the affiliate click. Asks the API (which records the click with the visitor's trusted IP
// and country) without following its redirect, then answers with our own 302 to the API's Location when it is an
// absolute https URL or on this site. Unknown slug, API down or a missing/unsafe Location -> /bookmakers.
// No cookies are forwarded either way.
export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "no-store");
  setHeader(event, "x-robots-tag", "noindex, nofollow");
  setHeader(event, "referrer-policy", "no-referrer");
  const slug = String(getRouterParam(event, "slug") ?? "");
  const { apiBase, siteUrl, headers } = promoUpstream(event);
  let res: { status: number; location: string | null } | null = null;
  if (SLUG.test(slug)) {
    const q = getQuery(event);
    try {
      const r = await fetch(`${apiBase}/go/${slug}${goQuery(q.p, q.t)}`, { headers, redirect: "manual", signal: AbortSignal.timeout(8000) });
      res = { status: r.status, location: r.headers.get("location") };
    } catch {
      res = null;
    }
  }
  return sendRedirect(event, goTarget(res, siteUrl), 302);
});
