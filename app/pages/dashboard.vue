<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Tip } from "~/types/tip";
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Dashboard", robots: "noindex" });

const auth = useAuthStore();
const api = useApiServices();
const loading = ref(true);
const stats = ref<any>(null);
const streaks = ref<any>(null);
const sub = ref<any>(null);
const next = ref<Tip[]>([]);
const checking = ref(false);
const modalTip = ref<Tip | null>(null);

async function load() {
  const [s, st, su, tips, preds] = await Promise.allSettled([
    api.gamification.stats(),
    api.gamification.streaks(),
    api.billing.mySubscription(),
    api.tips.list({ status: "pending" as any, page: 1, limit: 20 }),
    api.gamification.predictions(1, 100),
  ]);
  if (s.status === "fulfilled") stats.value = s.value;
  if (st.status === "fulfilled") streaks.value = st.value;
  if (su.status === "fulfilled") sub.value = su.value;
  if (tips.status === "fulfilled") {
    const done = new Set(preds.status === "fulfilled" ? preds.value.data.map((p) => p.tipId) : []);
    const now = Date.now();
    next.value = tips.value.data
      .filter((t) => !done.has(t.id) && +new Date(t.kickoffTime) > now && (!t.isVip || t.pick))
      .sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime))
      .slice(0, 3);
  }
  loading.value = false;
}
onMounted(() => { auth.fetchUser(); load(); });

async function checkIn() {
  checking.value = true;
  try {
    await api.gamification.checkIn();
    toast.success("Checked in, 5 XP added");
    await load();
  } catch (e) { toast.error(apiMessage(e, "Check-in failed")); } finally { checking.value = false; }
}
// the user's own name is never masked (masking is only for other players on public lists)
const name = computed(() => auth.user?.email?.split("@")[0] || auth.user?.phoneNumber || "there");
const accuracy = computed(() => {
  const s = stats.value;
  if (!s || !s.predictionsSettled) return null;
  return Math.round(s.accuracy * (s.accuracy <= 1 ? 100 : 1));
});
const pastDue = computed(() => sub.value?.status === "past_due" || auth.user?.subscription?.status === "past_due");
const vipLive = computed(() => sub.value && ["active", "past_due"].includes(sub.value.status));
function done(id: string) { next.value = next.value.filter((t) => t.id !== id); }
</script>

