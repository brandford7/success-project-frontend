import { buildSsrHeaders } from "../../utils/ssr";
import { sitemapEntries, sitemapXml, type SitemapTip } from "../../utils/sitemap";

// Free tip pages (upcoming plus the most recent results), the hub pages, active tipster profiles and the static pages,
// each with lastmod.
// Data comes from the public API, called anonymously (VIP tips are never returned). Any API failure degrades to the
// static and hub pages instead of an error, so the sitemap itself never 5xxs.
const PAGE = 100;
const UPCOMING_PAGES = 2; // up to 200 upcoming tips
const RESULT_PAGES = 3; // up to 300 most recent results

export default defineEventHandler(async (event) => {
  const cfg = useRuntimeConfig(event);
  const site = String(cfg.public.siteUrl || "");
  const apiBase = String(cfg.public.apiBase || "").replace(/\/$/, "");
  const headers = buildSsrHeaders({
    isServer: true,
    secret: String((cfg as any).ssrProxySecret || ""),
    headers: event.node.req.headers as Record<string, string | string[] | undefined>,
    remoteAddress: event.node.req.socket?.remoteAddress,
  });
  const get = <T>(path: string, query: Record<string, string | number>) =>
    apiBase ? $fetch<T>(`${apiBase}${path}`, { query, headers, timeout: 8000 }).catch(() => null) : Promise.resolve(null);

  async function tips(view: "upcoming" | "results", pages: number): Promise<SitemapTip[]> {
    const out: SitemapTip[] = [];
    for (let page = 1; page <= pages; page++) {
      const r = await get<{ data?: SitemapTip[]; meta?: { totalPages?: number } }>("/tips", { view, page, limit: PAGE });
      if (!r?.data?.length) break;
      out.push(...r.data);
      if ((r.meta?.totalPages ?? 1) <= page) break;
    }
    return out;
  }

  const [upcoming, results, facets, tipsters] = await Promise.all([
    tips("upcoming", UPCOMING_PAGES),
    tips("results", RESULT_PAGES),
    get<{ leagues?: { league: string; count?: number }[] }>("/tips/facets", {}),
    // active tipster profiles only (suspended, pending and rejected ones 404 and are never listed)
    get<{ handle: string; lastmod: string }[]>("/tipsters/sitemap", {}),
  ]);
  const leagues = (facets?.leagues ?? []).filter((l) => l?.league && (l.count ?? 1) > 0).map((l) => l.league);

  setHeader(event, "content-type", "application/xml; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  return sitemapXml(site, sitemapEntries({ upcoming, results, leagues, tipsters: Array.isArray(tipsters) ? tipsters : [] }));
});
