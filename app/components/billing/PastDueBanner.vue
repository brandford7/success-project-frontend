<script setup lang="ts">
// One honest message for a failed renewal (past_due). `paused`: shown where VIP content could not load for a
// member in grace (the API may still refuse them); never a paywall or "See VIP plans" for a paying member.
const props = defineProps<{ sub: any; paused?: boolean }>();
const until = computed(() => { const d = props.sub?.accessEndsAt || props.sub?.graceEndsAt || props.sub?.currentPeriodEnd; return d ? formatDate(d) : null; });
</script>
<template>
  <div v-if="sub?.status === 'past_due'" role="status" class="flex flex-col items-stretch gap-3 rounded-card border border-line bg-surface p-4 sm:flex-row sm:items-center">
    <UiIcon name="creditCard" class="hidden text-warning sm:block" />
    <p class="min-w-0 flex-1 text-sm">
      <template v-if="paused">VIP picks are paused until your payment goes through. Update payment to see them again.</template>
      <template v-else>Your {{ sub.plan?.name || "VIP" }} renewal failed.<template v-if="until"> VIP stays on until {{ until }} while you update payment.</template></template>
    </p>
    <UiButton size="sm" to="/vip/pricing">Update payment</UiButton>
  </div>
</template>
