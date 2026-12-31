<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminTipsterDetail, OwnTipsterProfile, OwnTipsterTip } from "~/types/tipsters";
import { REASON_MAX, STRIKE_NOTE, TIPSTER_STATUS_LABEL, asFixtureTip, formatUnits, formatPct, recordLine, sameKickoffLine, stampLabel, unitsTone } from "~/utils/tipsters";
import { formatDate, formatShortDateTime } from "~/utils/format";
// Right-hand drawer (full-screen sheet on phones) to review one tipster: application, contact, record and recent
// tips, then approve / reject / suspend / reinstate. Reject and suspend need a reason, which the tipster sees.
// Also: waiting profile changes (display name, bio, leagues: approve / reject together, re-checked on approval), the
// profile change log, and per tip the posting time, the edit log, withdrawals, and "Void: posted after kick-off / wrong
// fixture", which records a strike (3+ = consider suspending).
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
const hasChanges = computed(() => !!p.value && (p.value.pendingDisplayName !== null || p.value.pendingBio !== null || p.value.pendingLeagues !== null));
async function reviewChanges(approve: boolean) {
  if (!p.value) return;
  busy.value = true;
  try {
    const out = approve ? await api.adminTipsters.approveChanges(p.value.id) : await api.adminTipsters.rejectChanges(p.value.id);
    toast.success(approve ? "Profile changes approved" : "Profile changes rejected");
    emit("changed", out);
    await load();
  } catch (e) { toast.error(apiMessage(e, "That did not work")); } finally { busy.value = false; }
}

/* hide reasoning: contact details, hype or abuse the filters missed (logged, reason required) */
const hideFor = ref<string | null>(null);
const hideReason = ref("");
const hideError = ref("");
function startHide(id: string) { hideFor.value = id; strikeFor.value = null; hideReason.value = ""; hideError.value = ""; nextTick(() => document.getElementById("ts-hide")?.focus()); }
async function confirmHide() {
  if (!hideFor.value) return;
  const r = hideReason.value.trim();
  if (r.length < 3) { hideError.value = "Say why, for example: phone number in the text."; document.getElementById("ts-hide")?.focus(); return; }
  busy.value = true;
  try {
    await api.adminTipsters.hideReasoning(hideFor.value, r);
    toast.success("Reasoning hidden: the public sees \"Reasoning hidden by admin\"");
    hideFor.value = null;
    await load();
  } catch (e) { toast.error(apiMessage(e, "That did not work")); } finally { busy.value = false; }
}

