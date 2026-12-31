<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { RESULTS_META, hubBreadcrumbLd, leagueHubPath, marketHubPath, MARKET_INFO, pageParam, tallyLine } from "~/utils/hubs";
import { ldJson } from "~/utils/seo";

// The public record: overall and last 30 days, by league and market, then every settled free tip, newest first.
// ?page=N pages the list (canonical stays /results; the global canonical is built from the path).
const config = useRuntimeConfig();
const route = useRoute();
const hub = useHubApi();
const now = useHubNow("results");
const LIMIT = 20;
const page = computed(() => pageParam(route.query.page));

useSeoMeta({ title: RESULTS_META.title, description: RESULTS_META.description, ogTitle: `${RESULTS_META.title} | Success Secrets Bet`, ogDescription: RESULTS_META.description });
useHead({ script: [{ type: "application/ld+json", innerHTML: ldJson(hubBreadcrumbLd(config.public.siteUrl, [{ name: "Results", path: "/results" }])) }] });

const { data: rec, error: recError, refresh: recRefresh } = await useAsyncData("hub-results-record", async () => {
  const [all, last30] = await Promise.all([hub.record(), hub.record({}, 30, now)]);
  return { all, last30 };
});
// profit at a flat 1-unit stake, free and VIP (totals only, never VIP picks): GET /tips/statistics
const api = useApiServices();
const { data: stats, error: statsError, refresh: statsRefresh } = await useAsyncData("hub-results-profit", () => api.tips.stats());
const profit = computed(() => stats.value?.profit ?? null);
const { data: list, error: listError, refresh: listRefresh, pending } = await useAsyncData(
  () => `hub-results-list-${page.value}`,
  () => hub.list({ view: "results", page: page.value, limit: LIMIT }),
  { watch: [page] },
);
const tips = computed<Tip[]>(() => list.value?.data ?? []);
const totalPages = computed(() => list.value?.meta.totalPages ?? 1);
// a page past the end is a real 404, not an empty 200 ("page 40 of 3")
if (page.value > 1 && list.value && page.value > Math.max(1, totalPages.value)) throw createError({ statusCode: 404, statusMessage: "Page not found", fatal: true });
const pageTo = (p: number) => (p <= 1 ? "/results" : { path: "/results", query: { page: String(p) } });

const periodRows = computed(() => (rec.value ? [
  { label: "All time", ...rec.value.all.overall },
  { label: "Last 30 days", ...rec.value.last30.overall },
] : []));
const leagueRows = computed(() => (rec.value?.all.leagues ?? []).map((l) => ({ ...l, label: l.name, to: leagueHubPath(l.name) })));
const marketRows = computed(() => (rec.value?.all.markets ?? []).filter((m) => m.settled).map((m) => ({ ...m, label: MARKET_INFO[m.market].name, to: marketHubPath(m.market) })));

watch(page, () => { if (import.meta.client) document.getElementById("results-list-h")?.scrollIntoView({ block: "start" }); });
</script>

