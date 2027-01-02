<script setup lang="ts">
import type { Tip } from "~/types/tip";
const route = useRoute();
const auth = useAuthStore();
const api = useApiServices();
const config = useRuntimeConfig();
// URL: /tips/<home>-vs-<away>-<yyyy-mm-dd>-<uuid> (utils/tipUrl.ts). Only the uuid at the end identifies the tip.
const param = String(route.params.id ?? "");
const id = tipIdFromSlug(param) ?? "";

/** Locked VIP tip: public match details from the API's 403 body (never the pick, odds or reasoning). */
type Teaser = { id: string; match: string; league?: string | null; kickoffTime: string; status?: string };
type TipState = { tip: Tip | null; teaser?: Teaser | null; day?: Tip[]; state: "ok" | "locked" | "notfound" | "error" };
async function fetchTip(): Promise<TipState> {
  if (!id) return { tip: null, state: "notfound" };
  try {
    return { tip: await api.tips.get(id), state: "ok" };
  } catch (e: any) {
    const s = e?.response?.status;
    // 403 = premium tip and caller not entitled: show the upsell, not an error
    const t = e?.response?.data?.teaser;
    const teaser = s === 403 && t && typeof t.match === "string" && typeof t.kickoffTime === "string" && t.id === id ? (t as Teaser) : null;
    return { tip: null, teaser, state: s === 403 ? "locked" : s === 404 || s === 400 ? "notfound" : "error" };
  }
}
/** Other tips on the tip's (UTC) day: internal links in the server HTML, and the title check for a repeated match. */
async function fetchDay(t: Tip): Promise<Tip[]> {
  const s0 = new Date(t.kickoffTime); s0.setUTCHours(0, 0, 0, 0);
  try {
    return (await api.tips.list({ page: 1, limit: 12, startDate: s0.toISOString(), endDate: new Date(+s0 + 864e5 - 1).toISOString() })).data;
  } catch { return []; } // optional
}
// useAsyncData: fetched once on the server and re-used from the payload on the client (no refetch, no skeleton flash, stable LCP)
const { data: initial } = await useAsyncData(`tip-${id}`, async () => {
  const r = await fetchTip();
  if (r.tip) r.day = await fetchDay(r.tip);
  return r;
});
if (initial.value?.state === "error") throw createError({ statusCode: 500, message: "Could not load this tip" });

// One URL per tip: the bare-uuid form, an old team spelling or a wrong date answers 301 to the canonical slug URL
// (on the server; on the client the history entry is replaced). A locked tip without a teaser keeps its URL.
const canonicalOf = initial.value?.tip ?? initial.value?.teaser ?? null;
if (canonicalOf && param !== tipSlug(canonicalOf)) {
  await navigateTo({ path: tipPath(canonicalOf), query: route.query, hash: route.hash }, { redirectCode: 301, replace: true });
}

const tip = ref<Tip | null>(initial.value?.tip ?? null);
const locked = ref(initial.value?.state === "locked");
const notFound = ref(initial.value?.state === "notfound");
// a missing (or not yet published) tip answers 404, not a soft 200, so it is not indexed or cached as a page
if (import.meta.server && notFound.value) { const ev = useRequestEvent(); if (ev) setResponseStatus(ev, 404); }
// locked VIP pages are thin by design: kept out of the index (meta robots below plus the header)
if (import.meta.server && locked.value) { const ev = useRequestEvent(); if (ev) setResponseHeader(ev, "X-Robots-Tag", "noindex, follow"); }
const teaser = computed(() => initial.value?.teaser ?? null);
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
// visible crumb and JSON-LD crumb point at the same league hub (/tips/league/<slug>)
const leagueHub = computed(() => (tip.value?.league && slugify(tip.value.league) ? `/tips/league/${slugify(tip.value.league)}` : ""));
const dayTips = computed<Tip[]>(() => initial.value?.day ?? []);
const sameDay = computed(() => dayTips.value.filter((t) => t.id !== tip.value?.id && (!t.isVip || t.pick)).slice(0, 3));
const tipDay = computed(() => (tip.value ? formatDay(new Date(tip.value.kickoffTime)) : ""));
const nowT = ref<number | null>(null);
onMounted(() => { nowT.value = Date.now(); });
const canPredict = computed(() => !!tip.value && nowT.value !== null && +new Date(tip.value.kickoffTime) > nowT.value);
function openPredict() {
  if (!auth.isAuthenticated) return navigateTo({ path: "/auth/login", query: { redirect: route.fullPath } });
  modalTip.value = tip.value;
}

// Titles are unique per tip: match, date with the year, league, plus the market when the same match has another tip
// that day. Free tips put the pick in the description; VIP tips never do (and are noindex).
const repeatedMatch = computed(() => !!tip.value && dayTips.value.some((t) => t.id !== tip.value!.id && matchName(t.match) === matchName(tip.value!.match)));
const seoTitle = computed(() => {
  if (tip.value && !tip.value.isVip) return tipTitle(tip.value, repeatedMatch.value ? formatMarket(tip.value.category) : null);
  if (tip.value || locked.value) return lockedTipTitle(tip.value ?? teaser.value);
  return "Tip not found";
});
const seoDescription = computed(() => {
  if (tip.value) return tipDescription(tip.value, tip.value.isVip ? undefined : formatPick(tip.value.pick));
  if (locked.value) return lockedTipDescription(teaser.value);
  return "Football betting tip.";
});
const heading = computed(() => (tip.value && !tip.value.isVip ? `${matchName(tip.value.match)} prediction, ${seoDate(tip.value.kickoffTime)}` : seoTitle.value));
useSeoMeta({
  title: seoTitle,
  description: seoDescription,
  ogTitle: seoTitle,
  ogDescription: seoDescription,
  robots: () => (notFound.value || locked.value || tip.value?.isVip ? "noindex, follow" : "index, follow"),
});
// Structured data for free tips only: the trail and the match (no odds, picks, offers or ratings)
useHead({
  script: () => (tip.value && !tip.value.isVip
    ? [
        { key: "ld-breadcrumb", type: "application/ld+json", innerHTML: ldJson(tipBreadcrumbLd(String(config.public.siteUrl), tip.value)) },
        { key: "ld-event", type: "application/ld+json", innerHTML: ldJson(sportsEventLd(String(config.public.siteUrl), tip.value)) },
      ]
    : []),
});
</script>

