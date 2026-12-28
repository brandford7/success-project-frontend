<script setup lang="ts">
import { adSlotVisible } from "~/utils/promotions";
// Shows an ad unit only after consent, and reserves height up front so there is no layout shift.
// Hidden for VIP members (fewer promos is part of VIP). AdSense usually refuses betting/tips sites: see .env.example.
const props = defineProps<{ unit: string }>();
const config = useRuntimeConfig();
const auth = useAuthStore();
const { state, loadAdsense } = useConsent();
const el = ref<HTMLElement | null>(null);
const enabled = computed(() => adSlotVisible({ client: String(config.public.adsenseClient || ""), consent: String(state.value), isVip: !!auth.hasActiveVip }));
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
    <p class="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Ad</p>
    <ins class="adsbygoogle block" :data-ad-client="config.public.adsenseClient" :data-ad-slot="props.unit" data-ad-format="auto" data-full-width-responsive="true" />
  </div>
</template>