<template>
  <div class="container-page max-w-4xl space-y-6 py-6">
    <!-- header row: who, level, streak, XP bar -->
    <section aria-label="Your level">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 class="text-3xl sm:text-4xl">Hi, {{ name }}</h1>
        <span v-if="stats" class="pill bg-primary-soft text-primary">Level {{ stats.level }}</span>
        <span v-if="streaks" class="inline-flex items-center gap-1 text-sm font-semibold"><UiIcon name="flame" :size="16" class="text-warning" />{{ plural("day", streaks.currentLoginStreak) }}</span>
      </div>
      <UiXpBar v-if="stats" class="mt-4" :points="stats.totalPoints" :level="stats.level" />
    </section>

    <BillingPastDueBanner :sub="sub" />

    <div v-if="auth.user && auth.user.email && !auth.user.emailVerified && !pastDue" class="flex flex-col items-stretch gap-3 rounded-card border border-line bg-surface p-4 sm:flex-row sm:items-center" role="status">
      <UiIcon name="mailWarning" class="hidden text-warning sm:block" />
      <p class="min-w-0 flex-1 text-sm">Verify your email to secure your account.</p>
      <UiButton size="sm" variant="secondary" to="/profile?verify=1">Verify now</UiButton>
    </div>

    <!-- next action first -->
    <section aria-labelledby="next-h">
      <div class="flex items-end justify-between">
        <h2 id="next-h" class="text-2xl">Your next matches</h2>
        <NuxtLink to="/tips" class="inline-flex min-h-tap items-center text-sm font-semibold text-primary underline-offset-2 hover:underline">All tips</NuxtLink>
      </div>
      <div class="mt-3 space-y-3">
        <template v-if="loading"><div class="overflow-hidden rounded-card border border-line bg-surface"><div v-for="i in 3" :key="i" class="flex gap-3 border-t border-line px-4 py-3 first:border-t-0"><div class="skeleton h-8 w-12" /><div class="flex-1 space-y-2"><div class="skeleton h-4 w-2/3" /><div class="skeleton h-4 w-1/2" /></div></div></div></template>
        <TipsFixtureList v-else-if="next.length" :tips="next" :day-level="3" :promos="false" @predict="modalTip = $event" />
        <div v-else class="flex flex-wrap items-center justify-between gap-3 border-y border-line py-4">
          <p class="text-sm text-muted">You have predicted every open match.</p>
          <UiButton size="sm" variant="secondary" to="/tips?view=results">See results</UiButton>
        </div>
      </div>
    </section>

    <!-- stats: one card, figures + labels -->
    <section v-if="stats" class="card grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x" aria-label="Your stats">
      <div class="border-b border-line p-4 sm:border-b-0"><p class="font-display text-2xl tabular-nums">{{ stats.totalPoints.toLocaleString("en-GB") }}</p><p class="text-xs text-muted">XP</p></div>
      <div class="border-b border-l border-line p-4 sm:border-b-0 sm:border-l-0">
        <p class="font-display text-2xl tabular-nums">{{ accuracy === null ? "–" : accuracy + "%" }}</p>
        <p class="text-xs text-muted">{{ accuracy === null ? "Make your first prediction" : `Accuracy, ${stats.predictionsCorrect} of ${stats.predictionsSettled}` }}</p>
      </div>
      <div class="p-4"><p class="font-display text-2xl tabular-nums">{{ stats.currentWinStreak }}</p><p class="text-xs text-muted">Correct in a row, best {{ stats.longestWinStreak }}</p></div>
      <div class="border-l border-line p-4 sm:border-l-0"><p class="font-display text-2xl tabular-nums">{{ stats.allTimeRank ? "#" + stats.allTimeRank : "–" }}</p><p class="text-xs text-muted">All-time rank</p></div>
    </section>

    <!-- today's booking-code slip, or else one partner offer line (not for VIPs, nothing without a partner) -->
    <PromoSlipRow placement="dashboard" class="border-t border-line">
      <template #fallback><PromoOfferStrip placement="dashboard" class="border-t" /></template>
    </PromoSlipRow>

    <!-- check-in -->
    <section v-if="streaks" class="flex flex-wrap items-center justify-between gap-3 border-y border-line py-3" aria-label="Daily check-in">
      <p v-if="streaks.checkedInToday" class="text-sm">Checked in today. Streak {{ plural("day", streaks.currentLoginStreak) }}.</p>
      <p v-else class="text-sm">Daily check-in<template v-if="streaks.nextMilestone">: next bonus at {{ plural("day", streaks.nextMilestone.days ?? streaks.nextMilestone) }}</template>.</p>
      <UiButton v-if="!streaks.checkedInToday" size="sm" :loading="checking" @click="checkIn">Check in, +5 XP</UiButton>
    </section>

    <!-- membership: VIP / past due only; free users get one VIP strip -->
    <section v-if="vipLive && auth.userVerified" class="vip-scope flex flex-wrap items-center justify-between gap-3 rounded-card border p-4" aria-label="Membership">
      <p class="flex items-center gap-2 font-semibold"><UiIcon name="crown" :size="18" class="text-gold" />{{ sub.plan?.name || "VIP" }}<UiStatusPill kind="membership" :status="sub.status" /></p>
      <p v-if="!pastDue && sub.currentPeriodEnd" class="text-sm text-muted">{{ sub.autoRenew ? "Renews" : "Ends" }} {{ formatDate(sub.currentPeriodEnd) }}</p>
      <UiButton size="sm" variant="secondary" to="/profile#membership">Manage</UiButton>
    </section>
    <section v-else-if="!loading && auth.userVerified && !auth.hasActiveVip" class="vip-scope flex flex-wrap items-center justify-between gap-3 rounded-card border p-4" aria-label="VIP">
      <p class="flex items-center gap-2 font-semibold"><UiIcon name="crown" :size="18" class="text-gold" />VIP: every premium pick, with the reasoning</p>
      <UiButton size="sm" variant="gold" to="/vip/pricing">See VIP plans</UiButton>
    </section>

    <LazyTipsPredictModal v-if="modalTip" :tip="modalTip" @close="modalTip = null" @done="done" />
  </div>
</template>
