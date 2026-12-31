<script setup lang="ts">
import type { TipsterStats } from "~/types/tipsters";
import { RANKED_MIN_SETTLED, formatOdds, formatPct, formatUnits, recordLine, streakLabel, unitsTone } from "~/utils/tipsters";
// A tipster's record as plain figures on hairlines (no boxed stat cards). Level stakes: 1 unit per tip.
const props = defineProps<{ stats: TipsterStats }>();
const cells = computed(() => [
  { label: "Win rate", value: formatPct(props.stats.winRate), hint: props.stats.settled ? `${props.stats.settled} settled` : "Nothing settled yet" },
  { label: "Profit", value: formatUnits(props.stats.profit), cls: unitsTone(props.stats.profit), hint: "1 unit per tip" },
  { label: "ROI", value: formatPct(props.stats.roi, true), cls: props.stats.roi === null ? "" : unitsTone(props.stats.roi), hint: "Profit per unit staked" },
  { label: "Average odds", value: formatOdds(props.stats.avgOdds) },
  { label: "Tips", value: String(props.stats.total), hint: `${props.stats.pending} open` },
  { label: "Streak", value: streakLabel(props.stats.streak) },
]);
</script>
<template>
  <div>
    <dl class="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
      <div v-for="c in cells" :key="c.label" class="bg-bg px-2 py-3 sm:px-3">
        <dt class="text-xs text-muted">{{ c.label }}</dt>
        <dd class="mt-0.5 font-display text-2xl tabular-nums" :class="c.cls">{{ c.value }}</dd>
        <dd v-if="c.hint" class="text-xs text-muted">{{ c.hint }}</dd>
      </div>
    </dl>
    <p class="mt-2 text-sm text-muted">{{ recordLine(stats) }}<template v-if="stats.isNew">. Not ranked yet: {{ Math.min(stats.settled, RANKED_MIN_SETTLED) }} of {{ RANKED_MIN_SETTLED }} settled.</template></p>
  </div>
</template>
