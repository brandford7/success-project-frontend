<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Plan } from "~/types/billing";
// Right-hand drawer (full-screen sheet on phones): Profile, Roles, Membership (grant by plan / revoke), Audit trail.
const props = defineProps<{ user: any | null; returnTo?: () => HTMLElement | null }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const api = useApiServices();
const { $api } = useNuxtApp();
const tab = ref<"profile" | "roles" | "membership" | "audit">("profile");
const plans = ref<Plan[]>([]);
const audit = ref<any[]>([]);
const planId = ref("");
const note = ref("");
const busy = ref(false);
const roles = ref<string[]>([]);
const confirm = ref<null | "roles" | "revoke">(null);
// Membership shown from the server's subscription summary, updated in place after grant / revoke.
const sub = ref<any | null>(null);
const planNames = useState<Record<string, string>>("admin-plan-names", () => ({})); // plan granted this session, by user
const panel = ref<HTMLElement | null>(null);
const trap = useFocusTrap(panel, { onEscape: () => { if (!confirm.value) emit("close"); }, returnTo: () => props.returnTo?.() ?? null });
watch(() => !!props.user, (o) => (o ? trap.activate() : trap.deactivate()));
onMounted(() => { if (props.user) trap.activate(); });

watch(() => props.user?.subscription, (s) => { sub.value = s ? { ...s } : null; }, { immediate: true, deep: true });
/** the server's view of this user (GET /users/:id): roles and the subscription summary with the plan name */
async function loadDetail(id: string) {
  try {
    const d = await api.admin.user(id);
    if (props.user?.id !== id) return;
    sub.value = d?.subscription ? { ...d.subscription } : null;
    if (Array.isArray(d?.roles)) roles.value = d.roles.map((r: any) => String(r?.name ?? r));
  } catch { /* the list's summary stays */ }
}
watch(() => props.user?.id, async (id) => {
  const u = props.user;
  if (!id || !u) return;
  tab.value = "profile";
  roles.value = Array.isArray(u.roles) ? u.roles.map(String) : ["user"];
  note.value = "";
  audit.value = [];
  loadDetail(id);
  if (!plans.value.length) { try { plans.value = await api.billing.plans(); planId.value = plans.value[0]?.id ?? ""; } catch {} }
  try { audit.value = await api.admin.auditTrail(u.id); } catch {}
}, { immediate: true });