<template>
  <article>
    <HubsHeader :title="RESULTS_META.h1" lead="Every settled free tip is listed here, won, lost or void, with the overall record above it." :crumbs="[{ name: 'Home', to: '/' }, { name: 'Results' }]" />

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0 space-y-8">
        <section aria-labelledby="record-h">
          <h2 id="record-h" class="font-display text-xl">Free tips record</h2>
          <p class="mt-1 max-w-2xl text-sm text-muted">Counts come straight from the settled tips below. A void tip (for example a postponed match) is neither a win nor a loss. We show a win rate only once there are 30 settled tips, because smaller samples mislead.</p>
          <div class="mt-3">
            <p v-if="recError && !rec" class="text-sm text-muted">The record could not load. <button type="button" class="font-semibold text-primary underline" @click="recRefresh()">Try again</button></p>
            <template v-else-if="rec">
              <p class="mb-3 text-lg">{{ tallyLine(rec.all.overall) }}<template v-if="rec.all.overall.settled"> from {{ rec.all.overall.settled }} settled tips.</template></p>
              <HubsRecordTable caption="Record by period" first="Period" :rows="periodRows" />
            </template>
          </div>
        </section>

        <section aria-labelledby="profit-h">
          <h2 id="profit-h" class="font-display text-xl">Profit and odds</h2>
          <p class="mt-1 max-w-2xl text-sm text-muted">Every settled tip, free and VIP, as if 1 unit was staked on each: a win returns the odds minus the stake, a loss costs 1 unit, a void returns the stake. Win rate and ROI (profit per unit staked) are shown from 30 settled tips.</p>
          <div class="mt-3">
            <p v-if="statsError && !stats" class="text-sm text-muted">Profit figures could not load. <button type="button" class="font-semibold text-primary underline" @click="statsRefresh()">Try again</button></p>
            <HubsProfitRecord v-else-if="profit" :stats="profit" />
          </div>
          <p class="mt-3 flex max-w-2xl items-start gap-2 text-sm text-muted"><UiIcon name="info" :size="16" class="mt-0.5" />Profit is in units at a flat 1-unit stake, using the odds shown when each tip was posted. Past results don't guarantee future results.</p>
        </section>

        <section v-if="leagueRows.length" aria-labelledby="by-league-h">
          <h2 id="by-league-h" class="font-display text-xl">By league</h2>
          <HubsRecordTable class="mt-3" caption="Record by league, all time" caption-hidden first="League" :rows="leagueRows" />
        </section>

        <section v-if="marketRows.length" aria-labelledby="by-market-h">
          <h2 id="by-market-h" class="font-display text-xl">By market</h2>
          <HubsRecordTable class="mt-3" caption="Record by market, all time" caption-hidden first="Market" :rows="marketRows" />
        </section>

        <section aria-labelledby="results-list-h">
          <h2 id="results-list-h" class="scroll-mt-20 font-display text-xl">Settled tips<span v-if="page > 1" class="font-sans text-sm font-normal text-muted"> page {{ page }} of {{ totalPages }}</span></h2>
          <div class="mt-3" :aria-busy="pending">
            <UiEmptyState v-if="listError && !list" title="The tips service did not answer" text="Check your connection and try again." icon="alert"><UiButton @click="listRefresh()">Retry</UiButton></UiEmptyState>
            <UiEmptyState v-else-if="!tips.length" title="No settled tips yet" text="Results appear here after full time, once a tip is marked won, lost or void." icon="calendarDays"><UiButton variant="secondary" to="/tips/today">Today's tips</UiButton></UiEmptyState>
            <TipsFixtureList v-else :tips="tips" order="desc" :day-level="3" :promos="false" :class="pending ? 'opacity-60' : ''" />
          </div>
          <nav v-if="totalPages > 1" class="mt-4 flex items-center justify-between gap-2" aria-label="Results pages">
            <NuxtLink v-if="page > 1" :to="pageTo(page - 1)" class="btn btn-secondary" rel="prev"><UiIcon name="chevronLeft" :size="18" />Newer</NuxtLink><span v-else />
            <span class="text-sm text-muted">Page {{ page }} of {{ totalPages }}</span>
            <NuxtLink v-if="page < totalPages" :to="pageTo(page + 1)" class="btn btn-secondary" rel="next">Older<UiIcon name="chevronRight" :size="18" /></NuxtLink><span v-else />
          </nav>
        </section>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="How we pick and more tips">
        <HubsMethod :results="false" />
        <div class="space-y-2 text-sm">
          <NuxtLink to="/tips/today" class="flex min-h-tap items-center justify-between rounded-lg px-1 font-semibold hover:bg-surface2"><span class="flex items-center gap-2"><UiIcon name="calendarDays" :size="18" />Today's predictions</span><UiIcon name="chevronRight" :size="16" class="text-muted" /></NuxtLink>
          <NuxtLink to="/tips/leagues" class="flex min-h-tap items-center justify-between rounded-lg px-1 font-semibold hover:bg-surface2"><span class="flex items-center gap-2"><UiIcon name="trophy" :size="18" />Predictions by league</span><UiIcon name="chevronRight" :size="16" class="text-muted" /></NuxtLink>
        </div>
        <p class="text-sm text-muted">VIP tips count in the profit totals above; the VIP picks themselves are shown to members. Tips are opinions and can lose. 18+ only.</p>
      </aside>
    </section>
  </article>
</template>
