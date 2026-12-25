<script setup lang="ts">
// The public track record: form strip + counts from the same lists. Labelled honestly (free tips unless the viewer is
// VIP and therefore sees every tier). On any failed request it shows a retryable error, never zeros.
const props = withDefaults(defineProps<{ dataKey?: string; size?: "lg" | "sm"; headingLevel?: 2 | 3 }>(), { size: "sm", headingLevel: 2 });
const auth = useAuthStore();
const { data: record, pending, error, refresh } = useTrackRecord();
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const title = computed(() => (mounted.value && auth.hasActiveVip ? "All tips record" : "Free tips record"));
const sentence = computed(() => recordSentence(record.value?.stats));
</script>
<template>
  <div>
    <component :is="`h${headingLevel}`" :class="size === 'lg' ? 'text-4xl sm:text-5xl' : 'font-sans text-base font-semibold'">{{ title }}</component>
    <div class="mt-3 min-h-[56px]" aria-live="polite">
      <p v-if="error" class="text-sm text-muted">{{ isRateLimited(error) ? rateLimitMessage(error) : "The record could not load." }} <button type="button" class="font-semibold text-primary underline" @click="refresh()">Try again</button></p>
      <template v-else-if="record">
        <TipsFormStrip :results="record.form" />
        <p v-if="sentence" class="mt-2" :class="size === 'lg' ? 'text-lg' : 'text-sm'">{{ sentence }}</p>
        <p v-else class="mt-2 text-sm text-muted">No settled tips yet. The first results will appear here.</p>
      </template>
      <div v-else-if="pending" class="space-y-2"><div class="skeleton h-6 w-56" /><div class="skeleton h-4 w-72" /></div>
    </div>
  </div>
</template>
