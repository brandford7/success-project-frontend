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

// contact details: add or change the email (held as pending until its link is opened), add a contact phone
const editing = ref<null | "email" | "phone">(null);
const contactBusy = ref(false);
const contactError = ref("");
const cancellingEmail = ref(false);
const removingPhone = ref(false);
const emailForm = reactive({ email: "", password: "" });
const emailV = useYupForm(yup.object({ email: yup.string().trim().required("Enter an email address").email("Enter a valid email"), password: yup.string().required("Enter your current password") }), emailForm);
const phoneForm = reactive({ number: "", dial: "+233", password: "" });
const phoneE164 = computed(() => buildE164(phoneForm.dial, phoneForm.number));
const phoneV = useYupForm(
  yup.object({
    number: yup.string().trim().required("Enter a phone number").test("e164", "Check the number and the country code, e.g. +91 98765 43210 or +254 712 345 678", () => !!phoneE164.value),
    password: yup.string().required("Enter your current password"),
  }),
  phoneForm,
);
// phone sign-ups have no email yet: password reset and receipts go by email
const needsEmail = computed(() => !!auth.user && !auth.user.email && !auth.user.pendingEmail);
const showContactPhone = computed(() => !!auth.user && (!auth.user.phoneNumber || !!auth.user.contactPhone));

