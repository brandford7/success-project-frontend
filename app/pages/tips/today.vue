<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { ymd, dayLong } from "~/utils/tipFilters";
import { TODAY_META, KICKOFF_NOTE, hubBreadcrumbLd, leagueHubPath, tallyLine, MARKET_KEYS, MARKET_INFO, marketHubPath } from "~/utils/hubs";
import { ldJson } from "~/utils/seo";

// "Football predictions today": a stable URL whose content changes every day (UTC day, as the API counts days).
const config = useRuntimeConfig();
const auth = useAuthStore();
const hub = useHubApi();
const now = useHubNow("today");
const today = ymd(now);
const yesterday = ymd(now, -1);
const tomorrow = ymd(now, 1);

useSeoMeta({ title: TODAY_META.title, description: TODAY_META.description, ogTitle: `${TODAY_META.title} | Success Secrets Bet`, ogDescription: TODAY_META.description });
useHead({ script: [{ type: "application/ld+json", innerHTML: ldJson(hubBreadcrumbLd(config.public.siteUrl, [{ name: "Tips", path: "/tips" }, { name: "Today", path: "/tips/today" }])) }] });

const { data, error, refresh } = await useAsyncData(`hub-today-${today}`, async () => {
  const [list, teasers, record, yRes] = await Promise.all([
    hub.list({ startDate: today, endDate: today, limit: 50 }),
    hub.teasers({ startDate: today, limit: 12 }),
    hub.record().catch(() => null),
    hub.list({ view: "results", startDate: yesterday, endDate: yesterday, limit: 1 }).catch(() => null),
  ]);
  return { tips: list.data, total: list.meta.total, teasers, record, yesterdayCount: yRes?.meta.total ?? null };
});
const tips = computed<Tip[]>(() => data.value?.tips ?? []);
const leagues = computed(() => [...new Set(tips.value.map((t) => t.league))]);
const open = computed(() => tips.value.filter((t) => t.status === "pending").length);
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const showTeasers = computed(() => !!data.value?.teasers.length && !(mounted.value && auth.hasActiveVip));
const lead = computed(() => `Free tips for ${dayLong(today)}, grouped by league.`);
</script>

<template>
  <article>
    <HubsHeader :title="TODAY_META.h1" :lead="lead" :crumbs="[{ name: 'Home', to: '/' }, { name: 'Tips', to: '/tips' }, { name: 'Today' }]" />

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0">
        <p class="max-w-2xl text-sm text-muted">
          Today's football predictions from the matches we think are worth a pick, each with the market, the odds when posted and the kickoff time. {{ KICKOFF_NOTE }}
          Settled matches show the final score and whether the tip won or lost.
        </p>
        <p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <NuxtLink :to="`/tips?day=${yesterday}`" class="inline-flex min-h-tap items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"><UiIcon name="history" :size="16" />Yesterday's results<template v-if="data?.yesterdayCount"> ({{ data.yesterdayCount }})</template></NuxtLink>
          <NuxtLink :to="`/tips?day=${tomorrow}`" class="inline-flex min-h-tap items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline"><UiIcon name="calendarDays" :size="16" />Tomorrow's tips</NuxtLink>
        </p>

        <div class="mt-4">
          <UiEmptyState v-if="error && !data" title="The tips service did not answer" text="Check your connection and try again." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
          <UiEmptyState v-else-if="!tips.length" title="No free tips posted for today yet" text="New tips are posted before kickoff, usually several hours ahead. Meanwhile you can check yesterday's results or browse by league." icon="calendarDays">
            <div class="flex flex-wrap gap-2">
              <UiButton variant="secondary" :to="`/tips?day=${yesterday}`">Yesterday's results</UiButton>
              <UiButton variant="ghost" to="/tips/leagues">Browse leagues</UiButton>
            </div>
          </UiEmptyState>
          <template v-else>
            <PromoSlipRow placement="today" class="mb-4" />
            <h2 class="mb-2 font-display text-xl">Free tips today <span class="font-sans text-sm font-normal text-muted">{{ tips.length }} {{ tips.length === 1 ? "tip" : "tips" }}<template v-if="open && open !== tips.length">, {{ open }} still to play</template></span></h2>
            <TipsFixtureList :tips="tips" :group-by-day="false" :day-level="2" />
          </template>
        </div>

        <section v-if="showTeasers" class="mt-8" aria-labelledby="today-vip-h">
          <h2 id="today-vip-h" class="flex items-center gap-2 font-display text-xl"><UiIcon name="lock" />VIP tips today</h2>
          <p class="mt-1 text-sm text-muted">Members see the pick, odds and reasoning. The match list is free for everyone.</p>
          <TipsFixtureList class="mt-3" :group-by-day="false" :day-level="2" :promos="false" :tips="data!.teasers.map((t) => ({ ...t, isVip: true, pick: '', odds: 0, category: '' }) as any)" />
          <UiButton class="mt-3" variant="gold" to="/vip/pricing">See VIP plans</UiButton>
        </section>

        <nav v-if="leagues.length > 1" class="mt-8" aria-labelledby="today-leagues-h">
          <h2 id="today-leagues-h" class="font-sans text-base font-semibold">Leagues with tips today</h2>
          <ul class="mt-2 flex flex-wrap gap-2">
            <li v-for="l in leagues" :key="l"><NuxtLink :to="leagueHubPath(l)" class="chip min-h-tap">{{ l }}</NuxtLink></li>
          </ul>
        </nav>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Record and more tips">
        <div v-if="data?.record" class="border-y border-line py-4">
          <h2 class="font-sans text-base font-semibold">Free tips record</h2>
          <p class="mt-2 text-sm">{{ tallyLine(data.record.overall) }}<template v-if="data.record.overall.settled"> from {{ data.record.overall.settled }} settled tips.</template></p>
          <NuxtLink to="/results" class="mt-1 inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline">Full record<UiIcon name="chevronRight" :size="16" /></NuxtLink>
        </div>
        <HubsMethod :results="!data?.record" />
        <div>
          <h2 class="mb-2 font-sans text-base font-semibold">Tips by market</h2>
          <HubsLinkList label="Markets" :items="MARKET_KEYS.map((m) => ({ label: MARKET_INFO[m].h1, to: marketHubPath(m) }))" />
        </div>
      </aside>
    </section>
  </article>
</template>
