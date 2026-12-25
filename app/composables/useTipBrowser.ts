// Tips browsing state for /tips and /tips/vip: filters live in the URL (utils/tipFilters), the list is fetched per
// filter set with "Load more" paging, and facets (leagues with counts, tips per day) come from GET /tips/facets.
//
// - Only the newest request counts: each new filter set aborts the previous request and a stale response is ignored.
// - The current list stays visible while a new filter set loads (no skeleton flash while typing a search).
// Graceful fallbacks while the API catches up:
// - `search` rejected (400): retried without it and filtered on the client (loaded pages only).
// - facets missing: leagues come from the loaded tips (no counts) and no day is muted.
// The API's `view` orders the list: Upcoming soonest first, Results newest first, so "Load more" is plain paging.
import type { PaginatedTipsResponse, QueryTipsDto, Tip } from "~/types/tip";
import {
  parseFilters, toRouteQuery, patchFilters, toApiQuery, toFacetQuery, normalizeFacets, visibleInTab, matchesSearch,
  dayStrip, type TipFilters, type LeagueFacet,
} from "~/utils/tipFilters";
import { createLatestGate } from "~/utils/searchInput";

interface FirstLoad { items: Tip[]; total: number; last: number; teasers: PaginatedTipsResponse["teasers"]; f: TipFilters }

