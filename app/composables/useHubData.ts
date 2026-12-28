// Data for the landing pages (/tips/today, /results, /tips/leagues, league and market hubs). Everything is fetched on
// the server (the pages are cached like /tips, swr 60) as the anonymous free tier, so Google and visitors see the same
// lists. Graceful fallbacks while an older API is deployed:
// - `market` rejected (400): the list is fetched without it and narrowed on the server with marketOfTip.
// - no /tips/teasers (404): no locked teaser rows.
// - no `markets` in the facets: the per-market record is hidden (never shown as zeros).
import type { PaginatedTipsResponse, QueryTipsDto, Tip } from "~/types/tip";
import { normalizeFacets, ymd, type LeagueFacet } from "~/utils/tipFilters";
import { marketOfTip, recordFromFacets, type HubRecord, type MarketKey } from "~/utils/hubs";

export interface HubFacets { leagues: LeagueFacet[]; markets: { market: string; count: number }[] | null; total: number | null; days: Record<string, number> }
export type HubTeaser = Pick<Tip, "id" | "match" | "league" | "kickoffTime" | "status">;

/** One "now" per page render, shared by server and hydration (labels like "Today" must match). */
export function useHubNow(key: string) {
  return useState<number>(`hub-now:${key}`, () => Date.now()).value;
}

export function useHubApi() {
  const api = useApiServices();

  async function facets(q: QueryTipsDto): Promise<HubFacets> {
    const raw: any = await api.tips.facets({ ...q, isVip: false });
    const n = normalizeFacets(raw);
    const markets = Array.isArray(raw?.markets)
      ? raw.markets.map((m: any) => ({ market: String(m?.market ?? ""), count: Number(m?.count ?? 0) || 0 })).filter((m: { market: string }) => m.market)
      : null;
    return { leagues: n.leagues, days: n.days, total: n.total, markets };
  }

  /** Free tips for a filter set; `market` falls back to client narrowing when the API does not know it. */
  async function list(q: QueryTipsDto, market?: MarketKey): Promise<PaginatedTipsResponse> {
    const base: QueryTipsDto = { ...q, isVip: false };
    if (!market) return api.tips.list(base);
    try {
      return await api.tips.list({ ...base, market });
    } catch (e: any) {
      if (e?.response?.status !== 400) throw e;
      const r = await api.tips.list({ ...base, page: 1, limit: 100 });
      const data = r.data.filter((t) => marketOfTip(t) === market).slice(0, q.limit ?? 20);
      return { data, meta: { total: data.length, page: 1, limit: q.limit ?? 20, totalPages: 1 } };
    }
  }

  async function teasers(q: { startDate?: string; endDate?: string; league?: string; limit?: number }): Promise<HubTeaser[]> {
    try {
      return (await api.tips.teasers(q)).data ?? [];
    } catch {
      return []; // optional extra: an API without /tips/teasers simply shows none
    }
  }

  /**
   * Record from three facets calls (won / lost / void). `sinceDays` limits it to kickoffs from that many days ago.
   * Any failed call rejects: a failure is shown as "could not load", never as a 0-0 record.
   */
  async function record(extra: QueryTipsDto = {}, sinceDays?: number, now = Date.now()): Promise<HubRecord> {
    const q: QueryTipsDto = { ...extra, view: "results" };
    if (sinceDays) q.startDate = ymd(now, -sinceDays);
    const [won, lost, voided] = await Promise.all((["won", "lost", "void"] as const).map((status) => facets({ ...q, status: status as any })));
    return recordFromFacets(won!, lost!, voided!);
  }

  return { facets, list, teasers, record };
}
