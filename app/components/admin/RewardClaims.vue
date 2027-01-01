<script setup lang="ts">
// Admin -> Promotions -> Reward claims. Check each account ID in the bookmaker's affiliate dashboard, then approve
// (adds 7 VIP days through the audited admin grant; a live VIP period is extended) or reject with a reason. The
// member is emailed either way.
import { toast } from "@hoppscotch/vue-sonner";
import { REWARD_DAYS, REWARD_REASON_MAX, type AdminRewardClaim, type AdminRewardClaimList, type RewardClaimStatus } from "~/utils/booking";
const api = useApiServices();

const FILTERS: { value: RewardClaimStatus | ""; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];
const filter = ref<RewardClaimStatus | "">("pending");
const page = ref(1);
const data = ref<AdminRewardClaimList | null>(null);
const loading = ref(true);
const failed = ref(false);
async function load() {
  loading.value = true; failed.value = false;
  try { data.value = await api.adminRewards.list(filter.value || undefined, page.value); } catch { failed.value = true; } finally { loading.value = false; }
}
watch(filter, () => { page.value = 1; load(); });
watch(page, load);
onMounted(load);
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1));

const busyId = ref("");
const toApprove = ref<AdminRewardClaim | null>(null);
async function approve() {
  const c = toApprove.value; if (!c) return;
  busyId.value = c.id;
  try {
    const r = await api.adminRewards.approve(c.id);
    toast.success(`${REWARD_DAYS} VIP days added${r.vipEndsAt ? `. VIP until ${formatDate(r.vipEndsAt)}` : ""}`);
    toApprove.value = null;
    await load();
  } catch (e) { toast.error(apiMessage(e, "Could not approve")); } finally { busyId.value = ""; }
}
const toReject = ref<AdminRewardClaim | null>(null);
async function reject(reason: string) {
  const c = toReject.value; if (!c) return;
  if (reason.length < 3 || reason.length > REWARD_REASON_MAX) { toast.error(`Give a reason of 3 to ${REWARD_REASON_MAX} characters`); return; }
  busyId.value = c.id;
  try { await api.adminRewards.reject(c.id, reason); toast.success("Claim rejected. The member is emailed the reason."); toReject.value = null; await load(); }
  catch (e) { toast.error(apiMessage(e, "Could not reject")); } finally { busyId.value = ""; }
}
const STATUS = {
  pending: { label: "Pending", cls: "bg-info-soft text-info" },
  approved: { label: "Approved", cls: "bg-won-soft text-won" },
  rejected: { label: "Rejected", cls: "bg-void-soft text-void" },
} as const;
const who = (c: AdminRewardClaim) => c.user.email || c.user.phoneNumber || c.user.id;
</script>

<template>
  <section class="mt-8" aria-labelledby="claims-h">
    <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
      <h2 id="claims-h" class="font-sans text-base font-semibold tracking-normal">Reward claims<span v-if="data?.pending" class="ml-2 pill bg-info-soft text-info">{{ data.pending }} pending</span></h2>
      <div class="seg-group grid-cols-4" role="radiogroup" aria-label="Claim status">
        <button v-for="f in FILTERS" :key="f.label" type="button" role="radio" class="seg px-3" :aria-checked="filter === f.value" @click="filter = f.value">{{ f.label }}</button>
      </div>
    </div>
    <p class="mb-2 text-xs text-muted">Check the account ID in the bookmaker's affiliate dashboard first: it must be a new account opened through our link or code, with a first deposit. One reward per member.</p>
    <div class="card overflow-hidden" :aria-busy="loading || undefined">
      <div v-if="loading && !data" class="space-y-px"><div v-for="i in 3" :key="i" class="skeleton h-16 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Claims did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <p v-else-if="!data?.items.length" class="px-4 py-4 text-muted">{{ filter === "pending" ? "No claims waiting." : "No claims here." }}</p>
      <ul v-else class="divide-y divide-line">
        <li v-for="c in data.items" :key="c.id" :data-claim-id="c.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
          <div class="min-w-0 flex-1 basis-64">
            <p class="flex flex-wrap items-center gap-2"><span class="font-semibold">{{ c.partner.name }}</span><code class="font-sans font-semibold tracking-wide">{{ c.accountId }}</code><span class="pill" :class="STATUS[c.status].cls">{{ STATUS[c.status].label }}</span></p>
            <p class="mt-0.5 truncate text-xs text-muted">{{ who(c) }} · sent {{ formatDate(c.createdAt) }}<template v-if="c.user.vipExpiresAt"> · VIP until {{ formatDate(c.user.vipExpiresAt) }}</template></p>
            <p v-if="c.note" class="mt-0.5 text-xs">Note: {{ c.note }}</p>
            <p v-if="c.status === 'rejected' && c.reason" class="mt-0.5 text-xs text-muted">Reason: {{ c.reason }}</p>
          </div>
          <div v-if="c.status === 'pending'" class="flex gap-2">
            <UiButton size="sm" :loading="busyId === c.id" @click="toApprove = c"><UiIcon name="check" :size="16" />Approve</UiButton>
            <UiButton size="sm" variant="secondary" :disabled="busyId === c.id" @click="toReject = c"><UiIcon name="x" :size="16" />Reject</UiButton>
          </div>
        </li>
      </ul>
      <div v-if="pages > 1" class="flex items-center justify-between border-t border-line px-3 py-2 text-sm sm:px-4">
        <UiButton size="sm" variant="ghost" :disabled="page <= 1" @click="page--">Previous</UiButton>
        <span class="text-muted">Page {{ page }} of {{ pages }}</span>
        <UiButton size="sm" variant="ghost" :disabled="page >= pages" @click="page++">Next</UiButton>
      </div>
    </div>
    <AdminConfirmDialog :open="!!toApprove" :danger="false" :title="`Approve and add ${REWARD_DAYS} VIP days?`" :body="toApprove ? `${who(toApprove)} gets ${REWARD_DAYS} days of VIP (added to the end of a live VIP period) for ${toApprove.partner.name} account ${toApprove.accountId}, and an email.` : ''" confirm-label="Approve" :busy="!!busyId" @close="toApprove = null" @confirm="approve" />
    <AdminConfirmDialog :open="!!toReject" title="Reject this claim?" :body="toReject ? `The member is emailed this reason. ${toReject.partner.name} account ${toReject.accountId}.` : ''" note-label="Reason (sent to the member)" confirm-label="Reject" :busy="!!busyId" @close="toReject = null" @confirm="reject" />
  </section>
</template>
