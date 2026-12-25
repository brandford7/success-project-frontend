<script setup lang="ts">
// Breadcrumb + H1 on one row with the page's primary action. No sub-heads.
defineProps<{ title: string; crumbs?: { to?: string; label: string }[] }>();
</script>
<template>
  <div class="mb-5">
    <nav v-if="crumbs?.length" aria-label="Breadcrumb" class="mb-1 text-sm text-muted">
      <ol class="flex flex-wrap items-center gap-1">
        <template v-for="(c, i) in crumbs" :key="i">
          <li><NuxtLink v-if="c.to" :to="c.to" class="hover:text-primary hover:underline">{{ c.label }}</NuxtLink><span v-else>{{ c.label }}</span></li>
          <li v-if="i < crumbs.length - 1" aria-hidden="true"><UiIcon name="chevronRight" :size="14" /></li>
        </template>
      </ol>
    </nav>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-sans text-xl font-extrabold">{{ title }}</h1>
      <div class="flex flex-wrap gap-2"><slot /></div>
    </div>
  </div>
</template>
