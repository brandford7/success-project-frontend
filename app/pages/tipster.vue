<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { MyTipster, OwnTipsterTip, Paged, TipsterTipEditInput, TipsterTipInput } from "~/types/tipsters";
import { BIO_MAX, applicationProblems, asFixtureTip, isLocked, locksAtLabel, stampLabel } from "~/utils/tipsters";
// Tipster dashboard (active tipsters): post a tip, edit or delete open tips until they lock 5 minutes before kickoff,
// see settled tips and the record. Results are set by Success Secrets Bet, never here.
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Tipster dashboard", robots: "noindex" });

const api = useApiServices();
const me = ref<MyTipster | null>(null);
const upcoming = ref<OwnTipsterTip[]>([]);
const settled = ref<Paged<OwnTipsterTip> | null>(null);
const page = ref(1);
const loading = ref(true);
const failed = ref(false);

async function loadMe() { me.value = await api.tipsters.me(); }
async function loadTips() {
  const r = await api.tipsters.myTips(page.value);
  upcoming.value = r.upcoming; settled.value = r.settled;
}
async function load() {
  loading.value = true; failed.value = false;
  try { await loadMe(); if (me.value?.profile?.status === "active") await loadTips(); } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);
watch(page, () => loadTips().catch(() => toast.error("Settled tips did not load")));
const active = computed(() => me.value?.profile?.status === "active");
const left = computed(() => Math.max(0, (me.value?.dailyCap ?? 10) - (me.value?.postedToday ?? 0)));

// time: lock state re-evaluated every 30 s
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => (now.value = Date.now()), 30_000); });
onBeforeUnmount(() => clearInterval(timer));
const tz = useViewerTimeZone();
const lockedNow = (t: OwnTipsterTip) => t.status !== "pending" || isLocked(t.kickoffTime, now.value);

/* profile: a new display name waits for admin review; bio edits are live */
const profileOpen = ref(false);
const profileBusy = ref(false);
const profileError = ref("");
const profileTouched = ref(false);
const pf = reactive({ displayName: "", bio: "" });
function openProfile() {
  const p = me.value?.profile;
  if (!p) return;
  pf.displayName = p.pendingDisplayName ?? p.displayName; pf.bio = p.bio;
  profileError.value = ""; profileTouched.value = false; profileOpen.value = true;
}
const profileProblems = computed(() => {
  const p = me.value?.profile;
  return applicationProblems({ handle: p?.handle ?? "", displayName: pf.displayName, bio: pf.bio, leagues: [] }, true);
});
async function saveProfile() {
  profileTouched.value = true;
  if (Object.keys(profileProblems.value).length) return;
  profileBusy.value = true; profileError.value = "";
  try {
    const p = await api.tipsters.updateMe({ displayName: pf.displayName.trim(), bio: pf.bio.trim() });
    if (me.value) me.value.profile = p;
    profileOpen.value = false;
    toast.success(p.pendingDisplayName ? "Saved. Your new name is waiting for review" : "Profile saved");
  } catch (e) { profileError.value = apiMessage(e, "Could not save your profile"); } finally { profileBusy.value = false; }
}

/* post */
const postBusy = ref(false);
const postError = ref("");
const postForm = ref<{ reset: () => void } | null>(null);
const announce = ref("");
async function post(body: TipsterTipInput) {
  postBusy.value = true; postError.value = "";
  try {
    const t = await api.tipsters.postTip(body);
    upcoming.value = [...upcoming.value, t].sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime));
    if (me.value) me.value.postedToday = (me.value.postedToday ?? 0) + 1;
    postForm.value?.reset();
    announce.value = `Tip posted: ${t.match}, ${t.pick} at ${Number(t.odds).toFixed(2)}. ${locksAtLabel(t.kickoffTime, tz.value)}.`;
    toast.success("Tip posted");
    loadMe().catch(() => {});
  } catch (e) { postError.value = apiMessage(e, "Could not post the tip"); } finally { postBusy.value = false; }
}

/* edit */
const editing = ref<OwnTipsterTip | null>(null);
const editBusy = ref(false);
const editError = ref("");
function openEdit(t: OwnTipsterTip) { editError.value = ""; editing.value = t; }
async function saveEdit(body: TipsterTipEditInput) {
  if (!editing.value) return;
  editBusy.value = true; editError.value = "";
  try {
    const t = await api.tipsters.updateTip(editing.value.id, body);
    upcoming.value = upcoming.value.map((x) => (x.id === t.id ? t : x)).sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime));
    editing.value = null;
    toast.success("Tip updated");
  } catch (e: any) {
    editError.value = apiMessage(e, "Could not update the tip");
    if (e?.response?.status === 409 && /locked/i.test(editError.value)) loadTips().catch(() => {});
  } finally { editBusy.value = false; }
}

