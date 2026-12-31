<script setup lang="ts">
import { MARKET_INFO, leagueHubPath, marketHubPath, type MarketKey } from "~/utils/hubs";
const year = new Date().getFullYear();
const { helpline, licence } = useRuntimeConfig().public;
const links = [
  { to: "/tips", label: "Tips" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/tipsters", label: "Tipsters" },
  { to: "/vip/pricing", label: "VIP plans" },
  { to: "/bookmakers", label: "Bookmakers" },
  { to: "/terms", label: "Terms of use" },
  { to: "/privacy", label: "Privacy policy" },
  { to: "/responsible-gambling", label: "Responsible gambling" },
];
// "Popular": internal links to the landing pages (utils/hubs.ts). Leagues come from the facets (busiest first, free
// tips only, so every link opens a real hub); if that call fails only the market links show.
const POPULAR_MARKETS: MarketKey[] = ["btts", "over-2-5", "under-2-5", "home-win", "correct-score"];
const hub = useHubApi();
const { data: popularLeagues } = useAsyncData("footer-popular-leagues", async () => (await hub.facets({})).leagues?.slice(0, 6).map((l) => l.name) ?? [], {
  lazy: true,
  // the footer hydrates when it scrolls into view, after the app finished hydrating, when Nuxt would no longer read the
  // server payload and the list would refetch (a hydration mismatch). Reuse the server's list for the whole visit.
  getCachedData: (key, nuxtApp) => (nuxtApp.payload.data[key] as string[] | undefined) ?? undefined,
});
const popular = computed(() => [
  { title: "Popular leagues", items: [...(popularLeagues.value ?? []).map((name) => ({ to: leagueHubPath(name), label: `${name} predictions` })), { to: "/tips/leagues", label: "All leagues" }] },
  { title: "Popular tips", items: [{ to: "/tips/today", label: "Football predictions today" }, ...POPULAR_MARKETS.map((m) => ({ to: marketHubPath(m), label: MARKET_INFO[m].h1 })), { to: "/results", label: "Results and record" }] },
]);
</script>
<template>
  <footer class="border-t border-line bg-surface pb-20 md:pb-0">
    <div class="container-page grid gap-8 py-8 text-sm md:grid-cols-[1.2fr_1fr_1.3fr]">
      <div>
        <p class="flex items-center gap-2 font-display text-base font-extrabold"><UiBrandMark :size="32" />Success Secrets Bet <span class="badge-18 text-muted">18+</span></p>
        <a :href="TELEGRAM_URL" target="_blank" rel="noopener" class="mt-4 inline-flex min-h-tap items-center gap-2 font-semibold text-primary underline-offset-2 hover:underline"><UiTelegramIcon :size="20" />Join us on Telegram</a>
        <p class="text-muted">New tips and results as soon as they are posted.</p>
      </div>
      <nav aria-label="Footer">
        <ul class="grid grid-cols-2 gap-x-4">
          <li v-for="l in links" :key="l.to"><NuxtLink :to="l.to" class="inline-flex min-h-[40px] items-center whitespace-nowrap underline-offset-2 hover:underline">{{ l.label }}</NuxtLink></li>
        </ul>
      </nav>
      <div class="rounded-lg border border-line bg-surface2 p-4 text-muted">
        <p><strong class="text-fg">18+ only.</strong> Tips can lose. Stake only what you can afford.</p>
        <p v-if="helpline" class="mt-2">Help: {{ helpline }}</p>
        <p v-else class="mt-2"><NuxtLink to="/responsible-gambling" class="underline underline-offset-2">Staying in control</NuxtLink></p>
        <p v-if="licence" class="mt-2">Licence: {{ licence }}</p>
      </div>
    </div>
    <nav aria-label="Popular" class="border-t border-line">
      <div class="container-page grid gap-6 py-6 text-sm md:grid-cols-2">
        <div v-for="g in popular" :key="g.title">
          <h2 class="font-sans text-sm font-semibold text-muted">{{ g.title }}</h2>
          <ul class="mt-1 grid grid-cols-1 gap-x-4 min-[420px]:grid-cols-2">
            <li v-for="l in g.items" :key="l.to"><NuxtLink :to="l.to" class="inline-flex min-h-tap items-center underline-offset-2 hover:underline">{{ l.label }}</NuxtLink></li>
          </ul>
        </div>
      </div>
    </nav>
    <PromoFooterPartners />
    <p class="border-t border-line py-3 text-center text-xs text-muted">&copy; {{ year }} Success Secrets Bet</p>
  </footer>
</template>
