<script setup lang="ts">
import type { Tip } from "~/types/tip";
const config = useRuntimeConfig();
const api = useApiServices();
useSeoMeta({
  title: "Success Secrets Bet - Football tips with every result on record",
  description: "Free daily football tips, settled in public, wins and losses alike. Predict, earn XP and climb the leaderboard. 18+ only.",
  ogTitle: "Success Secrets Bet - Football tips with every result on record",
  ogDescription: "Free daily football tips, settled in public, wins and losses alike.",
});
useHead({
  script: [{ type: "application/ld+json", innerHTML: JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "Success Secrets Bet", url: config.public.siteUrl }) }],
});

// Public data is in the server HTML (search engines read the next free tips and the leaderboard). The server render is
// anonymous and the page is SWR-cached for 60 s, so nothing per-user may be fetched here; plans stay client-side.
const { data: upcoming, pending: up } = useAsyncData("home-upcoming", () => api.tips.list({ page: 1, limit: 4, isVip: false, status: "pending" as any }), { lazy: true });
const { data: board } = useAsyncData("home-board", () => api.gamification.leaderboard("all_time", 1, 5), { lazy: true });
const { data: plans } = useAsyncData("home-plans", () => api.billing.plans(readCurrencyChoice()), { server: false, lazy: true });

const now = ref<number | null>(null);
onMounted(() => (now.value = Date.now()));
const open = computed<Tip[]>(() => {
  const list = upcoming.value?.data ?? [];
  const t = now.value ?? 0;
  return [...list].filter((x) => +new Date(x.kickoffTime) > t).sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime));
});
const boardRanker = computed(() => rankLabels(board.value?.data ?? []));
const boardRank = (r: any) => boardRanker.value(r);
const heroCountdown = computed(() => (heroTip.value && now.value ? kickoffCountdown(new Date(heroTip.value.kickoffTime), now.value) : null));
const heroTip = computed(() => open.value[0] ?? null);
const todays = computed(() => open.value.slice(1, 4));
const priceLine = computed(() => {
  const ps = plans.value ?? [];
  const daily = ps.find((p) => p.interval === "day" && (p.intervalCount ?? 1) === 1);
  const monthly = ps.find((p) => p.interval === "month" && (p.intervalCount ?? 1) === 1);
  return [daily && `${formatMoney(daily.priceMinor, daily.currency)} a day`, monthly && `${formatMoney(monthly.priceMinor, monthly.currency)} a month`].filter(Boolean).join(", ");
});
// The server render is anonymous (shared cache), so who is signed in is only known after mount. Until then the
// visitor sees the sign-up actions; members then get actions that make sense for them.
const auth = useAuthStore();
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const signedIn = computed(() => mounted.value && auth.isAuthenticated);
const isVip = computed(() => signedIn.value && auth.hasActiveVip);
function predict() {
  navigateTo(signedIn.value ? "/tips/today" : "/auth/register");
}
</script>