/* strike: void a tip as posted after kick-off or for a wrong fixture */
const strikeFor = ref<string | null>(null);
const strikeReason = ref("");
const strikeError = ref("");
function startStrike(id: string) { strikeFor.value = id; hideFor.value = null; strikeReason.value = ""; strikeError.value = ""; nextTick(() => document.getElementById("ts-strike")?.focus()); }
async function confirmStrike() {
  if (!strikeFor.value) return;
  const r = strikeReason.value.trim();
  if (r.length < 3) { strikeError.value = "Say what was wrong, for example the real kickoff time."; document.getElementById("ts-strike")?.focus(); return; }
  busy.value = true;
  try {
    const out = await api.adminTipsters.strike(strikeFor.value, r);
    toast.success(out.considerSuspending ? `Tip voided. ${out.strikes} strikes: consider suspending` : `Tip voided. Strike ${out.strikes} recorded`);
    strikeFor.value = null;
    await load();
  } catch (e) { toast.error(apiMessage(e, "That did not work")); } finally { busy.value = false; }
}
const struck = (t: OwnTipsterTip) => !!t.resultNotes?.startsWith(STRIKE_NOTE);
const FIELD_LABEL: Record<string, string> = { bio: "About", leagues: "Leagues", displayName: "Display name" };
const ACTION_LABEL: Record<string, string> = { live: "changed", requested: "change requested", approved: "change approved", rejected: "change rejected" };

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
                <dt class="text-muted">Withdrawn tips</dt><dd>{{ p.withdrawnCount }}</dd>
                <dt class="text-muted">Strikes</dt>
                <dd>{{ p.strikes }}<template v-if="p.lastStrikeAt"><span class="text-xs text-muted">, last {{ formatDate(p.lastStrikeAt) }}<template v-if="p.lastStrikeReason">: {{ p.lastStrikeReason }}</template></span></template></dd>
              </dl>
              <ul v-if="detail.sameKickoff?.length" class="mt-2 space-y-1" :aria-label="`Same-kickoff warnings for ${p.displayName}`">
                <li v-for="g in detail.sameKickoff" :key="g.kickoffTime" class="flex items-start gap-2">
                  <UiIcon name="alert" :size="16" class="mt-0.5 shrink-0 text-warning" />
                  <span><span class="font-semibold text-warning">{{ sameKickoffLine(g.count) }}</span> <span class="text-xs text-muted">{{ formatShortDateTime(g.kickoffTime) }}<template v-if="g.lastKickoffTime && g.lastKickoffTime !== g.kickoffTime"> to {{ formatShortDateTime(g.lastKickoffTime) }}</template> GMT: {{ g.matches.join(" · ") }}</span></span>
                </li>
              </ul>
              <p v-if="p.considerSuspending" class="mt-2 flex items-start gap-2 font-semibold text-lost" role="status"><UiIcon name="alert" :size="16" class="mt-0.5 shrink-0" />{{ p.strikes }} strikes for tips posted after kick-off or for wrong fixtures. Consider suspending this tipster.</p>
              <NuxtLink v-if="p.status === 'active'" :to="`/tipsters/${p.handle}`" target="_blank" class="mt-2 inline-flex min-h-tap items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline">Public profile<UiIcon name="externalLink" :size="14" /></NuxtLink>
            </section>

            <section v-if="hasChanges" aria-labelledby="ts-name-h">
              <h3 id="ts-name-h" class="label">Waiting profile changes</h3>
              <p class="text-muted">The public profile keeps the current text until you approve. Approving checks the new text again.</p>
              <dl class="mt-2 space-y-2">
                <div v-if="p.pendingDisplayName !== null"><dt class="font-semibold">Display name</dt><dd><span class="text-muted line-through">{{ p.displayName }}</span> → {{ p.pendingDisplayName }}</dd></div>
                <div v-if="p.pendingBio !== null"><dt class="font-semibold">About</dt><dd class="whitespace-pre-line break-words"><span class="text-muted line-through">{{ p.bio || "(empty)" }}</span> → {{ p.pendingBio || "(empty)" }}</dd></div>
                <div v-if="p.pendingLeagues !== null"><dt class="font-semibold">Leagues</dt><dd><span class="text-muted line-through">{{ p.leagues.join(", ") || "(none)" }}</span> → {{ p.pendingLeagues.join(", ") || "(none)" }}</dd></div>
              </dl>
              <div class="mt-2 flex flex-wrap gap-2">
                <UiButton size="sm" :disabled="busy" @click="reviewChanges(true)"><UiIcon name="check" :size="16" />Approve changes</UiButton>
                <UiButton size="sm" variant="secondary" :disabled="busy" @click="reviewChanges(false)">Reject changes</UiButton>
              </div>
            </section>

            <section v-if="detail.stats.total" aria-labelledby="ts-rec-h">
              <h3 id="ts-rec-h" class="label">Record</h3>
              <p>{{ recordLine(detail.stats) }}, {{ detail.stats.pending }} open. Win rate {{ formatPct(detail.stats.winRate) }}, profit <span class="font-semibold" :class="unitsTone(detail.stats.profit)">{{ formatUnits(detail.stats.profit) }}</span>.</p>
            </section>

            <section v-if="recent.length" aria-labelledby="ts-tips-h">
              <h3 id="ts-tips-h" class="label">Latest tips</h3>
              <ul class="fx-panel divide-y divide-line overflow-hidden rounded-card border border-line">
                <li v-for="(t, i) in recent" :key="t.id">
                  <TipsFixtureRow :tip="t" :link="false" :predictable="false" show-league :heading-level="4" />
                  <TipstersTipNotes :tip="detail.recentTips[i]" />
                  <p v-if="detail.recentTips[i].hiddenReasoning" class="max-w-[65ch] whitespace-pre-line break-words px-3 pb-2 text-xs text-muted sm:px-4"><span class="font-semibold text-fg">Hidden text (admins only):</span> {{ detail.recentTips[i].hiddenReasoning }}</p>
                  <div class="flex flex-wrap items-center justify-end gap-2 px-3 pb-2 text-xs text-muted sm:px-4">
                    <button v-if="detail.recentTips[i].reasoning && !detail.recentTips[i].reasoningHidden && !detail.recentTips[i].withdrawnAt && hideFor !== t.id" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="startHide(t.id)"><UiIcon name="eyeOff" :size="16" />Hide reasoning</button>
                    <span v-if="detail.recentTips[i].withdrawnAt" class="mr-auto font-semibold text-fg">{{ stampLabel("Edited", detail.recentTips[i].withdrawnAt).replace(/^Edited/, "Withdrawn by the tipster") }}</span>
                    <span v-else-if="struck(detail.recentTips[i])" class="font-semibold text-fg">Voided with a strike</span>
                    <button v-else-if="strikeFor !== t.id" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="startStrike(t.id)">Void: posted after kick-off / wrong fixture</button>
                  </div>
                  <div v-if="hideFor === t.id" class="space-y-2 px-3 pb-3 sm:px-4">
                    <label for="ts-hide" class="label">Why hide it<span class="text-lost" aria-hidden="true"> *</span></label>
                    <textarea id="ts-hide" v-model="hideReason" rows="2" :maxlength="REASON_MAX" class="input" :class="hideError ? 'input-error' : ''" :aria-invalid="hideError ? 'true' : undefined" aria-describedby="ts-hide-h" />
                    <p id="ts-hide-h" class="text-xs" :class="hideError ? 'text-lost' : 'text-muted'" :role="hideError ? 'alert' : undefined">{{ hideError || "Logged with your reason. The public sees \"Reasoning hidden by admin\" and the tipster can no longer edit it." }}</p>
                    <div class="flex gap-2">
                      <UiButton size="sm" variant="danger" :loading="busy" @click="confirmHide">Hide reasoning</UiButton>
                      <UiButton size="sm" variant="ghost" @click="hideFor = null">Cancel</UiButton>
                    </div>
                  </div>
                  <div v-if="strikeFor === t.id" class="space-y-2 px-3 pb-3 sm:px-4">
                    <label for="ts-strike" class="label">What was wrong<span class="text-lost" aria-hidden="true"> *</span></label>
                    <textarea id="ts-strike" v-model="strikeReason" rows="2" :maxlength="REASON_MAX" class="input" :class="strikeError ? 'input-error' : ''" :aria-invalid="strikeError ? 'true' : undefined" aria-describedby="ts-strike-h" />
                    <p id="ts-strike-h" class="text-xs" :class="strikeError ? 'text-lost' : 'text-muted'" :role="strikeError ? 'alert' : undefined">{{ strikeError || "For example: real kickoff 15:00, posted 15:20. The tip becomes void and the tipster gets a strike." }}</p>
                    <div class="flex gap-2">
                      <UiButton size="sm" variant="danger" :loading="busy" @click="confirmStrike">Void and add strike</UiButton>
                      <UiButton size="sm" variant="ghost" @click="strikeFor = null">Cancel</UiButton>
                    </div>
                  </div>
                </li>
              </ul>
            </section>

            <section v-if="detail.profileEdits.length" aria-labelledby="ts-edits-h">
              <h3 id="ts-edits-h" class="label">Profile changes</h3>
              <ul class="divide-y divide-line rounded-card border border-line">
                <li v-for="(e, i) in detail.profileEdits" :key="i" class="px-3 py-2">
                  <p class="text-xs text-muted">{{ formatDate(e.editedAt) }} · {{ FIELD_LABEL[e.field] ?? e.field }} {{ ACTION_LABEL[e.action] ?? e.action }}<template v-if="e.adminName"> by {{ e.adminName }}</template></p>
                  <p class="whitespace-pre-line break-words"><span class="text-muted line-through">{{ e.oldValue || "(empty)" }}</span> → {{ e.newValue || "(empty)" }}</p>
                </li>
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
