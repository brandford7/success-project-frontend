import { bearerFrom, isUuid } from "../../../utils/promo-proxy";
import { isPlacement } from "../../../utils/promotions";
import { promoUpstream } from "../../utils/promoUpstream";

// GET /promo/list?placement=&tipId= -> GET <apiBase>/promotions, with the visitor's IP and country (trusted headers)
// and the browser's Bearer token (the API's VIP rule). Never cached: the answer depends on the viewer.
export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "private, no-store");
  const q = getQuery(event);
  if (!isPlacement(q.placement)) throw createError({ statusCode: 400, statusMessage: "Bad placement" });
  const { apiBase, headers } = promoUpstream(event);
  const auth = bearerFrom(getRequestHeader(event, "authorization"));
  const params = new URLSearchParams({ placement: q.placement });
  if (isUuid(q.tipId)) params.set("tipId", q.tipId);
  try {
    const res = await fetch(`${apiBase}/promotions?${params}`, {
      headers: { ...headers, Accept: "application/json", ...(auth ? { Authorization: auth } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    setResponseStatus(event, res.status);
    const retry = res.headers.get("retry-after");
    if (retry) event.node.res.setHeader("retry-after", retry);
    if (!res.ok) return { placement: q.placement, items: [] };
    return await res.json();
  } catch {
    setResponseStatus(event, 502);
    return { placement: q.placement, items: [] };
  }
});
