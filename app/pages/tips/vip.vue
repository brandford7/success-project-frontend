<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { nearestDayWithTips, dayLong, dayLabel } from "~/utils/tipFilters";
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "VIP tips", robots: "noindex" });

const auth = useAuthStore();
const api = useApiServices();
// Same browser as /tips (tabs, day strip, league, team search) on the VIP-only endpoint; no Free/VIP toggle here.
const b = useTipBrowser({ key: "tips-vip", vipPage: true, server: false });
const { filters, tips, total, data, pending, refreshing, error, refresh, more, hasMore, loadingMore, dayCounts, countsKnown, leagueCountsKnown, leagues, days, now } = b;
const forbidden = computed(() => {
  const e = error.value as any;
  return (e?.response?.status ?? e?.cause?.response?.status ?? e?.statusCode) === 403;
});
const nearest = computed(() => (dayCounts.value ? nearestDayWithTips(filters.value, dayCounts.value, now) : null));
const otherFilters = computed(() => !!(filters.value.league || filters.value.result));
const emptyTitle = computed(() => {
  const f = filters.value;
  if (f.q) return `No VIP tips match “${f.q}”`;
  if (f.day) return `No VIP ${f.tab === "upcoming" ? "tips" : "results"} on ${dayLong(f.day)}`;
  return f.tab === "upcoming" ? "No upcoming VIP tips right now" : "No VIP results match these filters";
});

const modalTip = ref<Tip | null>(null);
const predicted = ref<Set<string>>(new Set());
const sub = ref<any>(null);
// the server subscription summary on /users/me is the source; billing/me is a fallback
const bannerSub = computed(() => (auth.user?.subscription?.status === "past_due" ? { ...auth.user.subscription, plan: sub.value?.plan } : sub.value));
const pastDue = computed(() => bannerSub.value?.status === "past_due");
onMounted(async () => {
  api.billing.mySubscription().then((x) => (sub.value = x)).catch(() => {});
  try { predicted.value = new Set((await api.gamification.predictions(1, 100)).data.map((p) => p.tipId)); } catch {}
});
</script>

<template>
  <div class="container-page py-6">
    <h1 class="mb-5 flex items-center gap-2 text-3xl"><UiIcon name="crown" :size="26" />VIP tips</h1>
    <BillingPastDueBanner v-if="pastDue" class="mt-4" :sub="bannerSub" :paused="forbidden" />
    <UiPaywall v-if="forbidden && !pastDue" class="mt-5" title="VIP picks are for members" />
    <template v-else-if="!forbidden">
      <!-- VIP booking-code slips (the API returns them to live VIP members only) -->
      <PromoSlipRow placement="vip" :max="5" class="mb-4" />
      <TipsBrowseFilters :filters="filters" :days="days" :day-counts="dayCounts" :counts-known="countsKnown" :leagues="leagues" :league-counts-known="leagueCountsKnown" :total="total" :refreshing="refreshing" :now="now" hide-access controls="vip-panel" @set="(p, m) => b.set(p, m)" @clear="b.clearAll()" @picker="b.setLeaguePicker" />
      <div id="vip-panel" role="tabpanel" :aria-labelledby="`tab-${filters.tab}`" class="mt-4" :aria-busy="pending">
        <div v-if="pending && !data"><div class="overflow-hidden rounded-card border border-line bg-surface"><div v-for="i in 4" :key="i" class="flex gap-3 border-t border-line px-4 py-3 first:border-t-0"><div class="skeleton h-8 w-12" /><div class="flex-1 space-y-2"><div class="skeleton h-4 w-2/3" /><div class="skeleton h-4 w-1/2" /></div></div></div></div>
        <UiEmptyState v-else-if="error && !data" :title="isRateLimited(error) ? 'Too many requests' : 'The tips service did not answer'" :text="isRateLimited(error) ? rateLimitMessage(error) : 'Your session is safe. Check your connection and try again.'" icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
        <UiEmptyState v-else-if="!tips.length" :title="emptyTitle" :text="filters.q ? 'Check the spelling, or search for the other team.' : nearest ? `The nearest day with VIP tips is ${dayLong(nearest)}.` : 'New premium picks are posted before kickoff.'" :icon="filters.q ? 'search' : 'calendarDays'">
          <div class="flex flex-wrap gap-2">
            <UiButton v-if="filters.q" variant="secondary" @click="b.set({ q: '' })">Clear search</UiButton>
            <UiButton v-else-if="nearest && filters.day" variant="secondary" @click="b.set({ day: nearest })">See {{ dayLabel(nearest, now) }}</UiButton>
            <UiButton v-if="filters.day && !filters.q" variant="ghost" @click="b.set({ day: '' })">{{ filters.tab === "upcoming" ? "All upcoming" : "All results" }}</UiButton>
            <UiButton v-if="otherFilters" variant="ghost" @click="b.clearAll()">Clear filters</UiButton>
          </div>
        </UiEmptyState>
        <div v-else class="transition-opacity" :class="refreshing ? 'opacity-60' : ''">
          <TipsFixtureList :tips="tips" :order="filters.tab === 'upcoming' ? 'asc' : 'desc'" :predicted="predicted" hide-vip @predict="modalTip = $event" />
        </div>
        <div v-if="hasMore && tips.length" class="mt-6 text-center"><UiButton variant="secondary" :loading="loadingMore" @click="more">Load more</UiButton></div>
      </div>
    </template>
    <LazyTipsPredictModal v-if="modalTip" :tip="modalTip" @close="modalTip = null" @done="(id) => predicted.add(id)" />
  </div>
</template>
