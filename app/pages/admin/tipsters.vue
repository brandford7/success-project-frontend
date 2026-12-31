<script setup lang="ts">
import type { AdminTipsterList, AdminTipsterRow, TipsterStatus } from "~/types/tipsters";
import { formatDate } from "~/utils/format";
// Tipster review: applications queue (oldest first), active, suspended and rejected tipsters. One row per tipster;
// "Review" opens the drawer with the details and the approve / reject / suspend / reinstate actions.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: tipsters", robots: "noindex" });

const api = useApiServices();
const route = useRoute();
const router = useRouter();
const TABS: { value: TipsterStatus; label: string; empty: string }[] = [
  { value: "pending", label: "Applications", empty: "No applications waiting." },
  { value: "active", label: "Active", empty: "No active tipsters yet." },
  { value: "suspended", label: "Suspended", empty: "No suspended tipsters." },
  { value: "rejected", label: "Rejected", empty: "No rejected applications." },
];
const tab = computed<TipsterStatus>(() => (TABS.some((t) => t.value === route.query.status) ? (route.query.status as TipsterStatus) : "pending"));
const list = ref<AdminTipsterList | null>(null);
const loading = ref(true);
const failed = ref(false);
async function load() {
  loading.value = true; failed.value = false;
  try { list.value = await api.adminTipsters.list({ status: tab.value, limit: 50 }); } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);
watch(tab, load);
const rows = computed<AdminTipsterRow[]>(() => list.value?.data ?? []);
const reviewing = ref<string | null>(null);
const openerId = ref("");
function review(r: AdminTipsterRow) { openerId.value = r.id; reviewing.value = r.id; }
const drawerReturn = () => document.querySelector<HTMLElement>(`[data-tipster-id="${openerId.value}"] [data-review]`);
const announce = ref("");
function onChanged(p: { status: string; displayName: string }) { announce.value = `${p.displayName} is now ${p.status}.`; load(); }
const awaiting = computed(() => rows.value.reduce((n, r) => n + (r.awaitingResult || 0), 0));
</script>

<template>
  <div>
    <AdminPageHeader title="Tipsters" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Tipsters' }]">
      <UiButton size="sm" variant="secondary" to="/admin/tips/pending?scope=tipster"><UiIcon name="listChecks" :size="16" />Tipster tips awaiting results</UiButton>
    </AdminPageHeader>
    <p class="mb-3 max-w-[75ch] text-muted">Approve members who apply to post free tips. Their tips are tracked automatically; you settle them on the Settle page like house tips. Reject and suspend need a reason, which the tipster sees.</p>

    <nav class="chip-scroll mb-3 flex gap-1 overflow-x-auto" aria-label="Tipster status">
      <NuxtLink v-for="t in TABS" :key="t.value" :to="{ query: t.value === 'pending' ? {} : { status: t.value } }" class="inline-flex min-h-tap shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold" :class="tab === t.value ? 'bg-primary-soft text-primary' : 'text-fg hover:bg-surface2'" :aria-current="tab === t.value ? 'page' : undefined">
        {{ t.label }}<span class="tabular-nums text-xs" :class="tab === t.value ? '' : 'text-muted'">{{ list?.counts?.[t.value] ?? "" }}</span>
      </NuxtLink>
    </nav>

    <div class="card overflow-hidden">
      <div v-if="loading" class="space-y-px"><div v-for="i in 3" :key="i" class="skeleton h-16 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Tipsters did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!rows.length" :title="TABS.find((t) => t.value === tab)!.empty" icon="users" />
      <ul v-else class="divide-y divide-line">
        <li v-for="r in rows" :key="r.id" :data-tipster-id="r.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
          <TipstersAvatar :name="r.displayName" :size="36" />
          <div class="min-w-0 flex-1 basis-56">
            <p class="flex flex-wrap items-baseline gap-x-2"><span class="font-semibold">{{ r.displayName }}</span><span class="text-xs text-muted">@{{ r.handle }}</span></p>
            <p class="truncate text-xs text-muted">{{ r.email || "No email" }}<template v-if="r.leagues.length"> · {{ r.leagues.join(", ") }}</template></p>
            <p v-if="tab === 'rejected' && r.rejectionReason" class="truncate text-xs">Rejected: {{ r.rejectionReason }}</p>
            <p v-if="tab === 'suspended' && r.suspendedReason" class="truncate text-xs">Suspended: {{ r.suspendedReason }}</p>
            <p v-if="r.pendingDisplayName !== null || r.pendingBio !== null || r.pendingLeagues !== null" class="truncate text-xs font-semibold">Profile changes waiting: {{ [r.pendingDisplayName !== null ? `name "${r.pendingDisplayName}"` : "", r.pendingBio !== null ? "about" : "", r.pendingLeagues !== null ? "leagues" : ""].filter(Boolean).join(", ") }}</p>
            <p v-if="r.strikes" class="text-xs" :class="r.strikes >= 3 ? 'font-semibold text-lost' : ''">{{ r.strikes }} {{ r.strikes === 1 ? "strike" : "strikes" }}<template v-if="r.strikes >= 3">: consider suspending</template></p>
          </div>
          <p class="text-xs text-muted">{{ tab === "pending" ? `Applied ${formatDate(r.appliedAt)}` : `${r.tipCount} ${r.tipCount === 1 ? "tip" : "tips"}` }}<template v-if="r.awaitingResult"> · <span class="font-semibold text-warning">{{ r.awaitingResult }} awaiting result</span></template></p>
          <button type="button" data-review class="btn btn-secondary btn-sm" :aria-label="`Review ${r.displayName}`" @click="review(r)"><UiIcon name="eye" :size="16" />Review</button>
        </li>
      </ul>
    </div>
    <p v-if="awaiting && tab === 'active'" class="mt-2 text-xs text-muted">{{ awaiting }} tipster {{ awaiting === 1 ? "tip is" : "tips are" }} past kickoff and waiting for a result.</p>
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>

    <AdminTipsterDrawer :tipster-id="reviewing" :return-to="drawerReturn" @close="reviewing = null" @changed="onChanged" />
  </div>
</template>
