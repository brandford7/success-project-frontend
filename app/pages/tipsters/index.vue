<script setup lang="ts">
import type { TipsterSort } from "~/types/tipsters";
import { SORT_OPTIONS } from "~/utils/tipsters";
import { pageParam } from "~/utils/hubs";
// Public tipster table: server-rendered (cached 60 s like /tips). Ranked tipsters (20+ settled tips) first, sorted by
// win rate (default), profit or number of tips; tipsters with fewer settled tips follow as "Not ranked yet".
const route = useRoute();
const api = useApiServices();
const LIMIT = 20;
const sort = computed<TipsterSort>(() => (SORT_OPTIONS.some((o) => o.value === route.query.sort) ? (route.query.sort as TipsterSort) : "winRate"));
const page = computed(() => pageParam(route.query.page));

useSeoMeta({
  title: "Tipsters: football tips with a tracked record",
  description: "Free football tips from independent tipsters. Every tip is recorded and settled by Success Secrets Bet, so each record shows wins and losses. 18+.",
  ogTitle: "Tipsters | Success Secrets Bet",
  ogDescription: "Free football tips from independent tipsters, each with a record settled by Success Secrets Bet. 18+.",
});

const { data, error, refresh, pending } = await useAsyncData(
  () => `tipsters-${sort.value}-${page.value}`,
  () => api.tipsters.list({ sort: sort.value, page: page.value, limit: LIMIT }),
  { watch: [sort, page] },
);
const items = computed(() => data.value?.data ?? []);
const totalPages = computed(() => data.value?.meta.totalPages ?? 1);
if (page.value > 1 && data.value && page.value > Math.max(1, totalPages.value)) throw createError({ statusCode: 404, statusMessage: "Page not found", fatal: true });
const sortTo = (s: TipsterSort) => ({ path: "/tipsters", query: s === "winRate" ? {} : { sort: s } });
const pageTo = (p: number) => ({ path: "/tipsters", query: { ...(sort.value === "winRate" ? {} : { sort: sort.value }), ...(p > 1 ? { page: String(p) } : {}) } });
</script>

<template>
  <article>
    <HubsHeader title="Tipsters" lead="Free tips from independent tipsters. Every tip is recorded when it is posted and settled by Success Secrets Bet after full time, so each record includes the losses." :crumbs="[{ name: 'Home', to: '/' }, { name: 'Tipsters' }]" />

    <div class="container-page max-w-5xl py-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <nav aria-label="Sort tipsters" class="seg-group grid-cols-3">
          <NuxtLink v-for="o in SORT_OPTIONS" :key="o.value" :to="sortTo(o.value)" class="seg px-3" :aria-current="sort === o.value ? 'true' : undefined" :class="sort === o.value ? '!bg-primary !text-primary-on' : ''">{{ o.label }}</NuxtLink>
        </nav>
        <NuxtLink to="/tipsters/apply" class="inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-primary underline-offset-2 hover:underline">Become a tipster<UiIcon name="chevronRight" :size="14" /></NuxtLink>
      </div>

      <div class="mt-4" :aria-busy="pending">
        <UiEmptyState v-if="error && !data" title="Tipsters did not load" text="Check your connection and try again." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
        <UiEmptyState v-else-if="!items.length" title="No tipsters yet" text="Approved tipsters appear here with their record once they post. Applications are open to every member." icon="users"><UiButton variant="secondary" to="/tipsters/apply">Apply to be a tipster</UiButton></UiEmptyState>
        <template v-else>
          <div class="ts-head hidden border-b border-line px-4 pb-2 text-xs font-semibold text-muted md:grid" aria-hidden="true">
            <span class="text-center">Rank</span><span>Tipster</span><span class="flex justify-between"><span class="w-1/3 text-right">Win rate</span><span class="w-1/3 text-right">Profit</span><span class="w-1/3 text-right">Tips</span></span><span class="text-right">Last 10</span>
          </div>
          <ol class="divide-y divide-line border-y border-line md:border-t-0" :class="pending ? 'opacity-60' : ''">
            <TipstersRow v-for="it in items" :key="it.handle" :item="it" />
          </ol>
        </template>
        <nav v-if="totalPages > 1" class="mt-4 flex items-center justify-between gap-2" aria-label="Tipster pages">
          <NuxtLink v-if="page > 1" :to="pageTo(page - 1)" class="btn btn-secondary" rel="prev"><UiIcon name="chevronLeft" :size="18" />Previous</NuxtLink><span v-else />
          <span class="text-sm text-muted">Page {{ page }} of {{ totalPages }}</span>
          <NuxtLink v-if="page < totalPages" :to="pageTo(page + 1)" class="btn btn-secondary" rel="next">Next<UiIcon name="chevronRight" :size="18" /></NuxtLink><span v-else />
        </nav>
      </div>

      <section class="mt-10 max-w-[65ch]" aria-labelledby="how-h">
        <h2 id="how-h" class="font-display text-xl">How the record is counted</h2>
        <p class="mt-2 text-sm text-muted">Profit assumes the same stake of 1 unit on every tip: a win adds the odds minus 1, a loss takes away 1, a void (for example a postponed match) counts as nothing. Win rate counts won and lost tips only. Tipsters need 20 won or lost tips before they are ranked. Each tipster posts one tip per match; the pick and odds are fixed once posted, and a tip can be withdrawn only within 10 minutes of posting (profiles show how many). Odds as entered by the tipster, from 1.10 to 10.00, unless corrected by Success Secrets Bet to the real price. The posting time is shown under every tip.</p>
        <p class="mt-2 text-sm text-muted">Tipsters' tips are their own opinions, not Success Secrets Bet's. Past results do not predict future results. 18+ only: bet only what you can afford to lose.</p>
      </section>
    </div>
  </article>
</template>

<style scoped>
.ts-head { grid-template-columns: 3rem minmax(0, 1fr) 14rem 16rem; column-gap: 1rem; }
</style>
