<script setup lang="ts">
withDefaults(defineProps<{ lines?: number; height?: string }>(), { lines: 1, height: "1rem" });
</script>
<template>
  <div aria-hidden="true" class="space-y-2">
    <div v-for="i in lines" :key="i" class="skeleton" :style="{ height, width: i === lines && lines > 1 ? '70%' : '100%' }" />
  </div>
</template>
