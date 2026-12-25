<script setup lang="ts">
// A new service worker is waiting. We only reload when the user says so (never mid-prediction).
const pwa = usePwa();
</script>
<template>
  <div v-if="pwa.update.value !== 'idle'" role="status" class="fixed inset-x-3 top-16 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-card border border-line bg-surface p-3 text-sm shadow-pop">
    <span class="flex items-center gap-2"><UiIcon name="refresh" :size="18" class="text-primary" />Update available</span>
    <UiButton size="sm" :loading="pwa.update.value === 'applying'" @click="pwa.applyUpdate()">Reload</UiButton>
  </div>
</template>
