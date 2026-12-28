
/**
 * Public, honest track record: totals and the last (up to) 10 settled tips from ONE call, GET /tips/record
 * (free tips, or every tier for VIP members). Nothing is padded or rounded up; no percentage is shown below 30 settled tips.
 * Every panel on a page shares one request (same key), and results are kept for a minute across pages.
 * Until the API has /tips/record (404), it falls back to the three per-status lists.
 */
export function useTrackRecord() {
  const api = useApiServices();
  const auth = useAuthStore();
  const access = computed(() => (auth.hasActiveVip ? "all" : "free"));
  const fallback = useState("track-record-legacy", () => false);
  const cache = useState<Record<string, { at: number; data: ReturnType<typeof recordFromApi> }>>("track-record-cache", () => ({}));
  return useAsyncData(
    () => `track-record-${access.value}`,
    async () => {
      const key = access.value;
      const hit = cache.value[key];
      if (hit && Date.now() - hit.at < 60_000) return hit.data; // home -> tips -> pricing does not refetch
      let data: ReturnType<typeof recordFromApi> | null = null;
      if (!fallback.value) {
        try {
          data = recordFromApi(await api.tips.record({ access: key, limit: 10 }));
        } catch (e: any) {
          if (e?.response?.status !== 404) throw e;
          fallback.value = true;
        }
      }
      data ??= await loadRecord((status) => api.tips.list({ status: status as any, page: 1, limit: 10 }));
      cache.value[key] = { at: Date.now(), data };
      return data;
    },
    // Rendered on the server too (SEO audit finding 3). The server render is anonymous ("free"), and the session is only
    // restored after hydration (plugins/api.ts), so the key matches the payload; a VIP's "all" record loads afterwards.
    { lazy: true },
  );
}

export function recordSentence(stats: any): string | null {
  if (!stats || !stats.settled) return null;
  const won = stats.won ?? 0, lost = stats.lost ?? 0, voided = stats.voided ?? 0, n = stats.settled;
  const base = `${won} won, ${lost} lost, ${voided} void from ${n} settled ${n === 1 ? "tip" : "tips"}.`;
  return n >= 30 && typeof stats.winRate === "number" ? `${base} Won ${Math.round(stats.winRate)}% of settled tips.` : base;
}
