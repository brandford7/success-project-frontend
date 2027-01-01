import { bearerFrom, isUuid } from "../../../utils/promo-proxy";
import { isBookingPlacement } from "../../../utils/booking";
import { promoUpstream } from "../../utils/promoUpstream";

// GET /promo/booking?placement=&tipId= -> GET <apiBase>/promotions/booking-codes, with the visitor's IP and country
// (trusted headers) and the browser's Bearer token (VIP codes only reach VIP members). Never cached.
export default defineEventHandler(async (event) => {
  setHeader(event, "cache-control", "private, no-store");
  const q = getQuery(event);
  if (!isBookingPlacement(q.placement)) throw createError({ statusCode: 400, statusMessage: "Bad placement" });
  const { apiBase, headers } = promoUpstream(event);
  const auth = bearerFrom(getRequestHeader(event, "authorization"));
  const params = new URLSearchParams({ placement: q.placement });
  if (isUuid(q.tipId)) params.set("tipId", q.tipId);
  try {
    const res = await fetch(`${apiBase}/promotions/booking-codes?${params}`, {
      headers: { ...headers, Accept: "application/json", ...(auth ? { Authorization: auth } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    setResponseStatus(event, res.status);
    if (!res.ok) return { placement: q.placement, slips: [] };
    return await res.json();
  } catch {
    setResponseStatus(event, 502);
    return { placement: q.placement, slips: [] };
  }
});