async function copyId() {
  try { await navigator.clipboard.writeText(props.user.id); toast.success("User ID copied"); } catch { toast.error("Copy failed"); }
}
async function saveRoles(n: string) {
  busy.value = true;
  try {
    await $api.patch(`/users/${props.user.id}/roles`, { roleNames: roles.value });
    toast.success("Roles updated");
    emit("changed");
  } catch (e) { toast.error(apiMessage(e, "Could not update roles")); } finally { busy.value = false; confirm.value = null; }
}
async function grant() {
  if (!planId.value) return;
  busy.value = true;
  try {
    const res: any = await api.admin.grantSubscription(props.user.id, planId.value, note.value.trim() || undefined); // returns a Subscription
    const name = res?.plan?.name ?? plans.value.find((p) => p.id === planId.value)?.name ?? "";
    if (name) planNames.value[props.user.id] = name;
    sub.value = { status: res?.status ?? "active", currentPeriodEnd: res?.currentPeriodEnd ?? null, accessEndsAt: res?.currentPeriodEnd ?? null, inGrace: false, planName: name };
    loadDetail(props.user.id); // confirm with the server's summary
    toast.success("Plan granted");
    nextTick(() => document.getElementById("cur-h")?.focus()); // focus stays in the drawer, on the updated membership
    note.value = "";
    audit.value = await api.admin.auditTrail(props.user.id).catch(() => audit.value);
    emit("changed");
  } catch (e) { toast.error(apiMessage(e, "Grant failed")); } finally { busy.value = false; }
}
async function revoke(n: string) {
  busy.value = true;
  try {
    await api.admin.revokeSubscription(props.user.id, n || undefined);
    sub.value = null;
    delete planNames.value[props.user.id];
    loadDetail(props.user.id);
    toast.success("Subscription revoked");
    setTimeout(() => document.getElementById("cur-h")?.focus(), 50); // after the confirm dialog hands focus back
    audit.value = await api.admin.auditTrail(props.user.id).catch(() => audit.value);
    emit("changed");
  } catch (e) { toast.error(apiMessage(e, "Revoke failed")); } finally { busy.value = false; confirm.value = null; }
}
const toggleRole = (r: string, on: boolean) => { roles.value = on ? [...new Set([...roles.value, r])] : roles.value.filter((x) => x !== r); if (!roles.value.length) roles.value = ["user"]; };
const label = computed(() => props.user?.email || props.user?.phoneNumber || "User");
const TABS = [["profile", "Profile"], ["roles", "Roles"], ["membership", "Membership"], ["audit", "Audit trail"]] as const;
// the user as the cells should show it now: a grant or revoke here applies before the list reloads
const view = computed(() => {
  const u = props.user;
  if (!u) return null;
  return { ...u, subscription: sub.value, isVip: sub.value ? true : u.subscription ? false : u.isVip };
});
const planName = computed(() => sub.value?.planName ?? sub.value?.plan?.name ?? (props.user ? planNames.value[props.user.id] : "") ?? "");
const legacyVip = computed(() => !sub.value && !!props.user?.isVip && !!props.user?.vipExpiresAt && +new Date(props.user.vipExpiresAt) > Date.now());
const canRevoke = computed(() => !!sub.value && ["active", "past_due"].includes(sub.value.status));
</script>
<template>
  <Teleport to="body">
    <div v-if="user" class="fixed inset-0 z-50 flex justify-end bg-scrim/50" @click.self="emit('close')">
      <aside ref="panel" role="dialog" aria-modal="true" :aria-label="`User ${label}`" tabindex="-1" class="focus:outline-none flex h-full w-full max-w-[480px] flex-col border-l border-line bg-surface text-sm shadow-pop">
        <header class="flex items-start gap-3 border-b border-line p-4">
          <div class="min-w-0 flex-1">
            <p class="truncate text-base font-semibold">{{ label }}</p>
            <p class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted"><AdminMembershipCell :user="view" compact /><span>Joined {{ formatDate(user.createdAt) }}</span></p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" @click="emit('close')"><UiIcon name="x" /></button>
        </header>
        <div class="chip-scroll flex gap-1 overflow-x-auto border-b border-line px-3 py-2" role="tablist">
          <button v-for="t in TABS" :key="t[0]" type="button" role="tab" class="inline-flex min-h-[36px] shrink-0 items-center rounded-lg px-3 font-semibold" :class="tab === t[0] ? 'bg-primary-soft text-primary' : 'hover:bg-surface2'" :aria-selected="tab === t[0]" @click="tab = t[0]">{{ t[1] }}</button>
        </div>
        <div class="flex-1 overflow-y-auto p-4" role="tabpanel">
          <dl v-if="tab === 'profile'" class="space-y-3">
            <div><dt class="text-xs text-muted">Email</dt><dd class="font-semibold">{{ user.email || "–" }}</dd></div>
            <div><dt class="text-xs text-muted">Phone</dt><dd class="font-semibold">{{ user.phoneNumber || "–" }}</dd></div>
            <div><dt class="text-xs text-muted">Email verified</dt><dd>{{ user.emailVerified ? "Yes" : "No" }}</dd></div>
            <div><dt class="text-xs text-muted">Membership</dt><dd><AdminMembershipCell :user="view" /></dd></div>
            <div><dt class="text-xs text-muted">User ID</dt><dd><button type="button" class="btn btn-secondary btn-sm" @click="copyId"><UiIcon name="copy" :size="14" />Copy ID</button></dd></div>
          </dl>
          <div v-else-if="tab === 'roles'" class="space-y-3">
            <label v-for="r in ['user', 'admin']" :key="r" class="flex min-h-tap items-center justify-between gap-3 rounded-lg border border-line px-3">
              <span class="font-semibold capitalize">{{ r }}</span>
              <input type="checkbox" role="switch" class="switch" :checked="roles.includes(r)" @change="toggleRole(r, ($event.target as HTMLInputElement).checked)" />
            </label>
            <UiButton size="sm" :loading="busy" @click="confirm = 'roles'">Save roles</UiButton>
          </div>
          <div v-else-if="tab === 'membership'" class="space-y-5">
            <section aria-labelledby="cur-h" class="rounded-card border border-line p-3">
              <h3 id="cur-h" tabindex="-1" class="text-xs font-semibold text-muted focus:outline-none">Current membership</h3>
              <template v-if="sub">
                <p class="mt-1 flex flex-wrap items-center gap-2 text-base font-semibold">{{ planName || "VIP plan" }}
                  <span v-if="sub.status === 'past_due'" class="pill bg-warning-soft text-warning"><UiIcon name="alert" :size="12" />Payment due</span>
                  <span v-else class="pill bg-won-soft text-won">Active</span>
                </p>
                <p v-if="sub.status === 'past_due'" class="mt-1">{{ sub.inGrace !== false ? "In grace" : "Grace ended" }}<template v-if="sub.accessEndsAt">, VIP access {{ sub.inGrace !== false ? "until" : "ended" }} {{ formatDate(sub.accessEndsAt) }}</template>.<template v-if="sub.currentPeriodEnd"> Period ended {{ formatDate(sub.currentPeriodEnd) }}.</template></p>
                <p v-else-if="sub.currentPeriodEnd" class="mt-1">Current period ends {{ formatDate(sub.currentPeriodEnd) }}.</p>
              </template>
              <p v-else-if="legacyVip" class="mt-1"><span class="font-semibold">VIP (older grant)</span> until {{ formatDate(user.vipExpiresAt) }}. Not a subscription, so there is nothing to revoke here.</p>
              <p v-else class="mt-1">No active plan. Free member.</p>
            </section>
            <div>
              <label for="dp" class="label">{{ sub ? "Grant another plan" : "Grant a plan" }}</label>
              <select id="dp" v-model="planId" class="input input-sm"><option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }}</option></select>
            </div>
            <UiFormField v-model="note" label="Note (recorded in the audit trail)" />
            <div class="flex flex-wrap gap-2">
              <UiButton size="sm" :loading="busy" :disabled="!planId" @click="grant">Grant plan</UiButton>
              <button v-if="canRevoke" type="button" class="btn btn-sm btn-danger-quiet" @click="confirm = 'revoke'">Revoke subscription</button>
            </div>
          </div>
          <div v-else>
            <p v-if="!audit.length" class="text-muted">No subscription events for this user.</p>
            <ol v-else class="relative space-y-4 border-l border-line pl-4">
              <li v-for="a in audit" :key="a.id">
                <p class="font-semibold capitalize">{{ String(a.action).replace(/_/g, " ") }}</p>
                <p class="text-xs text-muted">{{ formatShortDateTime(a.createdAt) }}, by {{ a.actorUserId ? "admin " + a.actorUserId.slice(0, 8) : "system" }}</p>
                <p v-if="a.note" class="mt-0.5">{{ a.note }}</p>
              </li>
            </ol>
          </div>
        </div>
      </aside>
    </div>
    <AdminConfirmDialog :open="confirm === 'roles'" :danger="false" title="Change roles?" :body="`${label} will have: ${roles.join(', ')}.`" confirm-label="Save roles" :busy="busy" @close="confirm = null" @confirm="saveRoles" />
    <AdminConfirmDialog :open="confirm === 'revoke'" title="Revoke this subscription?" :body="`VIP access for ${label} ends immediately.`" note-label="Reason (recorded in the audit trail)" confirm-label="Revoke" :busy="busy" @close="confirm = null" @confirm="revoke" />
  </Teleport>
</template>
