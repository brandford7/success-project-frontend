<script setup lang="ts">
// VIP upsell as a navy/gold panel (the only place gold buttons appear). Shows the real cheapest plan price.
withDefaults(defineProps<{ title?: string; text?: string }>(), {
  title: "This is a VIP pick",
  text: "VIP picks come with odds and the reasoning behind each one.",
});
const auth = useAuthStore();
const api = useApiServices();
const { data: plans } = useAsyncData("paywall-plans", () => api.billing.plans(), { server: false, lazy: true });
const from = computed(() => {
  const ps = plans.value ?? [];
  if (!ps.length) return null;
  const p = [...ps].sort((a, b) => a.priceMinor - b.priceMinor)[0];
  const unit = (p.intervalCount ?? 1) > 1 ? `for ${plural(p.interval, p.intervalCount)}` : `a ${p.interval}`;
  return `From ${formatMoney(p.priceMinor, p.currency)} ${unit}`;
});
</script>
<template>
  <div class="vip-scope rounded-card border p-5 sm:p-6">
    <h2 class="flex items-center gap-2 text-2xl"><UiIcon name="lock" :size="20" class="text-gold" />{{ title }}</h2>
    <p class="mt-1 max-w-md text-muted">{{ text }}</p>
    <p v-if="from" class="mt-2 text-sm font-semibold">{{ from }}. Cancel any time.</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <UiButton variant="gold" to="/vip/pricing">See VIP plans</UiButton>
      <ClientOnly><UiButton v-if="!auth.isAuthenticated" variant="secondary" to="/auth/login">Sign in</UiButton></ClientOnly>
    </div>
  </div>
</template>
