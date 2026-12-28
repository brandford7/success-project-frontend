import { sanitizeViews } from "../../../utils/promo-proxy";
import { promoUpstream } from "../../utils/promoUpstream";

// POST /promo/views -> POST <apiBase>/promotions/views (at most 20 checked items), with the visitor's trusted IP so
// the API's per-visitor throttle applies. The status is passed through (204, or 429 with Retry-After).
export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "no-store");
  let body: unknown = null;
  try { body = await readBody(event); } catch { body = null; }
  const items = sanitizeViews(body);
  if (!items.length) { setResponseStatus(event, 204); return null; }
  const { apiBase, headers } = promoUpstream(event);
  try {
    const res = await fetch(`${apiBase}/promotions/views`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
      signal: AbortSignal.timeout(8000),
    });
    const retry = res.headers.get("retry-after");
    if (retry) event.node.res.setHeader("retry-after", retry);
    setResponseStatus(event, res.status === 204 || res.status === 429 ? res.status : res.ok ? 204 : 502);
  } catch {
    setResponseStatus(event, 502);
  }
  return null;
});