<template>
  <!-- page root is not a div: sections below are measured as sections (Hallmark render tier) -->
  <article>
    <!-- 1. Hero: headline, one sentence, actions; the real next free tip beside it -->
    <section class="pitch-bg">
      <div class="container-page grid gap-8 py-10 sm:py-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:py-20">
        <div>
          <h1 class="max-w-2xl text-5xl sm:text-6xl">Football tips. Every result on record.</h1>
          <p class="hero-muted mt-4 max-w-md text-lg">Free daily picks, settled in public, wins and losses alike.</p>
          <div class="mt-7 flex flex-wrap gap-3">
            <template v-if="isVip">
              <NuxtLink to="/tips/vip" class="btn btn-lg hero-btn">Open VIP tips</NuxtLink>
              <NuxtLink to="/tips/today" class="btn btn-lg hero-btn-outline">See today’s tips</NuxtLink>
            </template>
            <template v-else-if="signedIn">
              <NuxtLink to="/tips/today" class="btn btn-lg hero-btn">See today’s tips</NuxtLink>
              <NuxtLink to="/dashboard" class="btn btn-lg hero-btn-outline">Go to dashboard</NuxtLink>
            </template>
            <template v-else>
              <NuxtLink to="/auth/register" class="btn btn-lg hero-btn">Join free</NuxtLink>
              <NuxtLink to="/tips" class="btn btn-lg hero-btn-outline">See today’s tips</NuxtLink>
            </template>
          </div>
          <p v-if="!signedIn" class="hero-muted mt-4 flex items-center gap-2 text-sm"><span class="badge-18">18+</span>Free to join, no card needed</p>
        </div>
        <div data-slot="next-tip">
          <span class="hero-muted mb-2 block text-sm font-semibold">Next free tip</span>
          <div class="ring-reset text-fg">
          <div class="fx-panel min-h-[120px] overflow-hidden rounded-card bg-surface">
            <template v-if="heroTip">
              <p class="flex flex-wrap items-baseline gap-x-2 bg-surface2 px-4 py-1.5 text-sm"><span class="font-semibold">{{ heroTip.league }}</span><UiLocalTime :value="heroTip.kickoffTime" format="day" class="text-xs text-muted" /><span v-if="heroCountdown" class="ml-auto text-xs font-semibold text-fg">{{ heroCountdown }}</span></p>
              <TipsFixtureRow :tip="heroTip" :heading-level="2" marketing @predict="predict" />
            </template>
            <div v-else-if="up" class="space-y-2 p-4"><div class="skeleton h-4 w-1/3" /><div class="skeleton h-6 w-2/3" /><div class="skeleton h-6 w-1/2" /></div>
            <p v-else class="p-4 text-sm text-muted">No open free tip right now. New picks land before kickoff.</p>
          </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. The record -->
    <section class="container-page mt-16 sm:mt-24" aria-label="Free tips record">
      <div class="border-b border-line pb-10">
        <TipsRecordPanel data-key="home-record" size="lg" />
        <p class="mt-1 text-sm text-muted">Past results do not predict future ones.</p>
        <NuxtLink to="/tips?view=results" class="mt-2 inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-primary underline-offset-2 hover:underline">See every result<UiIcon name="chevronRight" :size="14" /></NuxtLink>
      </div>
      <!-- today's booking-code slip when there is one; otherwise one partner offer line with the VIP reward line
           (both client-loaded; the offer is not for VIPs; nothing without a partner) -->
      <PromoSlipRow placement="home">
        <template #fallback><PromoOfferStrip placement="home" /></template>
      </PromoSlipRow>
    </section>

    <!-- 3 + 4. Next free tips | Predict and rank -->
    <div class="container-page mt-16 grid gap-10 sm:mt-24 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="today-h">
        <div class="mb-3 flex items-baseline justify-between">
          <h2 id="today-h" class="text-4xl sm:text-5xl">Upcoming free tips</h2>
          <NuxtLink to="/tips" class="inline-flex min-h-tap shrink-0 items-center whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline">All tips</NuxtLink>
        </div>
        <TipsFixtureList v-if="todays.length" :tips="todays" :day-level="3" marketing :promos="false" @predict="predict" />
        <div v-else-if="up" class="space-y-2"><div v-for="i in 3" :key="i" class="skeleton h-16" /></div>
        <p v-else class="border-y border-line py-4 text-sm text-muted">Nothing else scheduled yet. Check the results while you wait.</p>
        <a :href="TELEGRAM_URL" target="_blank" rel="noopener" class="mt-4 inline-flex min-h-tap items-center gap-2 text-sm font-semibold text-primary underline-offset-2 hover:underline"><UiTelegramIcon :size="20" />Get new tips on Telegram<UiIcon name="chevronRight" :size="16" /></a>
      </section>

      <section aria-labelledby="rank-h">
        <h2 id="rank-h" class="text-4xl sm:text-5xl">Predict and rank</h2>
        <p class="mt-2 max-w-md text-muted">Call any tip. Right calls earn XP; exact scores earn more.</p>
        <ol v-if="board?.data?.length" class="mt-4 divide-y divide-line border-y border-line" data-slot="leaderboard">
          <li v-for="r in board.data" :key="r.userId" class="flex h-11 items-center gap-3 text-sm">
            <span class="w-8 font-display text-lg tabular-nums">{{ boardRank(r).label }}</span>
            <span class="min-w-0 flex-1 truncate">{{ r.displayName }}</span>
            <span class="tabular-nums text-muted">{{ r.points.toLocaleString("en-GB") }} XP</span>
          </li>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2"><UiButton v-if="signedIn" to="/predictions">My predictions</UiButton><UiButton v-else to="/auth/register">Join free</UiButton><UiButton to="/leaderboard" variant="ghost">Full leaderboard</UiButton></div>
      </section>
    </div>

    <!-- 5. VIP -->
    <section class="vip-scope mt-16 sm:mt-28" aria-labelledby="vip-h">
      <div class="container-page flex flex-col items-start gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="vip-h" class="flex items-center gap-2 text-4xl sm:text-5xl"><UiIcon name="crown" :size="24" class="text-gold" />VIP: every premium pick, with the reasoning</h2>
          <p v-if="isVip" class="mt-1 text-muted">Your VIP is active.</p>
          <p v-else-if="priceLine" class="mt-1 text-muted">From {{ priceLine }}. Cancel any time.</p>
        </div>
        <UiButton v-if="isVip" variant="gold" size="lg" class="shrink-0 whitespace-nowrap" to="/tips/vip">Open VIP tips</UiButton>
        <UiButton v-else variant="gold" size="lg" class="shrink-0 whitespace-nowrap" to="/vip/pricing">See VIP plans</UiButton>
      </div>
    </section>

    <!-- 6. Trust and responsibility -->
    <section class="container-page py-16 sm:py-24" aria-label="Trust and responsibility">
      <ul class="grid gap-4 text-sm sm:grid-cols-3">
        <li class="flex items-start gap-2"><UiIcon name="shieldCheck" :size="18" class="mt-0.5 text-muted" /><span>Tips can lose. Losses stay on the record.</span></li>
        <li class="flex items-start gap-2"><UiIcon name="creditCard" :size="18" class="mt-0.5 text-muted" /><span>Pay by mobile money, card or crypto through Paystack, Korapay or NOWPayments. We never see your card details.</span></li>
        <li class="flex items-start gap-2"><UiIcon name="lifeBuoy" :size="18" class="mt-0.5 text-muted" /><span><span class="badge-18 mr-1">18+</span><NuxtLink to="/responsible-gambling" class="font-semibold underline">Responsible gambling</NuxtLink></span></li>
      </ul>
    </section>
  </article>
</template>
