<script setup lang="ts">
import * as yup from "yup";
import { toast } from "@hoppscotch/vue-sonner";
import type { SessionInfo } from "~/types/auth";

definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Profile and billing", robots: "noindex" });

const auth = useAuthStore();
const api = useApiServices();

const sub = ref<any>(null);
const subLoading = ref(true);
const subBusy = ref(false);
const txns = ref<any[]>([]);
const txPage = ref(1);
const txPages = ref(1);
const sessions = ref<SessionInfo[]>([]);
const sessLoading = ref(true);
const resending = ref(false);
const confirmAll = ref(false);

async function loadSub() {
  try { sub.value = await api.billing.mySubscription(); } catch {} finally { subLoading.value = false; }
}
async function loadTx(p = 1) {
  try { const r = await api.billing.transactions(p, 5); txns.value = r.data; txPage.value = p; txPages.value = r.meta.totalPages; } catch {}
}
async function loadSessions() {
  try { sessions.value = await api.auth.sessions(); } catch {} finally { sessLoading.value = false; }
}
onMounted(async () => {
  await auth.fetchUser();
  loadSub(); loadTx(); loadSessions();
});

async function toggleRenew() {
  subBusy.value = true;
  try {
    sub.value = sub.value?.autoRenew ? await api.billing.cancel() : await api.billing.reactivate();
    toast.success(sub.value?.autoRenew ? "Auto-renew turned on" : "Auto-renew cancelled. VIP stays until the period ends.");
  } catch (e) { toast.error(apiMessage(e, "Could not update subscription")); } finally { subBusy.value = false; }
}
async function resend() {
  resending.value = true;
  try { toast.success((await api.auth.resendVerification()).message); } catch (e) { toast.error(apiMessage(e, "Could not send email")); } finally { resending.value = false; }
}
async function revoke(id: string) {
  try { await api.auth.revokeSession(id); sessions.value = sessions.value.filter((s) => s.id !== id); toast.success("Session signed out"); } catch (e) { toast.error(apiMessage(e, "Could not revoke session")); }
}
async function logoutAll() {
  try { await api.auth.logoutAll(); toast.success("Signed out everywhere"); auth.forceLogout(true); } catch (e) { toast.error(apiMessage(e, "Failed")); }
}

// change password
const pw = reactive({ current: "", next: "", confirm: "" });
const { errors, validate } = useYupForm(
  yup.object({ current: yup.string().required("Enter your current password"), next: passwordRule(yup), confirm: yup.string().oneOf([yup.ref("next")], "Passwords do not match") }),
  pw,
);
const pwBusy = ref(false);
async function changePw() {
  if (!(await validate())) return;
  pwBusy.value = true;
  try {
    await api.auth.changePassword(pw.current, pw.next);
    toast.success("Password changed. Please sign in again.");
    auth.forceLogout(true); // backend signs out all sessions
  } catch (e) { toast.error(apiMessage(e, "Could not change password")); } finally { pwBusy.value = false; }
}
const money = (minor?: number | null, cur = "GHS") => (minor == null ? "–" : formatMoney(minor, cur));
const planLabel = computed(() => (sub.value?.status === "past_due" ? `${sub.value.plan?.name || "VIP"} (payment due)` : auth.hasActiveVip ? sub.value?.plan?.name || "VIP" : "Free"));
const showAllSessions = ref(false);
const isCurrent = (x: any) => !!(x.isCurrent ?? x.current);
// current session first, then most recently used
const orderedSessions = computed(() => [...sessions.value].sort((a: any, b: any) => Number(isCurrent(b)) - Number(isCurrent(a)) || +new Date(b.lastUsedAt || b.createdAt) - +new Date(a.lastUsedAt || a.createdAt)));
const visibleSessions = computed(() => (showAllSessions.value ? orderedSessions.value : orderedSessions.value.slice(0, 3)));
const sessionLabel = (x: any) => { const l = x.deviceLabel || describeUserAgent(x.userAgent); return /^(API client|Unknown device)$/.test(l) ? "Other app or browser" : l; };
const TX_LABEL: Record<string, string> = { pending: "Pending", success: "Paid", succeeded: "Paid", completed: "Paid", verified: "Paid", failed: "Failed", abandoned: "Abandoned", refunded: "Refunded" };
const TX_CLS: Record<string, string> = { pending: "text-pending", success: "text-won", succeeded: "text-won", completed: "text-won", verified: "text-won", failed: "text-lost" };
const sections = [["account", "Account"], ["membership", "Membership"], ["notifications", "Notifications"], ["security", "Security"]];
const live = computed(() => sub.value && ["active", "past_due"].includes(sub.value.status));
</script>

