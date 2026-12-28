<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { ymd } from "~/utils/tipFilters";
import { findLeagueBySlug, leagueHubMeta, leagueIntro, leagueHubPath, hubBreadcrumbLd, tallyLine, KICKOFF_NOTE, MARKET_INFO, marketHubPath } from "~/utils/hubs";
import { ldJson } from "~/utils/seo";

// League hub: upcoming free tips, recent results and the league's record. The slug must match a league in
// GET /tips/facets (leagues with free tips); anything else is a real 404.
const config = useRuntimeConfig();
const route = useRoute();
const hub = useHubApi();
const slug = String(route.params.slug ?? "").toLowerCase();
const now = useHubNow(`league-${slug}`);
const today = ymd(now);

const { data: leagues, error: facetsError } = await useAsyncData("hub-league-facets", () => hub.facets({}));
if (facetsError.value && !leagues.value) throw createError({ statusCode: 503, statusMessage: "The tips service did not answer", fatal: true });
const league = findLeagueBySlug(slug, leagues.value?.leagues ?? []);
if (!league) throw createError({ statusCode: 404, statusMessage: "League not found", fatal: true });
// one URL per hub: "/tips/league/Premier-League" answers 301 to the lowercase slug (the canonical is built from the path)
if (route.path !== leagueHubPath(league.name)) await navigateTo({ path: leagueHubPath(league.name), query: route.query }, { redirectCode: 301, replace: true });
const name = league.name;
const meta = leagueHubMeta(name);

useSeoMeta({ title: meta.title, description: meta.description, ogTitle: `${meta.title} | Success Secrets Bet`, ogDescription: meta.description });
useHead({ script: [{ type: "application/ld+json", innerHTML: ldJson(hubBreadcrumbLd(config.public.siteUrl, [{ name: "Tips", path: "/tips" }, { name: "Leagues", path: "/tips/leagues" }, { name, path: leagueHubPath(name) }])) }] });

const { data, error, refresh } = await useAsyncData(`hub-league-${slug}`, async () => {
  const [upcoming, results, record] = await Promise.all([
    hub.list({ view: "upcoming", league: name, startDate: today, limit: 20 }),
    hub.list({ view: "results", league: name, limit: 10 }),
    hub.record().catch(() => null),
  ]);
  const own = record?.leagues.find((l) => l.name.toLowerCase() === name.toLowerCase()) ?? null;
  return { upcoming: upcoming.data, upcomingTotal: upcoming.meta.total, results: results.data, resultsTotal: results.meta.total, record: own };
});
const upcoming = computed<Tip[]>(() => data.value?.upcoming ?? []);
const results = computed<Tip[]>(() => data.value?.results ?? []);
const others = computed(() => (leagues.value?.leagues ?? []).filter((l) => l.name !== name).slice(0, 8).map((l) => ({ label: l.name, sub: l.country, to: leagueHubPath(l.name) })));
</script>

<template>
  <article>
    <HubsHeader :title="meta.h1" :lead="`Upcoming free tips, recent results and our record for ${name}${league!.country ? ` (${league!.country})` : ''}.`" :crumbs="[{ name: 'Home', to: '/' }, { name: 'Tips', to: '/tips' }, { name: 'Leagues', to: '/tips/leagues' }, { name }]" />

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0 space-y-8">
        <p class="max-w-2xl text-sm text-muted">{{ leagueIntro(name) }} {{ KICKOFF_NOTE }}</p>

        <UiEmptyState v-if="error && !data" title="The tips service did not answer" text="Check your connection and try again." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
        <template v-else>
          <section aria-labelledby="lg-up-h">
            <h2 id="lg-up-h" class="mb-2 font-display text-xl">Upcoming {{ name }} tips</h2>
            <UiEmptyState v-if="!upcoming.length" :title="`No upcoming ${name} tips right now`" text="Tips for the next round are posted before kickoff. Recent results and the record are below." icon="calendarDays">
              <UiButton variant="secondary" to="/tips/today">Today's tips, all leagues</UiButton>
            </UiEmptyState>
            <TipsFixtureList v-else :tips="upcoming" :day-level="3" />
            <NuxtLink v-if="(data?.upcomingTotal ?? 0) > upcoming.length" :to="{ path: '/tips', query: { league: name } }" class="mt-3 inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline">All {{ data!.upcomingTotal }} upcoming {{ name }} tips<UiIcon name="chevronRight" :size="16" /></NuxtLink>
          </section>

          <section aria-labelledby="lg-rec-h">
            <h2 id="lg-rec-h" class="font-display text-xl">{{ name }} record</h2>
            <template v-if="data?.record">
              <p class="mt-1 text-sm">{{ tallyLine(data.record) }}<template v-if="data.record.settled"> from {{ data.record.settled }} settled free tips.</template></p>
              <HubsRecordTable class="mt-3" :caption="`${name} record, free tips`" caption-hidden first="Period" :rows="[{ label: 'All time', ...data.record }]" />
            </template>
            <p v-else class="mt-1 text-sm text-muted">No settled {{ name }} tips yet. Results appear here after full time.</p>
          </section>

          <section v-if="results.length" aria-labelledby="lg-res-h">
            <h2 id="lg-res-h" class="mb-2 font-display text-xl">Recent {{ name }} results</h2>
            <TipsFixtureList :tips="results" order="desc" :day-level="3" :promos="false" />
            <NuxtLink v-if="(data?.resultsTotal ?? 0) > results.length" :to="{ path: '/tips', query: { tab: 'results', league: name } }" class="mt-3 inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline">All {{ data!.resultsTotal }} {{ name }} results<UiIcon name="chevronRight" :size="16" /></NuxtLink>
          </section>
        </template>
      </div>

      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Method and other leagues">
        <HubsMethod />
        <div v-if="others.length">
          <h2 class="mb-2 font-sans text-base font-semibold">Other leagues</h2>
          <HubsLinkList label="Other leagues" :items="others" />
          <NuxtLink to="/tips/leagues" class="mt-2 inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline">All leagues<UiIcon name="chevronRight" :size="16" /></NuxtLink>
        </div>
        <div>
          <h2 class="mb-2 font-sans text-base font-semibold">Popular markets</h2>
          <ul class="flex flex-wrap gap-2">
            <li v-for="m in (['btts', 'over-2-5', 'home-win'] as const)" :key="m"><NuxtLink :to="marketHubPath(m)" class="chip min-h-tap">{{ MARKET_INFO[m].h1 }}</NuxtLink></li>
          </ul>
        </div>
      </aside>
    </section>
  </article>
</template>
