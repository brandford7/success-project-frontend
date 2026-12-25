<script setup lang="ts">
const { state, decided, read, set, loadAnalytics } = useConsent();
onMounted(() => {
  read();
  loadAnalytics();
});
// While the banner shows on a phone, it publishes its height (--consent-offset) so sticky action bars (the tip page's
// "Predict this match") sit above it instead of underneath.
const el = ref<HTMLElement | null>(null);
const visible = computed(() => !decided.value || state.value === null);
let ro: ResizeObserver | null = null;
function publish() {
  const root = document.documentElement;
  if (!el.value || !visible.value || window.innerWidth >= 768) return root.style.removeProperty("--consent-offset");
  root.style.setProperty("--consent-offset", `${Math.ceil(el.value.getBoundingClientRect().height) + 16}px`);
}
watch([el, visible], () => {
  if (!import.meta.client) return;
  ro?.disconnect();
  if (el.value && typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(publish); ro.observe(el.value); }
  publish();
}, { flush: "post" });
onBeforeUnmount(() => { ro?.disconnect(); if (import.meta.client) document.documentElement.style.removeProperty("--consent-offset"); });
</script>
<template>
  <section v-if="visible" ref="el" aria-label="Cookie consent" class="consent-banner fixed inset-x-3 bottom-[4.5rem] z-50 mx-auto max-w-xl rounded-card border border-line bg-surface p-4 shadow-pop md:bottom-4">
    <p class="text-sm">We use optional analytics and advertising cookies. They load only if you accept. See our <NuxtLink to="/privacy" class="underline">privacy policy</NuxtLink>.</p>
    <div class="mt-3 flex gap-2">
      <UiButton @click="set('granted')">Accept</UiButton>
      <UiButton variant="secondary" @click="set('denied')">Reject</UiButton>
    </div>
  </section>
</template>
