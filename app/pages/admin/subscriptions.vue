<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: subscriptions", robots: "noindex" });
const api = useApiServices();
const { $api } = useNuxtApp();
const stats = ref<any>(null);
const checking = ref(false);
const q = ref("");
const results = ref<any[]>([]);
const searching = ref(false);
const searched = ref(false);
const selected = ref<any | null>(null);

async function loadStats() { try { stats.value = (await $api.get("/users/vip/stats")).data; } catch {} }
onMounted(loadStats);
async function checkExpired() {
  checking.value = true;
  try {
    const { data } = await $api.post("/users/vip/check-expired");
    toast.success(`Checked: ${data?.movedToPastDue ?? 0} moved to payment due, ${data?.expired ?? 0} expired`);
    await loadStats();
  } catch (e) { toast.error(apiMessage(e, "Check failed")); } finally { checking.value = false; }
}
async function search() {
  if (q.value.trim().length < 2) return;
  searching.value = true;
  try { results.value = await api.admin.searchUsers(q.value.trim()); searched.value = true; } catch (e) { toast.error(apiMessage(e, "Search failed")); } finally { searching.value = false; }
}
const cells = computed(() => (stats.value ? [
  { label: "VIP members", value: stats.value.totalVips },
  { label: "Active", value: stats.value.activeVips, tone: "won" as const },
  { label: "Expired", value: stats.value.expiredVips },
] : []));
</script>

<template>
  <div>
    <AdminPageHeader title="Subscriptions" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Subscriptions' }]">
      <UiButton size="sm" variant="secondary" :loading="checking" @click="checkExpired"><UiIcon name="refresh" :size="16" />Check expired VIPs</UiButton>
    </AdminPageHeader>
    <AdminStatCells v-if="cells.length" :cells="cells" />

    <section class="card card-pad mt-6 max-w-2xl" aria-labelledby="find-h">
      <h2 id="find-h" class="font-sans text-base font-semibold">Grant, revoke or audit a member</h2>
      <form class="mt-3 flex gap-2" role="search" @submit.prevent="search">
        <div class="relative flex-1">
          <label for="sq" class="sr-only">Search by email or phone</label>
          <UiIcon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input id="sq" v-model="q" class="input input-sm pl-9" type="search" placeholder="Email or phone, at least 2 characters" />
        </div>
        <UiButton type="submit" size="sm" :loading="searching">Search</UiButton>
      </form>
      <ul v-if="results.length" class="mt-3 divide-y divide-line rounded-lg border border-line">
        <li v-for="u in results" :key="u.id"><button type="button" class="flex min-h-tap w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface2" @click="selected = u">
          <span class="min-w-0 flex-1 truncate font-semibold">{{ u.email || u.phoneNumber }}</span><UiVipBadge v-if="u.isVip" /><span v-else class="text-muted">Free</span><UiIcon name="chevronRight" :size="16" class="text-muted" />
        </button></li>
      </ul>
      <p v-else-if="searched" class="mt-3 text-muted">No user matches that search.</p>
      <p class="mt-3 text-xs text-muted">A subscription list by status needs a backend endpoint (listed for the backend); until then, open members from search or the Users page.</p>
    </section>
    <AdminUserDrawer :user="selected" @close="selected = null" @changed="loadStats" />
  </div>
</template>
