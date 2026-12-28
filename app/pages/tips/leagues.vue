<script setup lang="ts">
import { LEAGUES_META, hubBreadcrumbLd, leagueHubPath, MARKET_KEYS, MARKET_INFO, marketHubPath } from "~/utils/hubs";
import { ldJson } from "~/utils/seo";

// Every league with free tips, busiest first, with its upcoming count. Each row opens the league hub.
const config = useRuntimeConfig();
const hub = useHubApi();
const now = useHubNow("leagues");

useSeoMeta({ title: LEAGUES_META.title, description: LEAGUES_META.description, ogTitle: `${LEAGUES_META.title} | Success Secrets Bet`, ogDescription: LEAGUES_META.description });
useHead({ script: [{ type: "application/ld+json", innerHTML: ldJson(hubBreadcrumbLd(config.public.siteUrl, [{ name: "Tips", path: "/tips" }, { name: "Leagues", path: "/tips/leagues" }])) }] });

const { data, error, refresh } = await useAsyncData("hub-leagues", async () => {
  const [all, upcoming] = await Promise.all([hub.facets({}), hub.facets({ view: "upcoming", startDate: new Date(now).toISOString().slice(0, 10) }).catch(() => null)]);
  const up = new Map((upcoming?.leagues ?? []).map((l) => [l.name.toLowerCase(), l.count]));
  return (all.leagues ?? []).map((l) => ({ ...l, upcoming: up.get(l.name.toLowerCase()) ?? 0 }));
});
const items = computed(() => (data.value ?? []).map((l) => ({
  label: l.name,
  sub: l.country,
  to: leagueHubPath(l.name),
  detail: l.upcoming ? `${l.upcoming} upcoming` : `${l.count} ${l.count === 1 ? "tip" : "tips"}`,
})));
</script>

<template>
  <article>
    <HubsHeader :title="LEAGUES_META.h1" lead="Upcoming free tips, recent results and our record for each competition." :crumbs="[{ name: 'Home', to: '/' }, { name: 'Tips', to: '/tips' }, { name: 'Leagues' }]" />

    <section class="container-page grid gap-8 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="min-w-0">
        <p class="max-w-2xl text-sm text-muted">We post tips for the leagues our visitors follow most. Leagues are listed by the number of free tips we have posted, so the busiest come first.</p>
        <div class="mt-4">
          <UiEmptyState v-if="error && !data" title="The tips service did not answer" text="Check your connection and try again." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
          <UiEmptyState v-else-if="!items.length" title="No leagues yet" text="Leagues appear here as soon as the first free tips are posted." icon="trophy"><UiButton variant="secondary" to="/tips">All tips</UiButton></UiEmptyState>
          <template v-else>
            <h2 class="mb-2 font-display text-xl">All leagues <span class="font-sans text-sm font-normal text-muted">{{ items.length }}</span></h2>
            <HubsLinkList label="Leagues" :items="items" />
          </template>
        </div>
      </div>
      <aside class="space-y-4 lg:sticky lg:top-20 lg:self-start" aria-label="Markets and method">
        <div>
          <h2 class="mb-2 font-sans text-base font-semibold">Tips by market</h2>
          <HubsLinkList label="Markets" :items="MARKET_KEYS.map((m) => ({ label: MARKET_INFO[m].h1, to: marketHubPath(m) }))" />
        </div>
        <HubsMethod />
      </aside>
    </section>
  </article>
</template>
