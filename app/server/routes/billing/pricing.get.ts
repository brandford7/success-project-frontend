import { promoUpstream } from "../../utils/promoUpstream";

// GET /billing/pricing?currency= -> GET <apiBase>/subscriptions/pricing, with the visitor's IP and country (trusted
// X-SSR-* headers, the same as the promotion routes), so the VIP page can default to the visitor's currency when it
// is loaded in the browser. No cookies or tokens are forwarded. Never cached: the answer depends on the country.
const CURRENCY = /^[A-Z]{3}$/;

export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "private, no-store");
  const q = getQuery(event);
  const currency = typeof q.currency === "string" && CURRENCY.test(q.currency) ? q.currency : "";
  const { apiBase, headers } = promoUpstream(event);
  const params = new URLSearchParams(currency ? { currency } : {});
  try {
    const res = await fetch(`${apiBase}/subscriptions/pricing${currency ? `?${params}` : ""}`, {
      headers: { ...headers, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw createError({ statusCode: res.status === 429 ? 429 : 502, statusMessage: "Pricing unavailable" });
    return await res.json();
  } catch (e: any) {
    if (e?.statusCode) throw e;
    throw createError({ statusCode: 502, statusMessage: "Pricing unavailable" });
  }
});
