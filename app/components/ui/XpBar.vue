<script setup lang="ts">
// Backend rule: level = floor(points / 500) + 1, so XP inside the level is points - (level-1)*500.
// The fill animates transform (scaleX), never width.
const props = defineProps<{ points: number; level: number }>();
const base = computed(() => (props.level - 1) * 500);
const ratio = computed(() => Math.max(0, Math.min(1, (props.points - base.value) / 500)));
</script>
<template>
  <div>
    <p class="mb-1 text-xs tabular-nums text-muted">{{ points - base }} of 500 XP to level {{ level + 1 }}</p>
    <div class="h-1.5 overflow-hidden rounded-full bg-surface2" role="progressbar" :aria-valuenow="Math.round(ratio * 100)" aria-valuemin="0" aria-valuemax="100" :aria-label="`Progress to level ${level + 1}`">
      <div class="h-full origin-left rounded-full bg-primary transition-transform duration-500" :style="{ transform: `scaleX(${ratio})` }" />
    </div>
  </div>
</template>
