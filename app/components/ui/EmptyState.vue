<script setup lang="ts">
withDefaults(defineProps<{ title: string; text?: string; icon?: string }>(), { icon: "ball" });
</script>
<template>
  <div class="flex items-start gap-3 border-y border-line px-1 py-8">
    <UiIcon :name="icon" :size="22" class="mt-0.5 text-muted" />
    <div>
      <h2 class="font-sans text-base font-semibold">{{ title }}</h2>
      <p v-if="text" class="mt-1 max-w-md text-sm text-muted">{{ text }}</p>
      <div class="mt-3 empty:hidden"><slot /></div>
    </div>
  </div>
</template>
