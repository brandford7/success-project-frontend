<script setup lang="ts">
// The football "form guide": last settled results, newest on the right. Never padded to look fuller.
const props = defineProps<{ results: string[] }>();
const LETTER: Record<string, string> = { won: "W", lost: "L", void: "V" };
const CLS: Record<string, string> = { won: "bg-won-soft text-won", lost: "bg-lost-soft text-lost", void: "bg-void-soft text-void" };
const label = computed(() => {
  const c = (k: string) => props.results.filter((r) => r === k).length;
  return `Last ${props.results.length} results: ${c("won")} won, ${c("lost")} lost, ${c("void")} void`;
});
</script>
<template>
  <ol v-if="results.length" class="flex flex-wrap gap-1" :aria-label="label">
    <li v-for="(r, i) in results" :key="i" class="grid h-[22px] w-[22px] place-items-center rounded-[5px] text-xs font-extrabold" :class="CLS[r]" aria-hidden="true">{{ LETTER[r] }}</li>
  </ol>
</template>
