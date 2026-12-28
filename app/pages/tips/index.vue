<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { nearestDayWithTips, dayLong, dayLabel } from "~/utils/tipFilters";

const config = useRuntimeConfig();
const auth = useAuthStore();
const api = useApiServices();
const route = useRoute();

useSeoMeta({
  title: "Football tips and predictions",
  description: "Today’s football tips with odds, kickoff times and a public record of every result. Free tips for everyone, premium picks for VIP members.",
  ogTitle: "Football tips and predictions | Success Secrets Bet",
});

// Filters live in the URL (shareable, back button works); see composables/useTipBrowser and utils/tipFilters.
const b = useTipBrowser({ key: "tips-list" });
const { filters, tips, total, data, pending, refreshing, error, refresh, more, hasMore, loadingMore, lockedVip, dayCounts, countsKnown, leagueCountsKnown, leagues, days, teasers, now } = b;
const nearest = computed(() => (dayCounts.value ? nearestDayWithTips(filters.value, dayCounts.value, now) : null));
const otherFilters = computed(() => !!(filters.value.league || filters.value.access || filters.value.result));
const emptyTitle = computed(() => {
  const f = filters.value;
  if (f.q) return `No tips match “${f.q}”`;
  if (f.day) return `No ${f.tab === "upcoming" ? "tips" : "results"} on ${dayLong(f.day)}`;
  return f.tab === "upcoming" ? "No upcoming tips match these filters" : "No results match these filters";
});
const emptyText = computed(() => {
  const f = filters.value;
  if (f.q) return "Check the spelling, or search for the other team.";
  if (!otherFilters.value && !f.day) return f.tab === "upcoming" ? "New tips are posted before kickoff." : "Settled tips appear here after full time.";
  return nearest.value ? `The nearest day with tips is ${dayLong(nearest.value)}.` : "Try another day or clear the filters.";
});

// predictions + auth-aware refetch (SSR renders the public free tier; VIP content needs the token)
const predicted = ref<Set<string>>(new Set());
const modalTip = ref<Tip | null>(null);
onMounted(async () => {
  auth.hydrate();
  if (!auth.isAuthenticated) return;
  if (await auth.ensureToken()) {
    refresh();
    try { predicted.value = new Set((await api.gamification.predictions(1, 100)).data.map((p) => p.tipId)); } catch {}
  }
});
function startPredict(t: Tip) {
  if (!auth.isAuthenticated) return navigateTo({ path: "/auth/login", query: { redirect: route.fullPath } });
  modalTip.value = t;
}
const markPredicted = (id: string) => predicted.value.add(id);

</script>

<template>
  <!-- page root is not a div: sections below are measured as sections (Hallmark render tier) -->
  <article>
    <section class="pitch-bg" aria-label="Page header">
      <div class="container-page py-5">
        <h1 class="text-3xl font-extrabold sm:text-4xl">Football tips</h1>
        <p class="hero-muted mt-1">Pre-match picks with odds. Every result stays on the record.</p>
      </div>
    </section>

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0">
        <TipsBrowseFilters :filters="filters" :days="days" :day-counts="dayCounts" :counts-known="countsKnown" :leagues="leagues" :league-counts-known="leagueCountsKnown" :total="lockedVip ? null : total" :refreshing="refreshing" :now="now" controls="tips-panel" @set="(p, m) => b.set(p, m)" @clear="b.clearAll()" @picker="b.setLeaguePicker" />

        <div id="tips-panel" role="tabpanel" :aria-labelledby="`tab-${filters.tab}`" class="mt-4" :aria-busy="pending">
          <template v-if="lockedVip">
            <UiPaywall title="VIP tips are for members" text="Subscribe to see premium picks, odds and the reasoning behind each one." />
          </template>
          <div v-else-if="pending && !data"><div class="overflow-hidden rounded-card border border-line bg-surface"><div v-for="i in 6" :key="i" class="flex gap-3 border-t border-line px-4 py-3 first:border-t-0"><div class="skeleton h-8 w-12" /><div class="flex-1 space-y-2"><div class="skeleton h-4 w-2/3" /><div class="skeleton h-4 w-1/2" /></div></div></div></div>
          <UiEmptyState v-else-if="error && !data" :title="isRateLimited(error) ? 'Too many requests' : 'The tips service did not answer'" :text="isRateLimited(error) ? rateLimitMessage(error) : 'Your session is safe. Check your connection and try again.'" icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
          <UiEmptyState v-else-if="!tips.length" :title="emptyTitle" :text="emptyText" :icon="filters.q ? 'search' : 'calendarDays'">
            <div class="flex flex-wrap gap-2">
              <UiButton v-if="filters.q" variant="secondary" @click="b.set({ q: '' })">Clear search</UiButton>
              <UiButton v-else-if="nearest && filters.day" variant="secondary" @click="b.set({ day: nearest })">See {{ dayLabel(nearest, now) }}</UiButton>
              <UiButton v-if="filters.day && !filters.q" variant="ghost" @click="b.set({ day: '' })">{{ filters.tab === "upcoming" ? "All upcoming" : "All results" }}</UiButton>
              <UiButton v-if="otherFilters" variant="ghost" @click="b.clearAll()">Clear filters</UiButton>
            </div>
          </UiEmptyState>
          <div v-else class="transition-opacity" :class="refreshing ? 'opacity-60' : ''">
            <TipsFixtureList :tips="tips" :order="filters.tab === 'upcoming' ? 'asc' : 'desc'" :day-level="2" :predicted="predicted" @predict="startPredict" />
            <UiAdSlot v-if="config.public.adsenseTipsSlot" :unit="config.public.adsenseTipsSlot" class="mt-4" />
          </div>
          <div v-if="hasMore && tips.length && !lockedVip" class="mt-6 text-center"><UiButton variant="secondary" :loading="loadingMore" @click="more">Load more tips</UiButton></div>
          <section v-if="teasers.length && !auth.hasActiveVip" class="mt-8" aria-labelledby="locked-h">
            <h2 id="locked-h" class="flex items-center gap-2 font-display text-xl"><UiIcon name="lock" />VIP tips today</h2>
            <TipsFixtureList class="mt-3" :group-by-day="false" :day-level="3" :promos="false" :tips="teasers.map((t) => ({ ...t, isVip: true, pick: '', odds: 0, category: '' }) as any)" />
          </section>
        </div>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Track record and VIP">
        <div class="border-y border-line py-4"><TipsRecordPanel data-key="tips-record" /></div>
        <div v-if="!auth.hasActiveVip" class="vip-scope rounded-card border p-4">
          <p class="flex items-center gap-2 font-semibold"><UiIcon name="crown" :size="18" class="text-gold" />VIP picks, with reasoning</p>
          <UiButton class="mt-3" variant="gold" to="/vip/pricing">See VIP plans</UiButton>
        </div>
        <p class="text-sm text-muted">Tips are opinions and can lose. 18+ only.</p>
      </aside>
    </section>

    <LazyTipsPredictModal v-if="modalTip" :tip="modalTip" @close="modalTip = null" @done="markPredicted" />
  </article>
</template>
