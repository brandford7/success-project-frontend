<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { MyTipster, OwnTipsterTip, Paged, TipsterTipEditInput, TipsterTipInput } from "~/types/tipsters";
import { BIO_MAX, applicationProblems, asFixtureTip, canWithdraw, isLocked, locksAtLabel, stampLabel, timeLabel, withdrawableUntil } from "~/utils/tipsters";
// Tipster dashboard (active tipsters): post a tip, edit its reasoning until it locks 5 minutes before kickoff,
// withdraw it within 10 minutes of posting, see settled tips and the record. Results are set by Success Secrets Bet, never here.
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

// time: lock and withdraw state re-evaluated every 15 s
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => (now.value = Date.now()), 15_000); });
onBeforeUnmount(() => clearInterval(timer));
const tz = useViewerTimeZone();
const lockedNow = (t: OwnTipsterTip) => t.status !== "pending" || isLocked(t.kickoffTime, now.value);
const withdrawOpen = (t: OwnTipsterTip) => canWithdraw(t, now.value);
const hhmm = (d: Date) => timeLabel(d, tz.value);

/* profile: a new display name or bio waits for admin review (the profile keeps the old one until then) */
const profileOpen = ref(false);
const profileBusy = ref(false);
const profileError = ref("");
const profileTouched = ref(false);
const pf = reactive({ displayName: "", bio: "" });
function openProfile() {
  const p = me.value?.profile;
  if (!p) return;
  pf.displayName = p.pendingDisplayName ?? p.displayName; pf.bio = p.pendingBio ?? p.bio;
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
    toast.success(p.pendingDisplayName || p.pendingBio ? "Saved. Your changes are waiting for review" : "Profile saved");
  } catch (e) { profileError.value = apiMessage(e, "Could not save your profile"); } finally { profileBusy.value = false; }
}

/* post */
const postBusy = ref(false);
const postError = ref("");
const postForm = ref<{ reset: () => void } | null>(null);
/** phones: the post form starts collapsed to one row so the record and open tips stay in view (always open from lg up) */
const postOpen = ref(false);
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

