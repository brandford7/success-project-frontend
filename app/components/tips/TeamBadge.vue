<script setup lang="ts">
// Neutral initials badge (rounded square, not an avatar circle). Club crests are trademarked: never used.
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 28 });
const initials = computed(() => props.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?");
</script>
<template>
  <span class="grid shrink-0 place-items-center rounded-md bg-surface2 font-semibold text-fg/80" :style="{ width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.39) + 'px' }" aria-hidden="true">{{ initials }}</span>
</template>
