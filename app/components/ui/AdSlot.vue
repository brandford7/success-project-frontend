<script setup lang="ts">
// Shows an ad unit only after consent, and reserves height up front so there is no layout shift.
const props = defineProps<{ unit: string }>();
const config = useRuntimeConfig();
const { state, loadAdsense } = useConsent();
const el = ref<HTMLElement | null>(null);
const enabled = computed(() => !!config.public.adsenseClient && state.value === "granted");
let pushed = false;
async function activate() {
  if (pushed || !enabled.value) return;
  if (await loadAdsense()) {
    pushed = true;
    try { ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({}); } catch {}
  }
}
onMounted(() => {
  if (!("IntersectionObserver" in window)) return activate();
  const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { io.disconnect(); activate(); } }, { rootMargin: "200px" });
  if (el.value) io.observe(el.value);
  onBeforeUnmount(() => io.disconnect());
});
watch(enabled, activate);
</script>
<template>
  <div v-if="enabled" ref="el" class="min-h-[120px]" aria-label="Advertisement" role="complementary">
    <ins class="adsbygoogle block" :data-ad-client="config.public.adsenseClient" :data-ad-slot="props.unit" data-ad-format="auto" data-full-width-responsive="true" />
  </div>
</template>