/* withdraw: within 10 minutes of posting only; never deleted, the profile shows how many */
const withdrawing = ref<OwnTipsterTip | null>(null);
const withdrawBusy = ref(false);
async function doWithdraw() {
  if (!withdrawing.value) return;
  withdrawBusy.value = true;
  const t = withdrawing.value;
  try {
    await api.tipsters.withdrawTip(t.id);
    upcoming.value = upcoming.value.filter((x) => x.id !== t.id);
    announce.value = `Tip withdrawn: ${t.match}.`;
    withdrawing.value = null;
    toast.success("Tip withdrawn");
    loadMe().catch(() => {});
  } catch (e) { toast.error(apiMessage(e, "Could not withdraw the tip")); loadTips().catch(() => {}); withdrawing.value = null; } finally { withdrawBusy.value = false; }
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
      <p v-if="me.profile.pendingBio !== null || me.profile.pendingLeagues" class="mt-2 flex items-start gap-2 text-sm" role="status"><UiIcon name="clock" :size="16" class="mt-0.5 shrink-0 text-muted" /><span>Your profile changes ({{ [me.profile.pendingBio !== null ? "about you" : "", me.profile.pendingLeagues ? "leagues" : ""].filter(Boolean).join(" and ") }}) are waiting for review. Your profile shows the old text until they are approved.</span></p>

      <section class="mt-6 border-b border-line pb-6 lg:border-0 lg:pb-0" aria-labelledby="post-h">
        <h2 id="post-h" class="sr-only lg:not-sr-only lg:font-display lg:text-xl">Post a tip</h2>
        <button type="button" class="btn btn-primary w-full justify-between lg:hidden" :aria-expanded="postOpen" aria-controls="post-panel" @click="postOpen = !postOpen">
          <span class="inline-flex items-center gap-2"><UiIcon name="plus" :size="18" />Post a tip</span>
          <span class="inline-flex items-center gap-2 text-sm font-normal opacity-90">{{ left }} left today<UiIcon :name="postOpen ? 'chevronUp' : 'chevronDown'" :size="18" /></span>
        </button>
        <div id="post-panel" class="mt-3 gap-10 lg:grid lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]" :class="postOpen ? '' : 'hidden lg:grid'">
          <div class="min-w-0">
            <p v-if="!left" class="text-sm text-lost" role="status">You have posted {{ me.dailyCap }} tips today. You can post again after 00:00 GMT.</p>
            <TipstersTipForm v-else ref="postForm" id-prefix="post" submit-label="Post tip" :busy="postBusy" :server-error="postError" @submit="post" />
          </div>
          <div class="mt-4 min-w-0 text-sm lg:mt-0">
            <p class="font-semibold">Before you post</p>
            <ul class="mt-1 space-y-1 text-muted">
              <li>At least 5 minutes before kickoff, kickoff on a 5-minute mark.</li>
              <li>One tip per match, and one per team within 36 hours.</li>
              <li>Match, pick and odds are fixed once posted. You can withdraw within 10 minutes.</li>
              <li>No promises of a result, links or contact details.</li>
            </ul>
            <details class="mt-2">
              <summary class="inline-flex min-h-tap cursor-pointer items-center font-semibold text-primary underline-offset-2 hover:underline">All tipster rules</summary>
              <TipstersRules class="mt-2" :heading-level="3" hide-heading />
            </details>
          </div>
        </div>
      </section>

      <section v-if="me.stats" class="mt-6" aria-labelledby="my-record-h">
        <h2 id="my-record-h" class="font-display text-xl">Your record</h2>
        <TipstersFigures class="mt-2" :stats="me.stats" />
      </section>

      <div class="mt-8">
        <div class="min-w-0 space-y-8">
          <section aria-labelledby="open-h">
            <h2 id="open-h" class="font-display text-xl">Your open tips</h2>
            <p class="mt-1 text-sm text-muted">The match, pick and odds are fixed once posted. You can add to the reasoning until 5 minutes before kickoff, and withdraw a tip within 10 minutes of posting. Success Secrets Bet settles every tip after full time.</p>
            <UiEmptyState v-if="!upcoming.length" class="mt-3" title="No open tips" text="Tips you post appear here until they are settled." icon="calendarDays" />
            <ul v-else class="fx-panel mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
              <li v-for="t in upcoming" :key="t.id">
                <TipsFixtureRow :tip="asFixtureTip(t)" :link="false" :predictable="false" show-league :heading-level="3" />
                <div class="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 sm:px-4">
                  <span class="inline-flex items-center gap-1.5 text-xs" :class="lockedNow(t) ? 'font-semibold text-fg' : 'text-muted'"><UiIcon :name="lockedNow(t) ? 'lock' : 'clock'" :size="14" />{{ lockedNow(t) ? "Locked: waiting for the result" : locksAtLabel(t.kickoffTime, tz) }}</span>
                  <span v-if="!lockedNow(t)" class="flex gap-1">
                    <button type="button" class="btn btn-ghost btn-sm" :aria-label="`Edit the reasoning for ${t.match}`" @click="openEdit(t)"><UiIcon name="edit" :size="16" />Edit reasoning</button>
                    <button v-if="withdrawOpen(t)" type="button" class="btn btn-danger-quiet btn-sm" :aria-label="`Withdraw ${t.match}, possible until ${hhmm(withdrawableUntil(t.postedAt, t.kickoffTime))}`" @click="withdrawing = t"><UiIcon name="rotateCcw" :size="16" />Withdraw until {{ hhmm(withdrawableUntil(t.postedAt, t.kickoffTime)) }}</button>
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

      </div>
    </template>

    <UiModal :open="!!editing" :title="editing ? `Reasoning: ${editing.match}` : 'Edit reasoning'" @close="editing = null">
      <TipstersTipForm v-if="editing" id-prefix="edit" :tip="editing" submit-label="Save reasoning" :busy="editBusy" :server-error="editError" @edit="saveEdit" @cancel="editing = null" />
    </UiModal>
    <UiModal :open="profileOpen" title="Edit profile" @close="profileOpen = false">
      <form id="profile-form" class="space-y-4" novalidate @submit.prevent="saveProfile">
        <p v-if="profileError" class="rounded-lg bg-lost-soft px-3 py-2 text-lost" role="alert">{{ profileError }}</p>
        <UiFormField v-model="pf.displayName" label="Display name" required autocomplete="nickname" hint="A new name is checked by Success Secrets Bet before it shows on your profile." :error="profileTouched ? profileProblems.displayName : undefined" />
        <div>
          <label for="profile-bio" class="label">About you</label>
          <textarea id="profile-bio" v-model="pf.bio" rows="4" :maxlength="BIO_MAX" class="input" :class="profileTouched && profileProblems.bio ? 'input-error' : ''" :aria-invalid="profileTouched && profileProblems.bio ? 'true' : undefined" aria-describedby="profile-bio-h" />
          <p id="profile-bio-h" class="mt-1 text-sm" :class="profileTouched && profileProblems.bio ? 'text-lost' : 'text-muted'">{{ (profileTouched && profileProblems.bio) || `Checked by Success Secrets Bet before it shows. No links or contact details. ${pf.bio.length}/${BIO_MAX}` }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UiButton variant="secondary" @click="profileOpen = false">Cancel</UiButton>
          <UiButton type="submit" :loading="profileBusy">Save profile</UiButton>
        </div>
      </form>
    </UiModal>
    <UiModal :open="!!withdrawing" title="Withdraw this tip?" @close="withdrawing = null">
      <p class="text-sm text-muted"><span class="font-semibold text-fg">{{ withdrawing?.match }}</span>, {{ withdrawing?.pick }} at {{ withdrawing ? Number(withdrawing.odds).toFixed(2) : "" }}. It leaves your open tips and is never settled. Your public profile shows how many tips you have withdrawn, and it still counts towards today's {{ me?.dailyCap ?? 10 }} tips. You cannot post another tip on this match.</p>
      <div class="mt-5 flex justify-end gap-2">
        <UiButton variant="secondary" @click="withdrawing = null">Keep it</UiButton>
        <UiButton variant="danger" :loading="withdrawBusy" @click="doWithdraw">Withdraw tip</UiButton>
      </div>
    </UiModal>
  </div>
</template>