<template>
  <div class="container-page max-w-3xl py-6">
    <h1 class="text-3xl font-extrabold">Profile and billing</h1>
    <nav aria-label="Profile sections" class="chip-scroll sticky top-14 z-20 -mx-4 mt-3 flex gap-2 overflow-x-auto bg-bg/95 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0">
      <a v-for="sct in sections" :key="sct[0]" :href="`#${sct[0]}`" class="chip shrink-0">{{ sct[1] }}</a>
    </nav>

    <div class="mt-6 space-y-8">
    <BillingPastDueBanner :sub="sub" />

    <section id="account" class="scroll-mt-28" aria-labelledby="acct-h">
      <h2 id="acct-h" class="text-xl font-extrabold">Account</h2>
      <dl class="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div><dt class="text-muted">Email</dt><dd class="font-semibold">{{ auth.user?.email || "–" }}</dd></div>
        <div><dt class="text-muted">Phone</dt><dd class="font-semibold">{{ auth.user?.phoneNumber || "–" }}</dd></div>
        <div><dt class="text-muted">Member since</dt><dd class="font-semibold">{{ auth.user ? formatDate(auth.user.createdAt) : "–" }}</dd></div>
        <div><dt class="text-muted">Plan</dt><dd class="font-semibold">{{ planLabel }}</dd></div>
      </dl>
      <div v-if="auth.user?.email" class="mt-4 flex flex-wrap items-center gap-3">
        <span v-if="auth.user.emailVerified" class="pill bg-won-soft text-won"><UiIcon name="check" :size="12" />Email verified</span>
        <template v-else><UiStatusPill kind="membership" status="unverified" /><UiButton size="sm" variant="secondary" :loading="resending" @click="resend">Resend verification email</UiButton></template>
      </div>
    </section>

    <section id="membership" class="scroll-mt-28" :class="live ? 'vip-scope rounded-card border p-4 sm:p-5' : 'border-t border-line pt-8'" aria-labelledby="sub-h">
      <h2 id="sub-h" class="flex items-center gap-2 text-xl font-extrabold"><UiIcon v-if="live" name="crown" class="text-gold" />Membership</h2>
      <UiSkeleton v-if="subLoading" class="mt-3" :lines="2" />
      <template v-else-if="sub">
        <p class="mt-2 flex flex-wrap items-center gap-2 font-semibold">{{ sub.plan?.name || "VIP" }} <UiStatusPill kind="membership" :status="sub.status" /></p>
        <p class="mt-1 text-sm text-muted">
          <template v-if="sub.status === 'past_due' && sub.graceEndsAt">Renewal failed. VIP stays on until {{ formatDate(sub.graceEndsAt) }}.</template>
          <template v-else-if="sub.currentPeriodEnd">{{ sub.autoRenew ? "Renews on" : "Active until" }} {{ formatDate(sub.currentPeriodEnd) }}.</template>
        </p>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <UiButton :variant="live ? 'gold' : 'primary'" to="/vip/pricing">{{ sub.status === "past_due" ? "Update payment" : live ? "Extend or change plan" : "Renew VIP" }}</UiButton>
          <UiButton v-if="live && sub.status !== 'past_due'" variant="secondary" :loading="subBusy" @click="toggleRenew">{{ sub.autoRenew ? "Cancel auto-renew" : "Turn auto-renew back on" }}</UiButton>
        </div>
        <p v-if="live && sub.status !== 'past_due'" class="mt-2 text-xs text-muted">{{ sub.autoRenew ? "Cancelling keeps VIP until the end of the paid period." : "Auto-renew is off: VIP ends on the date above unless you turn it back on." }}</p>
      </template>
      <div v-else class="mt-3"><p class="text-sm text-muted">You are on the free plan.</p><UiButton class="mt-3" to="/vip/pricing"><UiIcon name="crown" :size="18" />See VIP plans</UiButton></div>

      <h3 class="mt-6 font-sans text-base font-semibold">Payment history</h3>
      <p v-if="!txns.length" class="mt-1 text-sm text-muted">No payments yet.</p>
      <div v-else class="mt-2 overflow-x-auto">
        <table class="w-full text-left text-sm">
          <caption class="sr-only">Payment history</caption>
          <thead class="text-xs font-semibold text-muted"><tr><th scope="col" class="py-2 pr-3">Date</th><th scope="col" class="pr-3">Gateway</th><th scope="col" class="pr-6 text-right">Amount</th><th scope="col">Status</th></tr></thead>
          <tbody><tr v-for="t in txns" :key="t.id" class="border-t border-line"><td class="py-2 pr-3">{{ formatDate(t.createdAt) }}</td><td class="pr-3 capitalize">{{ t.gateway }}</td><td class="pr-6 text-right tabular-nums">{{ money(t.paidAmountMinor ?? t.expectedAmountMinor, t.currency) }}</td><td><span class="text-sm font-semibold" :class="TX_CLS[t.status] || 'text-muted'">{{ TX_LABEL[t.status] || t.status }}</span></td></tr></tbody>
        </table>
        <div v-if="txPages > 1" class="mt-3 flex items-center justify-between"><UiButton size="sm" variant="secondary" :disabled="txPage <= 1" @click="loadTx(txPage - 1)">Previous</UiButton><span class="text-xs text-muted">Page {{ txPage }} of {{ txPages }}</span><UiButton size="sm" variant="secondary" :disabled="txPage >= txPages" @click="loadTx(txPage + 1)">Next</UiButton></div>
      </div>
    </section>

    <div id="notifications" class="scroll-mt-28 border-t border-line pt-8"><LazyPwaNotificationSettings /></div>

    <section id="security" class="scroll-mt-28 border-t border-line pt-8" aria-labelledby="sess-h">
      <h2 id="sess-h" class="text-xl font-extrabold">Security</h2>
      <h3 class="mt-4 font-sans text-base font-semibold">Active sessions</h3>
      <UiSkeleton v-if="sessLoading" class="mt-3" :lines="2" />
      <ul v-else class="mt-2 divide-y divide-line text-sm">
        <li v-for="s in visibleSessions" :key="s.id" class="flex items-center gap-3 py-3">
          <UiIcon :name="/Android|iOS|iPhone|iPad/i.test(sessionLabel(s)) ? 'smartphone' : 'monitor'" class="text-muted" />
          <div class="min-w-0 flex-1" :title="[s.userAgent, s.ipAddress].filter(Boolean).join(' · ') || undefined">
            <p class="truncate font-semibold">{{ sessionLabel(s) }}<span v-if="isCurrent(s)" class="ml-2 text-xs font-semibold text-primary">This device</span></p>
            <p class="text-xs text-muted">Last used {{ formatShortDateTime(s.lastUsedAt || s.createdAt) }}</p>
          </div>
          <button v-if="!isCurrent(s)" type="button" class="btn btn-ghost btn-sm text-lost" @click="revoke(s.id)">Revoke</button>
        </li>
        <li v-if="!sessions.length" class="py-3 text-muted">No other sessions.</li>
      </ul>
      <button v-if="sessions.length > 3 && !showAllSessions" type="button" class="btn btn-ghost btn-sm mt-1" @click="showAllSessions = true">Show all {{ sessions.length }} sessions</button>
      <button type="button" class="btn btn-sm btn-danger-quiet mt-3" @click="confirmAll = true">Sign out everywhere</button>

      <h3 class="mt-8 font-sans text-base font-semibold">Change password</h3>
      <form class="mt-3 max-w-sm space-y-4" novalidate @submit.prevent="changePw">
        <UiPasswordField v-model="pw.current" label="Current password" autocomplete="current-password" :error="errors.current" />
        <UiPasswordField v-model="pw.next" label="New password" autocomplete="new-password" strength :error="errors.next" />
        <UiPasswordField v-model="pw.confirm" label="Confirm new password" autocomplete="new-password" :error="errors.confirm" />
        <UiButton type="submit" :loading="pwBusy">Update password</UiButton>
      </form>
    </section>
    </div>

    <UiModal :open="confirmAll" title="Sign out everywhere?" @close="confirmAll = false">
      <p class="text-sm text-muted">This ends every session on every device, including this one.</p>
      <div class="mt-4 flex justify-end gap-2"><UiButton variant="secondary" @click="confirmAll = false">Cancel</UiButton><UiButton variant="danger" @click="logoutAll">Sign out everywhere</UiButton></div>
    </UiModal>
  </div>
</template>
