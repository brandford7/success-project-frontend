<script setup lang="ts">
// One compact chip: pick (shown in sentence case) and odds after a hairline. The full pick stays in the title.
const props = defineProps<{ pick: string; odds?: number | string }>();
const label = computed(() => formatPick(props.pick));
</script>
<template>
  <span class="pick-badge inline-flex max-w-full items-stretch overflow-hidden rounded-md border border-line-strong/50" :title="label">
    <span class="px-1.5 py-0.5 font-semibold text-fg">{{ label }}</span>
    <span v-if="odds !== undefined && odds !== null && odds !== ''" class="shrink-0 border-l border-line-strong/50 px-1.5 py-0.5 tabular-nums text-muted">{{ Number(odds).toFixed(2) }}</span>
  </span>
</template>
