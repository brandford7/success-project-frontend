<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminTipsterDetail, OwnTipsterProfile } from "~/types/tipsters";
import { REASON_MAX, TIPSTER_STATUS_LABEL, asFixtureTip, formatUnits, formatPct, recordLine, unitsTone } from "~/utils/tipsters";
import { formatDate } from "~/utils/format";
// Right-hand drawer (full-screen sheet on phones) to review one tipster: application, contact, record and recent
// tips, then approve / reject / suspend / reinstate. Reject and suspend need a reason, which the tipster sees.
const props = defineProps<{ tipsterId: string | null; returnTo?: () => HTMLElement | null }>();
const emit = defineEmits<{ close: []; changed: [OwnTipsterProfile & { userId?: string }] }>();
const api = useApiServices();
const panel = ref<HTMLElement | null>(null);
const trap = useFocusTrap(panel, { onEscape: () => emit("close"), returnTo: () => props.returnTo?.() ?? null });
const open = computed(() => props.tipsterId !== null);
watch(open, (o) => (o ? nextTick(() => trap.activate()) : trap.deactivate()));

const detail = ref<AdminTipsterDetail | null>(null);
const loading = ref(false);
const failed = ref(false);
const reasonFor = ref<"reject" | "suspend" | null>(null);
const reason = ref("");
const reasonError = ref("");
const busy = ref(false);
async function load() {
  if (!props.tipsterId) return;
  loading.value = true; failed.value = false; detail.value = null; reasonFor.value = null; reason.value = ""; reasonError.value = "";
  try { detail.value = await api.adminTipsters.get(props.tipsterId); } catch { failed.value = true; } finally { loading.value = false; }
}
watch(() => props.tipsterId, (id) => { if (id) load(); }, { immediate: true });

