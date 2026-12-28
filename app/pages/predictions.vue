<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "My predictions", robots: "noindex" });
const api = useApiServices();
const push = usePush();
onMounted(() => push.refresh());
const status = ref("");
const page = ref(1);
const rows = ref<any[]>([]);
const totalPages = ref(1);
const loading = ref(true);
const failed = ref(false);

async function load(reset = false) {
  if (reset) { page.value = 1; rows.value = []; }
  loading.value = true; failed.value = false;
  try {
    const r = await api.gamification.predictions(page.value, 15, status.value || undefined);
    rows.value = reset || page.value === 1 ? r.data : [...rows.value, ...r.data];
    totalPages.value = r.meta.totalPages;
  } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(() => load(true));
watch(status, () => load(true));
const filters = [["", "All"], ["pending", "Awaiting result"], ["correct", "Correct"], ["incorrect", "Wrong"]];
const label: Record<string, string> = { win: "Tip wins", lose: "Tip loses", void: "Void" };
const summary = computed(() => {
  const r = rows.value;
  if (!r.length || status.value) return null;
  const c = (k: string) => r.filter((x) => x.status === k).length;
  const xp = r.reduce((t, x) => t + (x.pointsAwarded || 0), 0);
  return { n: r.length, correct: c("correct"), waiting: c("pending"), xp };
});
</script>

<template>
  <div class="container-page max-w-3xl py-6">
    <h1 class="text-3xl font-extrabold">My predictions</h1>
    <p v-if="summary" class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <span><strong class="tabular-nums">{{ summary.n }}</strong> {{ summary.n === 1 ? "prediction" : "predictions" }}</span>
      <span><strong class="tabular-nums text-won">{{ summary.correct }}</strong> correct</span>
      <span><strong class="tabular-nums">{{ summary.waiting }}</strong> waiting</span>
      <span><strong class="tabular-nums text-primary">{{ summary.xp }}</strong> XP</span>
    </p>
    <ClientOnly><PwaPushPrePrompt v-if="push.showPrePrompt.value" class="mt-4" /></ClientOnly>
    <div class="chip-scroll mt-4 flex gap-2 overflow-x-auto" role="group" aria-label="Filter by result"><button v-for="f in filters" :key="f[0]" type="button" class="chip shrink-0" :aria-pressed="status === f[0]" @click="status = f[0]">{{ f[1] }}</button></div>
    <div class="mt-4" aria-live="polite">
      <UiSkeleton v-if="loading && !rows.length" :lines="5" height="3rem" />
      <UiEmptyState v-else-if="failed" title="Could not load your predictions" text="Your session is safe. Try again in a moment." icon="alert"><UiButton @click="load(true)">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!rows.length" title="No predictions yet" text="Pick a match and make your call." icon="target"><UiButton to="/tips">Browse tips</UiButton></UiEmptyState>
      <ul v-else class="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        <li v-for="p in rows" :key="p.id" class="flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
          <div class="min-w-0">
            <NuxtLink v-if="p.tip?.id || p.tipId" :to="p.tip?.id ? tipPath(p.tip) : `/tips/${p.tipId}`" class="block truncate font-semibold hover:text-primary">{{ p.tip?.match || "Match" }}</NuxtLink>
            <p class="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
              <span>Your call: <span class="text-fg">{{ label[p.predictedOutcome] }}</span></span>
              <span v-if="p.predictedHomeScore != null" class="inline-flex items-center gap-1">Exact score <span class="tabular-nums text-fg">{{ p.predictedHomeScore }}</span><UiIcon name="minus" :size="10" /><span class="tabular-nums text-fg">{{ p.predictedAwayScore }}</span></span>
              <UiLocalTime v-if="p.tip?.kickoffTime" :value="p.tip.kickoffTime" format="day" />
            </p>
          </div>
          <div class="shrink-0 text-right">
            <UiStatusPill kind="prediction" :status="p.status || 'pending'" />
            <p v-if="p.pointsAwarded" class="mt-1 text-sm font-semibold tabular-nums text-primary">+{{ p.pointsAwarded }} XP</p>
          </div>
        </li>
      </ul>
      <div v-if="page < totalPages" class="mt-5 text-center"><UiButton variant="secondary" :loading="loading" @click="(page++, load())">Load more</UiButton></div>
    </div>
  </div>
</template>
