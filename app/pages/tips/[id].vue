<script setup lang="ts">
import type { Tip } from "~/types/tip";
const route = useRoute();
const auth = useAuthStore();
const api = useApiServices();
const id = route.params.id as string;

type TipState = { tip: Tip | null; state: "ok" | "locked" | "notfound" | "error" };
async function fetchTip(): Promise<TipState> {
  try {
    return { tip: await api.tips.get(id), state: "ok" };
  } catch (e: any) {
    const s = e?.response?.status;
    // 403 = premium tip and caller not entitled: show the upsell, not an error
    return { tip: null, state: s === 403 ? "locked" : s === 404 || s === 400 ? "notfound" : "error" };
  }
}
// useAsyncData: fetched once on the server and re-used from the payload on the client (no refetch, no skeleton flash, stable LCP)
const { data: initial } = await useAsyncData(`tip-${id}`, fetchTip);
if (initial.value?.state === "error") throw createError({ statusCode: 500, message: "Could not load this tip" });

const tip = ref<Tip | null>(initial.value?.tip ?? null);
const locked = ref(initial.value?.state === "locked");
const notFound = ref(initial.value?.state === "notfound");
// a missing (or not yet published) tip answers 404, not a soft 200, so it is not indexed or cached as a page
if (import.meta.server && notFound.value) { const ev = useRequestEvent(); if (ev) setResponseStatus(ev, 404); }
const loading = ref(false);
const modalTip = ref<Tip | null>(null);
const predicted = ref(false);
const sub = ref<any>(null);

onMounted(async () => {
  auth.hydrate();
  if (auth.isAuthenticated && (await auth.ensureToken())) {
    if (locked.value) api.billing.mySubscription().then((x) => (sub.value = x)).catch(() => {});
    if (locked.value) {
      // a signed-in VIP may be entitled: silent re-check, no loading state
      const r = await fetchTip();
      if (r.state === "ok") { tip.value = r.tip; locked.value = false; }
    }
    try { predicted.value = (await api.gamification.predictions(1, 100)).data.some((p) => p.tipId === id); } catch {}
  }
});

const teams = computed(() => { const t = (tip.value?.match ?? "").split(/\s+(?:vs\.?|v|-)\s+/i); return t.length === 2 ? t : [tip.value?.match ?? ""]; });
const hasScore = computed(() => tip.value?.homeScore != null && tip.value?.awayScore != null);
const winner = computed(() => (!hasScore.value ? -1 : tip.value!.homeScore! > tip.value!.awayScore! ? 0 : tip.value!.homeScore! < tip.value!.awayScore! ? 1 : -1));
// hide "Market" when it only abbreviates the pick (e.g. BTTS next to "Both teams to score")
const showMarket = computed(() => {
  const c = (tip.value?.category || "").trim();
  if (!c) return false;
  const initials = formatPick(tip.value?.pick || "").split(/\s+/).map((w) => w[0]).join("").toUpperCase();
  return c.toUpperCase() !== initials && !formatPick(tip.value?.pick || "").toLowerCase().includes(c.toLowerCase());
});
const sameDay = ref<Tip[]>([]);
const tipDay = computed(() => (tip.value ? formatDay(new Date(tip.value.kickoffTime)) : ""));
const nowT = ref<number | null>(null);
onMounted(async () => {
  nowT.value = Date.now();
  if (!tip.value) return;
  const d = new Date(tip.value.kickoffTime); const s0 = new Date(d); s0.setUTCHours(0, 0, 0, 0);
  try {
    const r = await api.tips.list({ page: 1, limit: 12, startDate: s0.toISOString(), endDate: new Date(+s0 + 864e5 - 1).toISOString() });
    sameDay.value = r.data.filter((t) => t.id !== tip.value!.id && (!t.isVip || t.pick)).slice(0, 3);
  } catch { /* optional */ }
});
const canPredict = computed(() => !!tip.value && nowT.value !== null && +new Date(tip.value.kickoffTime) > nowT.value);
function openPredict() {
  if (!auth.isAuthenticated) return navigateTo({ path: "/auth/login", query: { redirect: route.fullPath } });
  modalTip.value = tip.value;
}

useSeoMeta({
  title: () => (tip.value ? `${tip.value.match} prediction` : locked.value ? "VIP tip" : "Tip"),
  description: () => (tip.value ? `${tip.value.match} (${tip.value.league}) betting tip and analysis.` : "Football betting tip."),
  robots: () => (notFound.value ? "noindex" : "index, follow"),
});
</script>