const p = computed(() => detail.value?.profile ?? null);
async function act(kind: "approve" | "reject" | "suspend" | "reinstate") {
  if (!p.value) return;
  if ((kind === "reject" || kind === "suspend") && reasonFor.value !== kind) { reasonFor.value = kind; reason.value = ""; reasonError.value = ""; nextTick(() => document.getElementById("ts-reason")?.focus()); return; }
  if (kind === "reject" || kind === "suspend") {
    const r = reason.value.trim();
    if (r.length < 3) { reasonError.value = "Write the reason the tipster will see (3 characters or more)."; document.getElementById("ts-reason")?.focus(); return; }
  }
  busy.value = true;
  try {
    const id = p.value.id;
    const out = kind === "approve" ? await api.adminTipsters.approve(id)
      : kind === "reinstate" ? await api.adminTipsters.reinstate(id)
      : kind === "reject" ? await api.adminTipsters.reject(id, reason.value.trim())
      : await api.adminTipsters.suspend(id, reason.value.trim());
    toast.success({ approve: "Approved: they can post tips now", reinstate: "Reinstated", reject: "Application rejected", suspend: "Tipster suspended" }[kind]);
    emit("changed", out);
    await load();
  } catch (e) { toast.error(apiMessage(e, "That did not work")); } finally { busy.value = false; }
}
const STATUS_CLS: Record<string, string> = { pending: "bg-info-soft text-info", active: "bg-won-soft text-won", rejected: "bg-void-soft text-void", suspended: "bg-lost-soft text-lost" };
const recent = computed(() => (detail.value?.recentTips ?? []).map(asFixtureTip));
const fieldId = useId();
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex justify-end bg-scrim/50" @click.self="emit('close')">
      <aside ref="panel" role="dialog" aria-modal="true" :aria-labelledby="`${fieldId}-t`" tabindex="-1" class="flex h-full w-full max-w-[560px] flex-col border-l border-line bg-surface text-sm shadow-pop focus:outline-none">
        <header class="flex items-center gap-3 border-b border-line p-4">
          <h2 :id="`${fieldId}-t`" class="min-w-0 flex-1 truncate font-sans text-base font-semibold tracking-normal">{{ p ? `${p.displayName} (@${p.handle})` : "Tipster" }}</h2>
          <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" @click="emit('close')"><UiIcon name="x" /></button>
        </header>

        <div class="flex-1 space-y-6 overflow-y-auto p-4" aria-live="polite">
          <div v-if="loading" class="space-y-2"><div class="skeleton h-6 w-40" /><div class="skeleton h-24" /></div>
          <UiEmptyState v-else-if="failed" title="This tipster did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
          <template v-else-if="p && detail">
            <section aria-label="Application">
              <p class="flex flex-wrap items-center gap-2"><span class="pill" :class="STATUS_CLS[p.status]">{{ TIPSTER_STATUS_LABEL[p.status] }}</span><span class="text-xs text-muted">Applied {{ formatDate(p.appliedAt) }}<template v-if="p.reviewedAt">, last reviewed {{ formatDate(p.reviewedAt) }}</template></span></p>
              <dl class="mt-3 grid gap-x-4 gap-y-1.5 sm:grid-cols-[8rem_minmax(0,1fr)]">
                <dt class="text-muted">Email</dt><dd class="break-all">{{ detail.user?.email || "None" }}<span v-if="detail.user?.email" class="text-xs text-muted"> ({{ detail.user.emailVerifiedAt ? "verified" : "not verified" }})</span></dd>
                <dt class="text-muted">Member since</dt><dd>{{ detail.user ? formatDate(detail.user.createdAt) : "Unknown" }}</dd>
                <dt class="text-muted">About</dt><dd class="whitespace-pre-line">{{ p.bio || "Not given" }}</dd>
                <dt class="text-muted">Leagues</dt><dd>{{ p.leagues.length ? p.leagues.join(", ") : "Not given" }}</dd>
                <template v-if="p.rejectionReason"><dt class="text-muted">Rejected because</dt><dd>{{ p.rejectionReason }}</dd></template>
                <template v-if="p.suspendedReason"><dt class="text-muted">Suspended because</dt><dd>{{ p.suspendedReason }}</dd></template>
              </dl>
              <NuxtLink v-if="p.status === 'active'" :to="`/tipsters/${p.handle}`" target="_blank" class="mt-2 inline-flex min-h-tap items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline">Public profile<UiIcon name="externalLink" :size="14" /></NuxtLink>
            </section>

            <section v-if="detail.stats.total" aria-labelledby="ts-rec-h">
              <h3 id="ts-rec-h" class="label">Record</h3>
              <p>{{ recordLine(detail.stats) }}, {{ detail.stats.pending }} open. Win rate {{ formatPct(detail.stats.winRate) }}, profit <span class="font-semibold" :class="unitsTone(detail.stats.profit)">{{ formatUnits(detail.stats.profit) }}</span>.</p>
            </section>

            <section v-if="recent.length" aria-labelledby="ts-tips-h">
              <h3 id="ts-tips-h" class="label">Latest tips</h3>
              <ul class="fx-panel divide-y divide-line overflow-hidden rounded-card border border-line">
                <li v-for="t in recent" :key="t.id"><TipsFixtureRow :tip="t" :link="false" :predictable="false" show-league :heading-level="4" /></li>
              </ul>
            </section>

            <div v-if="reasonFor">
              <label for="ts-reason" class="label">{{ reasonFor === "reject" ? "Reason for rejecting" : "Reason for suspending" }}<span class="text-lost" aria-hidden="true"> *</span></label>
              <textarea id="ts-reason" v-model="reason" rows="3" :maxlength="REASON_MAX" class="input" :class="reasonError ? 'input-error' : ''" :aria-invalid="reasonError ? 'true' : undefined" aria-describedby="ts-reason-h" />
              <p id="ts-reason-h" class="mt-1 text-xs" :class="reasonError ? 'text-lost' : 'text-muted'" :role="reasonError ? 'alert' : undefined">{{ reasonError || `The tipster sees this. ${reason.length}/${REASON_MAX}` }}</p>
            </div>
          </template>
        </div>

        <footer v-if="p" class="flex flex-wrap items-center gap-2 border-t border-line p-4">
          <template v-if="p.status === 'pending' || p.status === 'rejected'">
            <UiButton :loading="busy && reasonFor === null" :disabled="busy" @click="act('approve')"><UiIcon name="check" :size="16" />Approve</UiButton>
          </template>
          <UiButton v-if="p.status === 'pending'" :variant="reasonFor === 'reject' ? 'danger' : 'secondary'" :loading="busy && reasonFor === 'reject'" :disabled="busy" @click="act('reject')">{{ reasonFor === "reject" ? "Reject with this reason" : "Reject" }}</UiButton>
          <UiButton v-if="p.status === 'active'" :variant="reasonFor === 'suspend' ? 'danger' : 'secondary'" :loading="busy && reasonFor === 'suspend'" :disabled="busy" @click="act('suspend')">{{ reasonFor === "suspend" ? "Suspend with this reason" : "Suspend" }}</UiButton>
          <UiButton v-if="p.status === 'suspended'" :loading="busy" @click="act('reinstate')">Reinstate</UiButton>
          <UiButton v-if="reasonFor" variant="ghost" @click="reasonFor = null">Cancel</UiButton>
          <span class="flex-1" />
          <UiButton variant="secondary" @click="emit('close')">Close</UiButton>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>
