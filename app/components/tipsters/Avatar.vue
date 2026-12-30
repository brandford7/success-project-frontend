<script setup lang="ts">
import { initials } from "~/utils/tipsters";
// Neutral initials circle for a tipster (no photos, no generated images).
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 40 });
const text = computed(() => initials(props.name));
</script>
<template>
  <span class="grid shrink-0 place-items-center rounded-full border border-line bg-surface2 font-semibold text-fg/80" :style="{ width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px' }" aria-hidden="true">{{ text }}</span>
</template>
