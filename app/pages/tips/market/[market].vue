<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { ymd } from "~/utils/tipFilters";
import { isMarketKey, MARKET_INFO, MARKET_KEYS, marketHubPath, hubBreadcrumbLd, tallyLine, KICKOFF_NOTE } from "~/utils/hubs";
import { ldJson } from "~/utils/seo";

// Market hub (BTTS, over/under 2.5, 1X2, correct score): what the market means, upcoming free tips in it, recent
// results and its record. Unknown keys are a real 404. A hub with no tips at all is noindex until it has some.
const config = useRuntimeConfig();
const route = useRoute();
const hub = useHubApi();
const key = String(route.params.market ?? "").toLowerCase();
if (!isMarketKey(key)) throw createError({ statusCode: 404, statusMessage: "Market not found", fatal: true });
const info = MARKET_INFO[key];
// one URL per hub: "/tips/market/BTTS" answers 301 to the lowercase key (the canonical is built from the path)
if (route.path !== marketHubPath(key)) await navigateTo({ path: marketHubPath(key), query: route.query }, { redirectCode: 301, replace: true });
const now = useHubNow(`market-${key}`);
const today = ymd(now);

useSeoMeta({ title: info.title, description: info.description, ogTitle: `${info.title} | Success Secrets Bet`, ogDescription: info.description });
useHead({ script: [{ type: "application/ld+json", innerHTML: ldJson(hubBreadcrumbLd(config.public.siteUrl, [{ name: "Tips", path: "/tips" }, { name: info.h1, path: marketHubPath(key) }])) }] });

const { data, error, refresh } = await useAsyncData(`hub-market-${key}`, async () => {
  const [upcoming, results, record] = await Promise.all([
    hub.list({ view: "upcoming", startDate: today, limit: 20 }, key),
    hub.list({ view: "results", limit: 10 }, key),
    hub.record().catch(() => null),
  ]);
  const own = record?.markets?.find((m) => m.market === key) ?? null;
  return { upcoming: upcoming.data, results: results.data, resultsTotal: results.meta.total, record: own };
});
if (error.value && !data.value) throw createError({ statusCode: 503, statusMessage: "The tips service did not answer", fatal: true });
const upcoming = computed<Tip[]>(() => data.value?.upcoming ?? []);
const results = computed<Tip[]>(() => data.value?.results ?? []);
// nothing posted in this market yet: keep it out of the index (thin page) but let links through
useHead({ meta: computed(() => (data.value && !upcoming.value.length && !results.value.length ? [{ name: "robots", content: "noindex, follow" }] : [])) });
const others = MARKET_KEYS.filter((m) => m !== key).map((m) => ({ label: MARKET_INFO[m].h1, to: marketHubPath(m) }));
</script>

<template>
  <article>
    <HubsHeader :title="info.h1" :lead="`Free ${info.name.toLowerCase() === 'btts' ? 'both teams to score' : info.name.toLowerCase()} tips with odds, plus every settled result in this market.`" :crumbs="[{ name: 'Home', to: '/' }, { name: 'Tips', to: '/tips' }, { name: info.h1 }]" />

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0 space-y-8">
        <p class="max-w-2xl text-sm text-muted">{{ info.intro }} {{ KICKOFF_NOTE }}</p>

        <section aria-labelledby="mk-up-h">
          <h2 id="mk-up-h" class="mb-2 font-display text-xl">Upcoming {{ info.h1 }}</h2>
          <UiEmptyState v-if="!upcoming.length" :title="`No upcoming ${info.h1} right now`" text="New tips are posted before kickoff. Check today's tips across every market, or the results below." icon="calendarDays">
            <UiButton variant="secondary" to="/tips/today">Today's tips</UiButton>
          </UiEmptyState>
          <TipsFixtureList v-else :tips="upcoming" :day-level="3" />
        </section>

        <section aria-labelledby="mk-rec-h">
          <h2 id="mk-rec-h" class="font-display text-xl">{{ info.name }} record</h2>
          <template v-if="data?.record && data.record.settled">
            <p class="mt-1 text-sm">{{ tallyLine(data.record) }} from {{ data.record.settled }} settled free tips.</p>
            <HubsRecordTable class="mt-3" :caption="`${info.name} record, free tips`" caption-hidden first="Period" :rows="[{ label: 'All time', ...data.record }]" />
          </template>
          <p v-else class="mt-1 text-sm text-muted">No settled {{ info.name }} tips on the record yet<template v-if="results.length">; see the results below</template>.</p>
        </section>

        <section v-if="results.length" aria-labelledby="mk-res-h">
          <h2 id="mk-res-h" class="mb-2 font-display text-xl">Recent {{ info.name }} results</h2>
          <TipsFixtureList :tips="results" order="desc" :day-level="3" :promos="false" />
        </section>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Method and other markets">
        <HubsMethod />
        <div>
          <h2 class="mb-2 font-sans text-base font-semibold">Other markets</h2>
          <HubsLinkList label="Other markets" :items="others" />
        </div>
        <NuxtLink to="/tips/leagues" class="flex min-h-tap items-center justify-between rounded-lg px-1 text-sm font-semibold hover:bg-surface2"><span class="flex items-center gap-2"><UiIcon name="trophy" :size="18" />Predictions by league</span><UiIcon name="chevronRight" :size="16" class="text-muted" /></NuxtLink>
      </aside>
    </section>
  </article>
</template>