<template>
  <div class="container-page max-w-3xl py-5">
    <nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted">
      <ol class="flex flex-wrap items-center gap-1">
        <li><NuxtLink :to="tip?.isVip ? '/tips/vip' : '/tips'" class="inline-flex min-h-tap items-center font-semibold text-primary underline-offset-2 hover:underline">{{ tip?.isVip ? "VIP tips" : "Tips" }}</NuxtLink></li>
        <template v-if="tip && !tip.isVip && leagueHub"><li aria-hidden="true"><UiIcon name="chevronRight" :size="14" /></li><li><NuxtLink :to="leagueHub" class="inline-flex min-h-tap items-center font-semibold text-primary underline-offset-2 hover:underline">{{ tip.league }}</NuxtLink></li></template>
        <template v-if="tip"><li aria-hidden="true"><UiIcon name="chevronRight" :size="14" /></li><li class="truncate">{{ teams.length === 2 ? `${teams[0]} v ${teams[1]}` : tip.match }}</li></template>
      </ol>
    </nav>
    <UiSkeleton v-if="loading" :lines="5" height="1.25rem" />
    <UiEmptyState v-else-if="notFound" title="Tip not found" text="It may have been removed by the tipster." icon="search"><UiButton to="/tips">Browse tips</UiButton></UiEmptyState>
    <template v-else-if="locked"><h1 class="mb-4 min-w-0 break-words text-2xl">{{ seoTitle }}</h1><BillingPastDueBanner v-if="sub?.status === 'past_due' || auth.user?.subscription?.status === 'past_due'" :sub="sub?.status === 'past_due' ? sub : auth.user?.subscription" paused /><UiPaywall v-else /></template>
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
          <div v-for="(team, i) in teams" :key="i" class="flex min-h-[48px] items-center gap-3" aria-hidden="true">
            <TipsTeamBadge :name="team" :size="40" />
            <span class="min-w-0 flex-1 text-xl" :class="winner === -1 || winner === i ? 'text-fg' : 'text-muted'">{{ team }}</span>
            <span v-if="teams.length === 2 && hasScore" class="w-10 text-right font-display text-3xl tabular-nums" :class="winner === i || winner === -1 ? 'text-fg' : 'text-muted'">{{ i === 0 ? tip.homeScore : tip.awayScore }}</span>
          </div>
          <h1 class="mt-3 min-w-0 break-words font-sans text-lg font-semibold leading-snug">{{ heading }}</h1>
          <p class="mt-1 flex items-center gap-1.5 text-sm text-muted"><UiIcon name="clock3" :size="14" /><UiLocalTime :value="tip.kickoffTime" /></p>
        </div>
        <dl class="grid grid-cols-2 gap-px border-t border-line bg-line">
          <div class="col-span-2 bg-surface px-4 py-3 sm:px-6"><dt class="text-xs text-muted">Pick</dt><dd class="mt-0.5 text-lg font-semibold">{{ formatPick(tip.pick) }}</dd><dd v-if="isLowerConfidence(tip)" class="mt-0.5 text-sm text-muted">Lower confidence pick: below our usual standard, so we post it free. The write-up below says why.</dd></div>
          <div class="bg-surface px-4 py-3 sm:px-6" :class="showMarket ? '' : 'col-span-2'"><dt class="text-xs text-muted">Odds</dt><dd class="mt-0.5 font-display text-xl tabular-nums">{{ Number(tip.odds).toFixed(2) }}</dd></div>
          <div v-if="showMarket" class="bg-surface px-4 py-3 sm:px-6"><dt class="text-xs text-muted">Market</dt><dd class="mt-0.5 font-semibold">{{ formatMarket(tip.category) }}</dd></div>
        </dl>
        <!-- sponsored "bet this tip" line: only before kickoff, nothing at all without a partner -->
        <PromoTipBetLine v-if="tip.status === 'pending'" :tip-id="tip.id" :kickoff-time="tip.kickoffTime" :status="tip.status" />
      </article>

      <section class="mt-6" aria-labelledby="why-h">
        <h2 id="why-h" class="text-2xl">Why this pick</h2>
        <p v-if="tip.reasoning" class="mt-2 max-w-[65ch] whitespace-pre-line text-base leading-relaxed">{{ tip.reasoning }}</p>
        <p v-else class="mt-2 text-muted">No write-up for this pick.</p>
      </section>
      <section v-if="sameDay.length" class="mt-8" aria-labelledby="more-h">
        <h2 id="more-h" class="mb-3 min-w-0 break-words text-2xl">More tips on {{ tipDay }}</h2>
        <TipsFixtureList :tips="sameDay" :group-by-day="false" :day-level="3" :promos="false" />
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
