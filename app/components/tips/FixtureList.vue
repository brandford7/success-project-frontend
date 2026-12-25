<script setup lang="ts">
import type { Tip } from "~/types/tip";
// Fixture list: day headings, then one panel per day with competition sub-headings and hairline-divided rows.
const props = withDefaults(defineProps<{ tips: Tip[]; predicted?: Set<string>; order?: "asc" | "desc"; groupByDay?: boolean; dayLevel?: 2 | 3; marketing?: boolean; hideVip?: boolean }>(), { order: "asc", groupByDay: true, dayLevel: 2 });
const emit = defineEmits<{ predict: [Tip] }>();
const groups = computed(() => {
  const dir = props.order === "asc" ? 1 : -1;
  const sorted = [...props.tips].sort((a, b) => dir * (+new Date(a.kickoffTime) - +new Date(b.kickoffTime)));
  const days: { label: string; leagues: { name: string; country?: string; items: Tip[] }[] }[] = [];
  for (const t of sorted) {
    const label = props.groupByDay ? dayGroup(new Date(t.kickoffTime)) : "";
    let day = days[days.length - 1];
    if (!day || day.label !== label) { day = { label, leagues: [] }; days.push(day); }
    let lg = day.leagues.find((l) => l.name === t.league);
    if (!lg) { lg = { name: t.league, country: t.country, items: [] }; day.leagues.push(lg); }
    lg.items.push(t);
  }
  return days;
});
</script>
<template>
  <div class="space-y-6" data-slot="fixtures">
    <section v-for="(d, di) in groups" :key="d.label + di" :aria-label="d.label || 'Fixtures'">
      <component :is="`h${dayLevel}`" v-if="d.label" class="mb-2 font-display text-xl">{{ d.label }}</component>
      <div class="fx-panel overflow-hidden rounded-card border border-line bg-surface">
        <div v-for="(lg, li) in d.leagues" :key="lg.name" :class="li ? 'border-t border-line' : ''">
          <p class="flex items-baseline gap-2 bg-surface2 px-3 py-1.5 text-sm sm:px-4"><span class="font-semibold">{{ lg.name }}</span><span v-if="lg.country" class="text-xs text-muted">{{ lg.country }}</span></p>
          <ul class="divide-y divide-line">
            <li v-for="t in lg.items" :key="t.id"><TipsFixtureRow :tip="t" :heading-level="dayLevel === 2 ? 3 : 4" v-bind="{ ...(marketing ? { marketing: true } : {}), ...(hideVip ? { hideVip: true } : {}) }" :predicted="predicted?.has(t.id)" @predict="emit('predict', $event)" /></li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>