/* delete */
const deleting = ref<OwnTipsterTip | null>(null);
const deleteBusy = ref(false);
async function doDelete() {
  if (!deleting.value) return;
  deleteBusy.value = true;
  try {
    await api.tipsters.deleteTip(deleting.value.id);
    upcoming.value = upcoming.value.filter((x) => x.id !== deleting.value!.id);
    announce.value = `Tip deleted: ${deleting.value.match}.`;
    deleting.value = null;
    toast.success("Tip deleted");
    loadMe().catch(() => {});
  } catch (e) { toast.error(apiMessage(e, "Could not delete the tip")); loadTips().catch(() => {}); deleting.value = null; } finally { deleteBusy.value = false; }
}
const settledTips = computed(() => (settled.value?.data ?? []).map(asFixtureTip));
const totalPages = computed(() => settled.value?.meta.totalPages ?? 1);
</script>

<template>
  <div class="container-page max-w-5xl py-6 sm:py-8">
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
    <div v-if="loading" class="space-y-3"><div class="skeleton h-12 w-64" /><div class="skeleton h-24" /><div class="skeleton h-64" /></div>
    <UiEmptyState v-else-if="failed" title="Your dashboard did not load" text="Check your connection and try again." icon="alert"><UiButton @click="load">Retry</UiButton></UiEmptyState>

    <template v-else-if="!active">
      <h1 class="text-4xl sm:text-5xl">Tipster dashboard</h1>
      <UiEmptyState v-if="!me?.profile" class="mt-4" title="You are not a tipster yet" text="Apply first. Once an admin approves your application, you can post free tips here." icon="user"><UiButton to="/tipsters/apply">Become a tipster</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="me.profile.status === 'pending'" class="mt-4" title="Your application is waiting for review" text="You can post tips as soon as it is approved." icon="clock"><UiButton variant="secondary" to="/tipsters/apply">View application</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="me.profile.status === 'rejected'" class="mt-4" title="Your application was not approved" :text="me.profile.rejectionReason ? `Reason given: ${me.profile.rejectionReason}` : undefined" icon="circleX"><UiButton variant="secondary" to="/tipsters/apply">Apply again</UiButton></UiEmptyState>
      <UiEmptyState v-else class="mt-4" title="Your tipster account is suspended" :text="me.profile.suspendedReason ? `Reason given: ${me.profile.suspendedReason}` : undefined" icon="circleAlert" />
    </template>

    <template v-else-if="me?.profile">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="flex items-center gap-3">
          <TipstersAvatar :name="me.profile.displayName" :size="48" />
          <div>
            <h1 class="text-3xl sm:text-4xl">Tipster dashboard</h1>
            <p class="text-sm text-muted">{{ me.profile.displayName }} · <NuxtLink :to="`/tipsters/${me.profile.handle}`" class="font-semibold text-primary underline-offset-2 hover:underline">@{{ me.profile.handle }}</NuxtLink></p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <p class="text-sm" :class="left ? 'text-muted' : 'font-semibold text-lost'">{{ me.postedToday ?? 0 }} of {{ me.dailyCap }} tips posted today (GMT)</p>
          <UiButton size="sm" variant="secondary" @click="openProfile"><UiIcon name="edit" :size="16" />Edit profile</UiButton>
        </div>
      </div>
      <p v-if="me.profile.pendingDisplayName" class="mt-3 flex items-start gap-2 text-sm" role="status"><UiIcon name="clock" :size="16" class="mt-0.5 shrink-0 text-muted" /><span>Your new name <span class="font-semibold">{{ me.profile.pendingDisplayName }}</span> is waiting for review. Your profile shows {{ me.profile.displayName }} until it is approved.</span></p>

      <section v-if="me.stats" class="mt-6" aria-labelledby="my-record-h">
        <h2 id="my-record-h" class="font-display text-xl">Your record</h2>
        <TipstersFigures class="mt-2" :stats="me.stats" />
      </section>

      <div class="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div class="min-w-0 space-y-8">
          <section aria-labelledby="open-h">
            <h2 id="open-h" class="font-display text-xl">Your open tips</h2>
            <p class="mt-1 text-sm text-muted">Edit or delete a tip until 5 minutes before kickoff. After that it is locked and Success Secrets Bet settles it after full time.</p>
            <UiEmptyState v-if="!upcoming.length" class="mt-3" title="No open tips" text="Tips you post appear here until they are settled." icon="calendarDays" />
            <ul v-else class="fx-panel mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              <li v-for="t in upcoming" :key="t.id">
                <TipsFixtureRow :tip="asFixtureTip(t)" :link="false" :predictable="false" show-league :heading-level="3" />
                <div class="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 sm:px-4">
                  <span class="inline-flex items-center gap-1.5 text-xs" :class="lockedNow(t) ? 'font-semibold text-fg' : 'text-muted'"><UiIcon :name="lockedNow(t) ? 'lock' : 'clock'" :size="14" />{{ lockedNow(t) ? "Locked: waiting for the result" : locksAtLabel(t.kickoffTime, tz) }}</span>
                  <span v-if="!lockedNow(t)" class="flex gap-1">
                    <button type="button" class="btn btn-ghost btn-sm" :aria-label="`Edit ${t.match}`" @click="openEdit(t)"><UiIcon name="edit" :size="16" />Edit</button>
                    <button type="button" class="btn btn-danger-quiet btn-sm" :aria-label="`Delete ${t.match}`" @click="deleting = t"><UiIcon name="trash" :size="16" />Delete</button>
                  </span>
                </div>
                <p v-if="t.reasoning" class="px-3 pb-1 text-sm text-muted sm:px-4">{{ t.reasoning }}</p>
                <p class="px-3 pb-3 text-xs text-muted sm:px-4">{{ stampLabel("Posted", t.postedAt, tz) }}<template v-if="t.editedAt"> · {{ stampLabel("Edited", t.editedAt, tz) }}</template></p>
              </li>
            </ul>
          </section>

          <section aria-labelledby="settled-h">
            <h2 id="settled-h" class="font-display text-xl">Your settled tips</h2>
            <div class="mt-3" aria-live="polite">
              <UiEmptyState v-if="!settledTips.length" title="No settled tips yet" text="Results appear here after full time." icon="history" />
              <TipsFixtureList v-else :tips="settledTips" order="desc" :house="false" :promos="false" :day-level="3" />
            </div>
            <nav v-if="totalPages > 1" class="mt-4 flex items-center justify-between gap-2" aria-label="Settled tip pages">
              <button v-if="page > 1" type="button" class="btn btn-secondary" @click="page--"><UiIcon name="chevronLeft" :size="18" />Newer</button><span v-else />
              <span class="text-sm text-muted">Page {{ page }} of {{ totalPages }}</span>
              <button v-if="page < totalPages" type="button" class="btn btn-secondary" @click="page++">Older<UiIcon name="chevronRight" :size="18" /></button><span v-else />
            </nav>
          </section>
        </div>

        <aside class="space-y-8 lg:sticky lg:top-20 lg:self-start">
          <section aria-labelledby="post-h">
            <h2 id="post-h" class="font-display text-xl">Post a tip</h2>
            <p v-if="!left" class="mt-2 text-sm text-lost" role="status">You have posted {{ me.dailyCap }} tips today. You can post again after 00:00 GMT.</p>
            <TipstersTipForm v-else ref="postForm" class="mt-3" id-prefix="post" submit-label="Post tip" :busy="postBusy" :server-error="postError" @submit="post" />
          </section>
          <TipstersRules :heading-level="2" />
        </aside>
      </div>
    </template>

    <UiModal :open="!!editing" :title="editing ? `Edit ${editing.match}` : 'Edit tip'" @close="editing = null">
      <TipstersTipForm v-if="editing" id-prefix="edit" :tip="editing" submit-label="Save tip" :busy="editBusy" :server-error="editError" @edit="saveEdit" @cancel="editing = null" />
    </UiModal>
    <UiModal :open="profileOpen" title="Edit profile" @close="profileOpen = false">
      <form id="profile-form" class="space-y-4" novalidate @submit.prevent="saveProfile">
        <p v-if="profileError" class="rounded-lg bg-lost-soft px-3 py-2 text-lost" role="alert">{{ profileError }}</p>
        <UiFormField v-model="pf.displayName" label="Display name" required autocomplete="nickname" hint="A new name is checked by Success Secrets Bet before it shows on your profile." :error="profileTouched ? profileProblems.displayName : undefined" />
        <div>
          <label for="profile-bio" class="label">About you</label>
          <textarea id="profile-bio" v-model="pf.bio" rows="4" :maxlength="BIO_MAX" class="input" :class="profileTouched && profileProblems.bio ? 'input-error' : ''" :aria-invalid="profileTouched && profileProblems.bio ? 'true' : undefined" aria-describedby="profile-bio-h" />
          <p id="profile-bio-h" class="mt-1 text-sm" :class="profileTouched && profileProblems.bio ? 'text-lost' : 'text-muted'">{{ (profileTouched && profileProblems.bio) || `Shows on your profile at once. No links or contact details. ${pf.bio.length}/${BIO_MAX}` }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="profileOpen = false">Cancel</UiButton>
          <UiButton type="submit" :loading="profileBusy">Save profile</UiButton>
        </div>
      </form>
    </UiModal>
    <UiModal :open="!!deleting" title="Delete this tip?" @close="deleting = null">
      <p class="text-sm text-muted"><span class="font-semibold text-fg">{{ deleting?.match }}</span>, {{ deleting?.pick }} at {{ deleting ? Number(deleting.odds).toFixed(2) : "" }}. It is removed from your profile but still counts towards today's {{ me?.dailyCap ?? 10 }} tips. You can delete a tip only until 5 minutes before kickoff.</p>
      <div class="mt-5 flex justify-end gap-2">
        <UiButton variant="secondary" @click="deleting = null">Keep it</UiButton>
        <UiButton variant="danger" :loading="deleteBusy" @click="doDelete">Delete tip</UiButton>
      </div>
    </UiModal>
  </div>
</template>