function openEdit(which: "email" | "phone") {
  contactError.value = "";
  emailV.clear(); phoneV.clear();
  emailForm.email = ""; emailForm.password = "";
  phoneForm.number = which === "phone" ? auth.user?.contactPhone || "" : ""; phoneForm.password = "";
  editing.value = which;
}
function closeEdit() { editing.value = null; contactError.value = ""; }
async function saveEmail() {
  contactError.value = "";
  if (!(await emailV.validate())) return;
  contactBusy.value = true;
  try {
    await api.auth.requestEmailChange(emailForm.email.trim(), emailForm.password);
    await auth.fetchUser();
    editing.value = null;
    toast.success("Link sent. Open it from your inbox to confirm the address.");
  } catch (e) { contactError.value = apiMessage(e, "Could not save the email"); } finally { contactBusy.value = false; }
}
async function cancelEmail() {
  cancellingEmail.value = true;
  try { await api.auth.cancelPendingEmail(); await auth.fetchUser(); toast.success("Email change cancelled"); } catch (e) { toast.error(apiMessage(e, "Could not cancel the change")); } finally { cancellingEmail.value = false; }
}
async function savePhone() {
  contactError.value = "";
  if (!(await phoneV.validate())) return;
  contactBusy.value = true;
  try {
    await api.auth.setContactPhone(phoneE164.value!, phoneForm.password);
    await auth.fetchUser();
    editing.value = null;
    toast.success("Phone number saved");
  } catch (e) { contactError.value = apiMessage(e, "Could not save the phone number"); } finally { contactBusy.value = false; }
}
async function removePhone() {
  removingPhone.value = true;
  try { await api.auth.removeContactPhone(); await auth.fetchUser(); toast.success("Phone number removed"); } catch (e) { toast.error(apiMessage(e, "Could not remove the phone number")); } finally { removingPhone.value = false; }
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
      <p v-if="needsEmail" class="mt-2 flex items-start gap-2 text-sm text-muted"><UiIcon name="info" :size="16" class="mt-0.5 shrink-0" />Add an email so you can reset your password and get receipts.</p>
      <ul class="mt-2 divide-y divide-line text-sm">
        <li class="py-3">
          <div class="flex flex-wrap items-start gap-x-3 gap-y-1 sm:flex-nowrap">
            <UiIcon name="mail" class="mt-0.5 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <p class="text-xs text-muted">Email</p>
              <p v-if="auth.user?.email" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                <span class="[overflow-wrap:anywhere]">{{ auth.user.email }}</span>
                <span v-if="auth.user.emailVerified" class="pill bg-won-soft text-won"><UiIcon name="check" :size="12" />Verified</span>
                <UiStatusPill v-else kind="membership" status="unverified" />
              </p>
              <p v-else class="text-muted">No email added</p>
              <template v-if="auth.user?.pendingEmail">
                <p class="mt-1 text-muted">Check your inbox at <span class="font-semibold text-fg [overflow-wrap:anywhere]">{{ auth.user.pendingEmail }}</span> and open the link to confirm it.<template v-if="auth.user.email"> Until then, keep signing in with your current email.</template></p>
                <div class="mt-1 flex flex-wrap gap-1">
                  <UiButton size="sm" variant="ghost" :loading="resending" @click="resend"><UiIcon name="refresh" :size="16" />Resend</UiButton>
                  <UiButton size="sm" variant="ghost" :loading="cancellingEmail" @click="cancelEmail"><UiIcon name="x" :size="16" />Cancel</UiButton>
                </div>
              </template>
              <UiButton v-else-if="auth.user?.email && !auth.user.emailVerified" class="mt-1" size="sm" variant="ghost" :loading="resending" @click="resend"><UiIcon name="refresh" :size="16" />Resend verification email</UiButton>
            </div>
            <div v-if="auth.user && !auth.user.pendingEmail && editing !== 'email'" class="-mt-1 ml-6 flex w-full sm:ml-0 sm:w-auto sm:shrink-0"><button type="button" class="btn btn-ghost btn-sm" @click="openEdit('email')"><UiIcon :name="auth.user.email ? 'edit' : 'plus'" :size="16" />{{ auth.user.email ? "Change email" : "Add email" }}</button></div>
          </div>
          <form v-if="editing === 'email'" class="mt-3 max-w-sm space-y-4 sm:ml-8" novalidate @submit.prevent="saveEmail">
            <div v-if="contactError" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ contactError }}</div>
            <UiFormField v-model="emailForm.email" :label="auth.user?.email ? 'New email' : 'Email'" type="email" autocomplete="email" inputmode="email" :error="emailV.errors.email" :hint="auth.user?.email ? 'We will email a link to this address. Your current email keeps working until you open it.' : 'We will email a link to this address. Open it to finish adding the email.'" required />
            <UiPasswordField v-model="emailForm.password" label="Current password" autocomplete="current-password" :error="emailV.errors.password" required />
            <div class="flex flex-wrap gap-2"><UiButton type="submit" size="sm" :loading="contactBusy">Send link</UiButton><UiButton size="sm" variant="secondary" @click="closeEdit">Cancel</UiButton></div>
          </form>
        </li>

        <li v-if="auth.user?.phoneNumber" class="flex items-start gap-3 py-3">
          <UiIcon name="smartphone" class="mt-0.5 shrink-0 text-muted" />
          <div class="min-w-0 flex-1">
            <p class="text-xs text-muted">Phone</p>
            <p class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold"><span class="tabular-nums">{{ auth.user.phoneNumber }}</span><span class="pill bg-void-soft text-void"><UiIcon name="lock" :size="12" />Sign-in phone</span></p>
          </div>
        </li>

        <li v-if="showContactPhone" class="py-3">
          <div class="flex flex-wrap items-start gap-x-3 gap-y-1 sm:flex-nowrap">
            <UiIcon name="smartphone" class="mt-0.5 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <p class="text-xs text-muted">{{ auth.user?.phoneNumber ? "Contact phone" : "Phone" }}</p>
              <p v-if="auth.user?.contactPhone" class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold"><span class="tabular-nums">{{ auth.user.contactPhone }}</span><span class="pill bg-warning-soft text-warning"><UiIcon name="info" :size="12" />Not verified</span></p>
              <p v-else class="text-muted">No phone added</p>
              <p class="mt-1 text-xs text-muted">Used to contact you about your account. Not used to sign in yet.</p>
            </div>
            <div v-if="editing !== 'phone'" class="-mt-1 ml-6 flex w-full flex-wrap gap-1 sm:ml-0 sm:w-auto sm:shrink-0 sm:justify-end">
              <template v-if="auth.user?.contactPhone">
                <button type="button" class="btn btn-ghost btn-sm" @click="openEdit('phone')"><UiIcon name="edit" :size="16" />Edit</button>
                <UiButton size="sm" variant="ghost" class="text-lost" :loading="removingPhone" @click="removePhone"><UiIcon name="trash" :size="16" />Remove</UiButton>
              </template>
              <button v-else type="button" class="btn btn-ghost btn-sm" @click="openEdit('phone')"><UiIcon name="plus" :size="16" />Add phone</button>
            </div>
          </div>
          <form v-if="editing === 'phone'" class="mt-3 max-w-sm space-y-4 sm:ml-8" novalidate @submit.prevent="savePhone">
            <div v-if="contactError" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ contactError }}</div>
            <UiPhoneInput v-model="phoneForm.number" v-model:dial="phoneForm.dial" required :error="phoneV.errors.number" />
            <UiPasswordField v-model="phoneForm.password" label="Current password" autocomplete="current-password" :error="phoneV.errors.password" required />
            <div class="flex flex-wrap gap-2"><UiButton type="submit" size="sm" :loading="contactBusy">Save phone</UiButton><UiButton size="sm" variant="secondary" @click="closeEdit">Cancel</UiButton></div>
          </form>
        </li>

        <li class="flex items-start gap-3 py-3">
          <UiIcon name="calendar" class="mt-0.5 shrink-0 text-muted" />
          <div class="min-w-0 flex-1"><p class="text-xs text-muted">Member since</p><p class="font-semibold">{{ auth.user ? formatDate(auth.user.createdAt) : "–" }}</p></div>
        </li>
        <li class="flex items-start gap-3 py-3">
          <UiIcon name="card" class="mt-0.5 shrink-0 text-muted" />
          <div class="min-w-0 flex-1"><p class="text-xs text-muted">Plan</p><p class="font-semibold">{{ planLabel }}</p></div>
        </li>
      </ul>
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
