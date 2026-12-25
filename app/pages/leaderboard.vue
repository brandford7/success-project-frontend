<script setup lang="ts">
import type { LeaderboardPeriod } from "~/types/gamification";
const auth = useAuthStore();
const api = useApiServices();
useSeoMeta({
  title: "Leaderboard",
  description: "See the top tipsters ranked by prediction points: all-time, monthly and weekly leaderboards.",
});

const period = ref<LeaderboardPeriod>("all_time");
const page = ref(1);
const { data, pending, error, refresh } = await useAsyncData("leaderboard", () => api.gamification.leaderboard(period.value, page.value, 20), { watch: [period, page] });
watch(period, () => (page.value = 1));
// `mounted` gates auth-dependent markup: the plugin hydrates the session at app:mounted, which can run before this (async)
// page has hydrated, so reading auth state during hydration made the guest-only "Sign in" line mismatch the SSR HTML.
const mounted = ref(false);
onMounted(async () => {
  mounted.value = true;
  auth.hydrate();
  if (auth.isAuthenticated && (await auth.ensureToken())) refresh(); // adds "me" rank
});
const periods: [LeaderboardPeriod, string][] = [["all_time", "All time"], ["monthly", "This month"], ["weekly", "This week"]];
const meId = computed(() => auth.user?.id ?? null);
const MEDAL = ["text-gold", "text-void", "text-warning"];
// podium only when the top three are not tied with the next player (otherwise the table's medals say it)
const rk = computed(() => rankLabels(data.value?.data ?? []));
const podium = computed(() => {
  const rows = page.value === 1 ? data.value?.data ?? [] : [];
  if (rows.length < 3 || (rows[3] && rows[3].points === rows[2].points) || rows[1].points === rows[0].points || rows[2].points === rows[1].points) return [];
  return rows.slice(0, 3).sort((a, b) => [2, 1, 3].indexOf(a.rank) - [2, 1, 3].indexOf(b.rank));
});
const meLabel = computed(() => (data.value?.me ? myRankLabel(data.value.data ?? [], data.value.me) : ""));
const totalPages = computed(() => data.value?.meta.totalPages ?? 1);
</script>

<template>
  <!-- page root is not a div: sections below are measured as sections (Hallmark render tier) -->
  <article>
    <section class="pitch-bg" aria-label="Page header">
      <div class="container-page max-w-3xl py-5">
        <h1 class="text-3xl font-extrabold sm:text-4xl">Leaderboard</h1>
        <p class="hero-muted mt-1">XP comes from correct predictions, odds bonuses and exact-score calls.</p>
      </div>
    </section>
    <section class="container-page max-w-3xl py-5">
      <div class="flex gap-2" role="group" aria-label="Period">
        <button v-for="p in periods" :key="p[0]" type="button" class="chip" :aria-pressed="period === p[0]" @click="period = p[0]">{{ p[1] }}</button>
      </div>

      <ol v-if="podium.length === 3" class="mt-5 hidden grid-cols-3 items-end gap-3 sm:grid" aria-label="Top three">
        <li v-for="r in podium" :key="r.userId" class="flex flex-col items-center justify-end border-b-2 border-line pb-3 text-center" :class="r.rank === 1 ? 'min-h-[88px]' : r.rank === 2 ? 'min-h-[72px]' : 'min-h-[64px]'">
          <UiIcon name="medal" :size="22" :class="MEDAL[r.rank - 1]" class="mx-auto" />
          <p class="mt-1 text-3xl font-extrabold tabular-nums">{{ r.rank }}</p>
          <p class="mt-1 truncate font-semibold">{{ r.displayName }}</p>
          <p class="text-sm tabular-nums text-muted">{{ r.points.toLocaleString("en-GB") }} XP</p>
        </li>
      </ol>

      <p v-if="!data?.me && !(mounted && auth.isAuthenticated)" class="mt-4 text-sm text-muted"><NuxtLink to="/auth/login?redirect=/leaderboard" class="font-semibold text-primary underline">Sign in</NuxtLink> to see your own rank.</p>

      <div id="lb-panel" aria-live="polite" class="mt-4">
        <UiSkeleton v-if="pending && !data" :lines="8" height="2.5rem" />
        <UiEmptyState v-else-if="error" title="The leaderboard did not load" text="Try again in a moment." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
        <UiEmptyState v-else-if="!data?.data.length" title="No rankings yet" text="Make predictions to get on the board." icon="trophy"><UiButton to="/tips">Browse tips</UiButton></UiEmptyState>
        <LazyGamificationLeaderboardTable hydrate-on-visible v-else :rows="data.data" :me-id="meId" />
      </div>

      <nav v-if="totalPages > 1" class="mt-4 flex items-center justify-between" aria-label="Pagination">
        <UiButton variant="secondary" size="sm" :disabled="page <= 1" @click="page--">Previous</UiButton>
        <span class="text-sm text-muted">Page {{ page }} of {{ totalPages }}</span>
        <UiButton variant="secondary" size="sm" :disabled="page >= totalPages" @click="page++">Next</UiButton>
      </nav>
    </section>
    <div v-if="data?.me" class="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-surface/95 backdrop-blur md:bottom-0" aria-label="Your rank">
      <div class="container-page flex max-w-3xl items-center justify-between py-2.5 text-sm">
        <span class="font-semibold">You</span>
        <span><strong class="font-display text-lg tabular-nums">{{ meLabel.startsWith("=") ? meLabel : "#" + meLabel }}</strong> <span class="tabular-nums text-muted">{{ data.me.points }} XP</span></span>
      </div>
    </div>
  </article>
</template>
