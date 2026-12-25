<script setup lang="ts">
// One card split by hairlines; each cell is a figure and a label. No icon circles.
defineProps<{ cells: { label: string; value: string | number; tone?: "won" | "lost" | "default"; hint?: string }[] }>();
</script>
<template>
  <dl class="card grid grid-cols-2 overflow-hidden sm:grid-cols-3 lg:flex lg:divide-x lg:divide-line">
    <div v-for="c in cells" :key="c.label" class="border-b border-r border-line p-4 lg:flex-1 lg:border-0">
      <dt class="text-xs text-muted">{{ c.label }}</dt>
      <dd class="mt-0.5 text-2xl font-extrabold tabular-nums" :class="c.tone === 'won' ? 'text-won' : c.tone === 'lost' ? 'text-lost' : 'text-fg'">{{ c.value }}</dd>
      <dd v-if="c.hint" class="text-xs text-muted">{{ c.hint }}</dd>
    </div>
  </dl>
</template>
