<script setup lang="ts">
// Compliance line on every promo unit: the "Sponsored" / "Ad" label, then 18+ · T&Cs apply · Play responsibly,
// linking to the responsible-gambling page.
// `labelShown=false` when the unit already shows its label elsewhere (the sponsored list row's "Ad" column).
withDefaults(defineProps<{ label?: "Sponsored" | "Ad"; labelShown?: boolean }>(), { label: "Sponsored", labelShown: true });
</script>
<template>
  <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
    <template v-if="labelShown"><span class="font-semibold uppercase tracking-wide">{{ label }}</span>
    <span aria-hidden="true">·</span></template>
    <NuxtLink to="/responsible-gambling" class="inline-flex min-h-tap items-center underline-offset-2 hover:text-fg hover:underline">18+ · T&amp;Cs apply · Play responsibly</NuxtLink>
  </p>
</template>
