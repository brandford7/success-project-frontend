<script setup lang="ts">
// VIP tips posted by the automation wait here for the owner. Approve publishes the tip now (members get the usual
// "new VIP tips" alert); Reject deletes it. Tips not approved before kick-off are removed by the server.
import { toast } from "@hoppscotch/vue-sonner";
import type { HeldTip } from "~/composables/useApiServices";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: VIP approvals", robots: "noindex" });

const api = useApiServices();
const items = ref<HeldTip[]>([]);
const loading = ref(true);
const failed = ref(false);
const busy = ref("");
async function load() {
  loading.value = true; failed.value = false;
  try { items.value = await api.adminApprovals.list(); } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);

async function act(t: HeldTip, what: "approve" | "reject") {
  if (what === "reject" && !confirm(`Reject and delete ${t.match} (${formatPick(t.pick)})?`)) return;
  busy.value = t.id;
  try {
    if (what === "approve") { await api.adminApprovals.approve(t.id); toast.success(`Published: ${t.match}`); }
    else { await api.adminApprovals.reject(t.id); toast.success(`Rejected: ${t.match}`); }
    await load();
  } catch (e) { toast.error(apiMessage(e, what === "approve" ? "Could not approve" : "Could not reject")); await load(); } finally { busy.value = ""; }
}
</script>

<template>
  <div>
    <h1 class="text-2xl">VIP approvals</h1>
    <p class="mt-1 text-sm text-muted">VIP tips from the automation stay hidden until you approve them. Tips not approved before kick-off are removed.</p>

    <div v-if="loading" class="mt-4 space-y-2"><div v-for="i in 2" :key="i" class="skeleton h-24" /></div>
    <UiEmptyState v-else-if="failed" class="mt-4" title="Could not load the list" text="Check your connection and try again." icon="alert"><UiButton @click="load">Retry</UiButton></UiEmptyState>
    <UiEmptyState v-else-if="!items.length" class="mt-4" title="Nothing waiting" text="New VIP tips from the automation will appear here, and you get an email for each." icon="shieldCheck" />
    <ul v-else class="mt-4 divide-y divide-line border-y border-line">
      <li v-for="t in items" :key="t.id" class="py-4">
        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p class="font-semibold">{{ t.match }} <span class="font-normal text-muted">· {{ t.league }}</span></p>
          <UiLocalTime :value="t.kickoffTime" class="text-sm text-muted" />
        </div>
        <p class="mt-1 text-sm"><span class="font-semibold">{{ formatPick(t.pick) }}</span> at <span class="tabular-nums">{{ Number(t.odds).toFixed(2) }}</span></p>
        <p v-if="t.reasoning" class="mt-2 whitespace-pre-line text-sm text-fg">{{ t.reasoning }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton :loading="busy === t.id" :disabled="!!busy" @click="act(t, 'approve')"><UiIcon name="check" :size="16" />Approve and publish</UiButton>
          <UiButton variant="secondary" :disabled="!!busy" @click="act(t, 'reject')"><UiIcon name="x" :size="16" />Reject</UiButton>
        </div>
      </li>
    </ul>
  </div>
</template>
