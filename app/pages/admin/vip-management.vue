<script setup lang="ts">
// Legacy page kept until the owner approves removing it: granting by plan with an audit trail lives in Users and Subscriptions.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: VIP (legacy)", robots: "noindex" });
const { $api } = useNuxtApp();
const stats = ref<any>(null);
onMounted(async () => { try { stats.value = (await $api.get("/users/vip/stats")).data; } catch {} });
const cells = computed(() => (stats.value ? [
  { label: "VIP members", value: stats.value.totalVips },
  { label: "Active", value: stats.value.activeVips, tone: "won" as const },
  { label: "Expired", value: stats.value.expiredVips },
] : []));
</script>
<template>
  <div>
    <AdminPageHeader title="VIP (legacy)" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'VIP (legacy)' }]" />
    <AdminStatCells v-if="cells.length" :cells="cells" />
    <div class="card card-pad mt-6 max-w-2xl">
      <p class="flex items-start gap-2"><UiIcon name="info" class="mt-0.5 text-primary" /><span>Granting VIP by pasting a user ID has moved. Find the member in <strong>Users</strong> or <strong>Subscriptions</strong> and use the Membership tab: it grants a real plan and records the action in the audit trail.</span></p>
      <div class="mt-4 flex flex-wrap gap-2"><UiButton size="sm" to="/admin/users">Open Users</UiButton><UiButton size="sm" variant="secondary" to="/admin/subscriptions">Open Subscriptions</UiButton></div>
    </div>
  </div>
</template>
