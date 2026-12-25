<script setup lang="ts">
// Admin membership state. Uses `user.subscription { status, currentPeriodEnd, accessEndsAt, inGrace }` when the API
// sends it; falls back to isVip / vipExpiresAt for older responses.
const props = defineProps<{ user: any; compact?: boolean }>();
const s = computed(() => props.user?.subscription ?? null);
const state = computed(() => {
  if (s.value?.status === "past_due") return s.value.inGrace !== false ? "grace" : "due";
  if (s.value?.status === "active" || (props.user?.isVip && !s.value)) return "vip";
  return "free";
});
// active: the paid period end; past due: when access ends (grace end). Never show the grace end as the plan end.
const until = computed(() => {
  const d = s.value ? (s.value.status === "past_due" ? s.value.accessEndsAt || s.value.currentPeriodEnd : s.value.currentPeriodEnd || s.value.accessEndsAt) : props.user?.vipExpiresAt;
  return d ? formatDate(d) : null;
});
</script>
<template>
  <span class="inline-flex flex-wrap items-center gap-1.5">
    <template v-if="state === 'grace'"><span class="pill bg-warning-soft text-warning"><UiIcon name="alert" :size="12" />Payment due</span><span v-if="!compact && until" class="text-muted">in grace until {{ until }}</span></template>
    <template v-else-if="state === 'due'"><span class="pill bg-warning-soft text-warning"><UiIcon name="alert" :size="12" />Payment due</span><span v-if="!compact && until" class="text-muted">access ended {{ until }}</span></template>
    <template v-else-if="state === 'vip'"><UiVipBadge /><span v-if="!compact && until" class="text-muted">until {{ until }}</span></template>
    <span v-else-if="!compact" class="text-muted">Free</span>
  </span>
</template>