<template>
  <div class="container-page max-w-3xl py-5">
    <nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted">
      <ol class="flex flex-wrap items-center gap-1">
        <li><NuxtLink :to="tip?.isVip ? '/tips/vip' : '/tips'" class="inline-flex min-h-tap items-center font-semibold text-primary underline-offset-2 hover:underline">{{ tip?.isVip ? "VIP tips" : "Tips" }}</NuxtLink></li>
        <template v-if="tip"><li aria-hidden="true"><UiIcon name="chevronRight" :size="14" /></li><li class="truncate">{{ teams.length === 2 ? `${teams[0]} v ${teams[1]}` : tip.match }}</li></template>
      </ol>
    </nav>
    <UiSkeleton v-if="loading" :lines="5" height="1.25rem" />
    <UiEmptyState v-else-if="notFound" title="Tip not found" text="It may have been removed by the tipster." icon="search"><UiButton to="/tips">Browse tips</UiButton></UiEmptyState>
    <template v-else-if="locked"><h1 class="sr-only">VIP tip</h1><BillingPastDueBanner v-if="sub?.status === 'past_due' || auth.user?.subscription?.status === 'past_due'" :sub="sub?.status === 'past_due' ? sub : auth.user?.subscription" paused /><UiPaywall v-else /></template>
    <template v-else-if="tip">
      <!-- member in grace: VIP stays visible, with the renewal-failed notice as on /tips/vip and the dashboard -->
      <BillingPastDueBanner v-if="tip.isVip && (sub?.status === 'past_due' || auth.user?.subscription?.status === 'past_due')" class="mb-4" :sub="sub?.status === 'past_due' ? sub : { ...auth.user?.subscription, plan: sub?.plan }" />
      <article class="overflow-hidden rounded-card border border-line bg-surface">
        <div class="flex items-center gap-2 border-b border-line px-4 py-3 sm:px-6">
          <span class="min-w-0 flex-1 truncate text-sm font-semibold text-muted">{{ tip.league }}<template v-if="tip.country">, {{ tip.country }}</template></span>
          <UiVipBadge v-if="tip.isVip" />
          <UiStatusPill :status="tip.status" />
        </div>
        <div class="px-4 py-5 sm:px-6">
          <h1 class="sr-only">{{ tip.match }} prediction</h1>
          <div v-for="(team, i) in teams" :key="i" class="flex min-h-[48px] items-center gap-3" aria-hidden="true">
            <TipsTeamBadge :name="team" :size="40" />
            <span class="min-w-0 flex-1 text-xl" :class="winner === -1 || winner === i ? 'text-fg' : 'text-muted'">{{ team }}</span>
            <span v-if="teams.length === 2 && hasScore" class="w-10 text-right font-display text-3xl tabular-nums" :class="winner === i || winner === -1 ? 'text-fg' : 'text-muted'">{{ i === 0 ? tip.homeScore : tip.awayScore }}</span>
          </div>
          <p class="mt-3 flex items-center gap-1.5 text-sm text-muted"><UiIcon name="clock3" :size="14" /><time :datetime="tip.kickoffTime">{{ formatKickoff(new Date(tip.kickoffTime)) }}</time></p>
        </div>
        <dl class="grid grid-cols-2 gap-px border-t border-line bg-line">
          <div class="col-span-2 bg-surface px-4 py-3 sm:px-6"><dt class="text-xs text-muted">Pick</dt><dd class="mt-0.5 text-lg font-semibold">{{ formatPick(tip.pick) }}</dd></div>
          <div class="bg-surface px-4 py-3 sm:px-6" :class="showMarket ? '' : 'col-span-2'"><dt class="text-xs text-muted">Odds</dt><dd class="mt-0.5 font-display text-xl tabular-nums">{{ Number(tip.odds).toFixed(2) }}</dd></div>
          <div v-if="showMarket" class="bg-surface px-4 py-3 sm:px-6"><dt class="text-xs text-muted">Market</dt><dd class="mt-0.5 font-semibold">{{ formatMarket(tip.category) }}</dd></div>
        </dl>
      </article>

      <section class="mt-6" aria-labelledby="why-h">
        <h2 id="why-h" class="text-2xl">Why this pick</h2>
        <p v-if="tip.reasoning" class="mt-2 max-w-[65ch] whitespace-pre-line text-base leading-relaxed">{{ tip.reasoning }}</p>
        <p v-else class="mt-2 text-muted">No write-up for this pick.</p>
      </section>
      <section v-if="sameDay.length" class="mt-8" aria-labelledby="more-h">
        <h2 id="more-h" class="mb-3 min-w-0 break-words text-2xl">More tips on {{ tipDay }}</h2>
        <TipsFixtureList :tips="sameDay" :group-by-day="false" :day-level="3" />
      </section>
      <NuxtLink to="/tips" class="mt-4 inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-primary hover:underline">Back to all tips<UiIcon name="chevronRight" :size="14" /></NuxtLink>
      <p v-if="tip.resultNotes" class="mt-4 text-sm text-muted">Result note: {{ tip.resultNotes }}</p>

      <div v-if="tip.status === 'pending'" class="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom)+var(--consent-offset,0px))] z-30 border-t border-line bg-surface/95 p-3 backdrop-blur md:static md:mt-6 md:border-0 md:bg-transparent md:p-0">
        <p v-if="predicted" class="flex items-center justify-center gap-2 font-semibold text-primary md:justify-start"><UiIcon name="circleCheck" />Your call is in</p>
        <UiButton v-else-if="canPredict" block size="lg" class="md:w-auto" @click="openPredict"><UiIcon name="target" />Predict this match</UiButton>
      </div>
      <p class="mt-6 pb-16 text-sm text-muted md:pb-0">Not financial advice. Tips are opinions and can lose. 18+ only.</p>
    </template>
    <LazyTipsPredictModal v-if="modalTip" :tip="modalTip" @close="modalTip = null" @done="predicted = true" />
  </div>
</template>
