<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Achievements", robots: "noindex" });
const api = useApiServices();
const loading = ref(true);
const failed = ref(false);
const all = ref<any[]>([]);
const mine = ref<any[]>([]);
const stats = ref<any>(null);
onMounted(async () => {
  try {
    const [a, m] = await Promise.all([api.gamification.badges(), api.gamification.myBadges()]);
    all.value = a; mine.value = m;
    api.gamification.stats().then((x) => (stats.value = x)).catch(() => {});
  } catch { failed.value = true; } finally { loading.value = false; }
});
// unlocked rows may be {badge:{...}} or flat
const unlockedKeys = computed(() => mine.value.map((m) => { const b = m.badge ?? m; return b.code ?? b.id ?? b.name; }));
</script>

<template>
  <div class="container-page py-6">
    <h1 class="text-3xl font-extrabold">Achievements</h1>
    <p class="mt-1 text-muted">{{ unlockedKeys.length }} of {{ all.length }} badges unlocked.</p>
    <div class="mt-5" aria-live="polite">
      <div v-if="loading" class="grid min-h-[640px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true"><div v-for="i in 12" :key="i" class="skeleton h-[150px]" /></div>
      <UiEmptyState v-else-if="failed" title="Could not load badges" icon="alert" />
      <LazyGamificationBadgeGrid hydrate-on-visible v-else :badges="all" :unlocked="unlockedKeys" :stats="stats" />
    </div>
  </div>
</template>
