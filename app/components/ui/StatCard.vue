<script setup lang="ts">
defineProps<{ label: string; value: string | number; icon?: string; hint?: string }>();
</script>
<template>
  <div class="card card-pad">
    <div class="flex items-center gap-2 text-sm text-muted"><UiIcon v-if="icon" :name="icon" :size="16" />{{ label }}</div>
    <p class="mt-1 text-2xl font-extrabold">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-muted">{{ hint }}</p>
  </div>
</template>
