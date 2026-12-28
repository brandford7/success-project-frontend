<script setup lang="ts">
// A list of hub links as hairline rows (name, optional detail, chevron). 44 px+ touch targets.
defineProps<{ items: { label: string; to: string; detail?: string; sub?: string; current?: boolean }[]; label: string }>();
</script>
<template>
  <ul class="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface" :aria-label="label">
    <li v-for="i in items" :key="i.to">
      <NuxtLink :to="i.to" class="flex min-h-tap items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-surface2 sm:px-4" :aria-current="i.current ? 'page' : undefined">
        <span class="min-w-0"><span class="font-semibold" :class="i.current ? 'text-primary' : ''">{{ i.label }}</span><span v-if="i.sub" class="ml-2 text-xs text-muted">{{ i.sub }}</span></span>
        <span class="flex shrink-0 items-center gap-1 text-muted"><span v-if="i.detail" class="tabular-nums">{{ i.detail }}</span><UiIcon name="chevronRight" :size="16" aria-hidden="true" /></span>
      </NuxtLink>
    </li>
  </ul>
</template>