export function useTipBrowser(opts: { key: string; vipPage?: boolean; server?: boolean; limit?: number }) {
  const route = useRoute();
  const router = useRouter();
  const api = useApiServices();
  const auth = useAuthStore();
  const limit = opts.limit ?? 12;
  const now = Date.now();
  const searchUnsupported = useState("tips-search-unsupported", () => false);
  const facetsUnsupported = useState("tips-facets-unsupported", () => false);

  const filters = computed(() => parseFilters(route.query, now));
  /** Discrete changes push a history entry (back returns to the previous view); search typing replaces it. */
  function set(patch: Partial<TipFilters>, mode: "push" | "replace" = "push") {
    const query = toRouteQuery(patchFilters(filters.value, patch));
    if (JSON.stringify(query) === JSON.stringify(toRouteQuery(filters.value))) return;
    return router[mode]({ query });
  }
  const clearAll = () => set({ day: "", league: "", access: "", q: "", result: "" });

  // Non-members choosing VIP on /tips see the paywall (and teasers), not a list.
  const lockedVip = computed(() => !opts.vipPage && filters.value.access === "vip" && !auth.hasActiveVip);

  function apiQuery(f: TipFilters, page: number): QueryTipsDto {
    const q = toApiQuery(f, now, { page, limit, fixedVip: opts.vipPage });
    if (searchUnsupported.value) delete q.search;
    return q;
  }
  async function fetchPage(f: TipFilters, page: number, signal?: AbortSignal): Promise<PaginatedTipsResponse> {
    const fetcher = opts.vipPage ? api.tips.vip : api.tips.list;
    const q = apiQuery(f, page);
    try {
      return await fetcher(q, signal);
    } catch (e: any) {
      if (q.search && e?.response?.status === 400) {
        searchUnsupported.value = true;
        delete q.search;
        return fetcher(q, signal);
      }
      throw e;
    }
  }

  const gate = createLatestGate();
  async function loadFirst(): Promise<FirstLoad | null> {
    const f = filters.value;
    if (lockedVip.value) return { items: [], total: 0, last: 0, teasers: undefined, f };
    const req = gate.start();
    try {
      const r = await fetchPage(f, 1, req.signal);
      const out = { items: r.data, total: r.meta.total, last: r.meta.totalPages, teasers: r.teasers, f };
      return req.isCurrent() ? out : (data.value ?? null);
    } catch (e) {
      if (!req.isCurrent()) return data.value ?? null; // superseded: keep what is on screen
      throw e;
    }
  }

  const listKey = computed(() => JSON.stringify([apiQuery(filters.value, 1), lockedVip.value, searchUnsupported.value]));
  const { data, pending, error, refresh } = useAsyncData(opts.key, loadFirst, { watch: [listKey], server: opts.server ?? true });

  const extra = ref<Tip[]>([]);
  const next = ref(2);
  const loadingMore = ref(false);
  watch(data, () => { extra.value = []; next.value = 2; }, { immediate: true });
  const hasMore = computed(() => !!data.value && next.value <= data.value.last);
  async function more() {
    if (!data.value || loadingMore.value) return;
    const key = listKey.value;
    const page = next.value;
    loadingMore.value = true;
    try {
      const r = await fetchPage(data.value.f, page);
      if (key !== listKey.value || !data.value) return; // filters changed meanwhile
      extra.value.push(...r.data);
      next.value = page + 1;
    } finally { loadingMore.value = false; }
  }

  const loaded = computed(() => [...(data.value?.items ?? []), ...extra.value]);
  // filter what is shown by the filters it was loaded for, so the previous list stays put while the next one loads
  const shownFilters = computed(() => data.value?.f ?? filters.value);
  const localSearch = computed(() => searchUnsupported.value && !!shownFilters.value.q);
  const tips = computed(() => loaded.value.filter((t) => visibleInTab(t, shownFilters.value) && (!localSearch.value || matchesSearch(t, shownFilters.value.q))));
  const total = computed<number | null>(() => {
    if (!data.value) return null;
    if (localSearch.value) return tips.value.length;
    return Math.max(0, data.value.total - (loaded.value.length - tips.value.length));
  });
  /** a new filter set is loading while the previous list is still shown */
  const refreshing = computed(() => pending.value && !!data.value);

  // Facets, kept cheap so normal browsing stays far below the API rate limit:
  // - day counts only change with tab / league / access / search / result (not the chosen day), are fetched 250 ms
  //   after the last change, and are cached for a minute per query;
  // - league counts are fetched only while the league picker (popover or sheet) is open.
  const facetCache = new Map<string, { at: number; data: ReturnType<typeof normalizeFacets> }>();
  async function facet(q: QueryTipsDto, signal?: AbortSignal) {
    if (searchUnsupported.value) delete q.search;
    const key = JSON.stringify(q);
    const hit = facetCache.get(key);
    if (hit && Date.now() - hit.at < 60_000) return hit.data;
    const data = normalizeFacets(await api.tips.facets(q, signal));
    facetCache.set(key, { at: Date.now(), data });
    return data;
  }
  const facetFilters = computed(() => (opts.vipPage ? { ...filters.value, access: "vip" as const } : filters.value));
  const facetFail = (e: any) => { if ([400, 404, 405].includes(e?.response?.status)) facetsUnsupported.value = true; };

  const daysQueryKey = computed(() => JSON.stringify(toFacetQuery(facetFilters.value, "days", now)));
  const daysKey = ref(daysQueryKey.value);
  let daysTimer: ReturnType<typeof setTimeout> | null = null;
  watch(daysQueryKey, (k) => { if (daysTimer) clearTimeout(daysTimer); daysTimer = setTimeout(() => (daysKey.value = k), 250); });
  onScopeDispose(() => { if (daysTimer) clearTimeout(daysTimer); });
  const daysGate = createLatestGate();
  const { data: dayFacets } = useAsyncData<Record<string, number> | null>(opts.key + "-days", async (): Promise<Record<string, number> | null> => {
    if (facetsUnsupported.value || lockedVip.value) return null;
    const req = daysGate.start();
    try {
      const r = await facet(JSON.parse(daysKey.value), req.signal);
      return req.isCurrent() ? r.days : ((dayFacets.value as Record<string, number> | null) ?? null);
    } catch (e) {
      if (!req.isCurrent()) return (dayFacets.value as Record<string, number> | null) ?? null;
      facetFail(e);
      return null;
    }
  }, { watch: [daysKey, () => auth.hasActiveVip], server: false, lazy: true });

  const leaguePickerOpen = ref(false);
  const leaguesGate = createLatestGate();
  const leagueQueryKey = computed(() => (leaguePickerOpen.value ? JSON.stringify(toFacetQuery(facetFilters.value, "leagues", now)) : ""));
  const { data: leagueFacets } = useAsyncData<LeagueFacet[] | null>(opts.key + "-leagues", async (): Promise<LeagueFacet[] | null> => {
    if (!leagueQueryKey.value || facetsUnsupported.value || lockedVip.value) return (leagueFacets.value as LeagueFacet[] | null) ?? null;
    const req = leaguesGate.start();
    try {
      const r = await facet(JSON.parse(leagueQueryKey.value), req.signal);
      return req.isCurrent() ? r.leagues : ((leagueFacets.value as LeagueFacet[] | null) ?? null);
    } catch (e) {
      if (!req.isCurrent()) return (leagueFacets.value as LeagueFacet[] | null) ?? null;
      facetFail(e);
      return null;
    }
  }, { watch: [leagueQueryKey], server: false, lazy: true, immediate: false });

  const dayCounts = computed<Record<string, number> | null>(() => dayFacets.value ?? null);
  const leagues = computed<LeagueFacet[]>(() => {
    let list: LeagueFacet[] = leagueFacets.value ?? [];
    if (!leagueFacets.value) {
      const m = new Map<string, LeagueFacet>();
      for (const t of loaded.value) if (!m.has(t.league)) m.set(t.league, { name: t.league, country: t.country, count: 0 });
      list = [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
    }
    const cur = filters.value.league;
    if (cur && !list.some((l) => l.name === cur)) list = [{ name: cur, count: 0 }, ...list];
    return list;
  });
  const countsKnown = computed(() => !!dayFacets.value);
  const leagueCountsKnown = computed(() => !!leagueFacets.value);
  const days = computed(() => dayStrip(filters.value.tab, now));
  const teasers = computed(() => data.value?.teasers ?? []);

  return { filters, set, clearAll, now, tips, total, data, pending, refreshing, error, refresh, more, hasMore, loadingMore, lockedVip, dayCounts, countsKnown, leagueCountsKnown, setLeaguePicker: (o: boolean) => (leaguePickerOpen.value = o), leagues, days, teasers, localSearch };
}
