<script setup lang="ts">
import { METHOD_NOTE } from "~/utils/hubs";
// "How we pick" line shared by the hubs: honest, links to the full record.
withDefaults(defineProps<{ results?: boolean }>(), { results: true });
</script>
<template>
  <div class="border-y border-line py-4 text-sm">
    <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="listChecks" :size="18" />How we pick</h2>
    <p class="mt-2 text-muted">{{ METHOD_NOTE }} No tip is a sure thing: losing runs happen.</p>
    <NuxtLink v-if="results" to="/results" class="mt-2 inline-flex min-h-tap items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline">See every result<UiIcon name="chevronRight" :size="16" /></NuxtLink>
    <p class="mt-1 text-xs text-muted">18+ only. Stake only what you can afford to lose.</p>
  </div>
</template>
