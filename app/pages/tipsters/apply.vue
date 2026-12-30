<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { MyTipster } from "~/types/tipsters";
import { BIO_MAX, LEAGUES_MAX, TIPSTER_STATUS_LABEL, addLeague, applicationProblems, suggestHandle, type ApplicationForm } from "~/utils/tipsters";
import { formatDate } from "~/utils/format";
// Apply to become a tipster (signed in). Shows the application's state: the form, waiting for review (editable),
// not approved (with the reason, apply again), active (go to the dashboard) or suspended (with the reason).
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Become a tipster", robots: "noindex" });

const api = useApiServices();
const auth = useAuthStore();
const me = ref<MyTipster | null>(null);
const loading = ref(true);
const failed = ref(false);
async function load() {
  loading.value = true; failed.value = false;
  try { me.value = await api.tipsters.me(); fill(); } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);

const profile = computed(() => me.value?.profile ?? null);
const status = computed(() => profile.value?.status ?? null);
const editing = ref(false);
const form = reactive<ApplicationForm>({ handle: "", displayName: "", bio: "", leagues: [] });
const leagueText = ref("");
const agreed = ref(false);
const touched = ref(false);
const busy = ref(false);
const serverError = ref("");
const handleEdited = ref(false);
function fill() {
  const p = profile.value;
  Object.assign(form, p ? { handle: p.handle, displayName: p.displayName, bio: p.bio, leagues: [...p.leagues] } : { handle: "", displayName: "", bio: "", leagues: [] });
  handleEdited.value = !!p;
}
watch(() => form.displayName, (v) => { if (!handleEdited.value) form.handle = suggestHandle(v); });
const handleFixed = computed(() => !!profile.value?.approvedAt);
const problems = computed(() => applicationProblems(form, handleFixed.value));
const shown = (k: keyof ApplicationForm) => (touched.value ? problems.value[k] : undefined);
const showForm = computed(() => !loading.value && !failed.value && me.value?.emailVerified && (!profile.value || status.value === "rejected" || (status.value === "pending" && editing.value)));

function addTypedLeague() {
  const next = addLeague(form.leagues, leagueText.value);
  if (next !== form.leagues) { form.leagues = next; leagueText.value = ""; }
}
function removeLeague(l: string) { form.leagues = form.leagues.filter((x) => x !== l); }

async function submit() {
  touched.value = true; serverError.value = "";
  if (leagueText.value.trim()) addTypedLeague();
  if (Object.keys(problems.value).length || ((!profile.value || status.value === "rejected") && !agreed.value)) {
    nextTick(() => document.querySelector<HTMLElement>('#apply-form [aria-invalid="true"], #apply-form input[type="checkbox"]:not(:checked)')?.focus());
    return;
  }
  busy.value = true;
  try {
    const body = { displayName: form.displayName.trim(), bio: form.bio.trim(), leagues: form.leagues, ...(handleFixed.value ? {} : { handle: form.handle.trim() }) };
    const wasPending = status.value === "pending";
    const p = wasPending ? await api.tipsters.updateMe(body) : await api.tipsters.apply({ ...body, handle: form.handle.trim() });
    me.value = { ...(me.value as MyTipster), profile: p };
    editing.value = false; touched.value = false;
    toast.success(wasPending ? "Application saved" : "Application sent");
  } catch (e: any) {
    serverError.value = apiMessage(e, "Could not send the application");
  } finally { busy.value = false; }
}

const resending = ref(false);
async function resend() {
  resending.value = true;
  try { await api.auth.resendVerification(); toast.success("Verification email sent. Check your inbox."); } catch (e) { toast.error(apiMessage(e, "Could not send the email")); } finally { resending.value = false; }
}
const id = useId();
</script>

<template>
  <div class="container-page max-w-5xl py-6 sm:py-8">
    <nav aria-label="Breadcrumb" class="text-sm text-muted"><NuxtLink to="/tipsters" class="inline-flex min-h-[32px] items-center gap-1 underline-offset-2 hover:underline"><UiIcon name="chevronLeft" :size="14" />Tipsters</NuxtLink></nav>
    <h1 class="mt-1 text-4xl sm:text-5xl">Become a tipster</h1>
    <p class="mt-2 max-w-[65ch] text-muted">Post your own free football tips on Success Secrets Bet. Every tip goes on a public record that we settle after full time, so your profile shows exactly how your tips did.</p>

    <div class="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="min-w-0" aria-live="polite">
        <div v-if="loading" class="space-y-3"><div class="skeleton h-10" /><div class="skeleton h-10" /><div class="skeleton h-28" /></div>
        <UiEmptyState v-else-if="failed" title="Your application did not load" text="Check your connection and try again." icon="alert"><UiButton @click="load">Retry</UiButton></UiEmptyState>

        <template v-else-if="me && !me.emailVerified && !profile">
          <div class="border-y border-line py-5">
            <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="mailWarning" :size="20" />Verify your email first</h2>
            <p v-if="auth.user?.email" class="mt-1 max-w-[60ch] text-sm text-muted">Tipsters need a verified email address so we can reach them about their tips and account. We sent a link to {{ auth.user.email }} when you joined.</p>
            <p v-else class="mt-1 max-w-[60ch] text-sm text-muted">Tipsters need a verified email address so we can reach them about their tips and account. Your account was opened with a phone number, so it has no email address yet.</p>
            <UiButton v-if="auth.user?.email" class="mt-3" variant="secondary" :loading="resending" @click="resend">Send the link again</UiButton>
          </div>
        </template>

        <template v-else-if="status === 'active'">
          <div class="border-y border-line py-5">
            <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="circleCheck" :size="20" class="text-won" />You are a tipster</h2>
            <p class="mt-1 text-sm text-muted">Approved {{ profile?.approvedAt ? formatDate(profile.approvedAt) : "" }}. Your public profile is <NuxtLink :to="`/tipsters/${profile?.handle}`" class="font-semibold text-primary underline-offset-2 hover:underline">/tipsters/{{ profile?.handle }}</NuxtLink>.</p>
            <UiButton class="mt-3" to="/tipster">Open your tipster dashboard</UiButton>
          </div>
        </template>

        <template v-else-if="status === 'suspended'">
          <div class="border-y border-line py-5">
            <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="circleAlert" :size="20" class="text-lost" />Your tipster account is suspended</h2>
            <p class="mt-1 text-sm">Reason given: {{ profile?.suspendedReason || "No reason recorded" }}</p>
            <p class="mt-1 text-sm text-muted">Your profile and open tips are hidden while the suspension lasts.</p>
          </div>
        </template>

        <template v-else-if="status === 'pending' && !editing">
          <div class="border-y border-line py-5">
            <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="clock" :size="20" />{{ TIPSTER_STATUS_LABEL.pending }}</h2>
            <p class="mt-1 text-sm text-muted">Sent {{ profile ? formatDate(profile.appliedAt) : "" }}. We review every application by hand; you can change it until then.</p>
            <dl class="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
              <dt class="text-muted">Handle</dt><dd>@{{ profile?.handle }}</dd>
              <dt class="text-muted">Display name</dt><dd>{{ profile?.displayName }}</dd>
              <dt class="text-muted">About you</dt><dd class="whitespace-pre-line">{{ profile?.bio || "Not given" }}</dd>
              <dt class="text-muted">Leagues</dt><dd>{{ profile?.leagues.length ? profile.leagues.join(", ") : "Not given" }}</dd>
            </dl>
            <UiButton class="mt-4" variant="secondary" @click="editing = true; fill()"><UiIcon name="edit" :size="16" />Edit application</UiButton>
          </div>
        </template>

        <div v-if="status === 'rejected' && profile?.rejectionReason" class="mb-5 border-y border-line py-4" role="status">
          <h2 class="flex items-center gap-2 font-sans text-base font-semibold"><UiIcon name="circleX" :size="20" class="text-lost" />{{ TIPSTER_STATUS_LABEL.rejected }}</h2>
          <p class="mt-1 text-sm">Reason given: {{ profile.rejectionReason }}</p>
          <p class="mt-1 text-sm text-muted">You can change your application and send it again.</p>
        </div>

        <form v-if="showForm" id="apply-form" class="space-y-5" novalidate @submit.prevent="submit">
          <p v-if="serverError" class="rounded-lg bg-lost-soft px-3 py-2 text-lost" role="alert">{{ serverError }}</p>
          <UiFormField v-model="form.displayName" label="Display name" required autocomplete="nickname" hint="Shown on your profile and next to your tips. 2 to 40 characters." :error="shown('displayName')" />
          <div v-if="!handleFixed">
            <label :for="`${id}-h`" class="label">Handle<span class="text-lost" aria-hidden="true"> *</span></label>
            <div class="flex items-stretch">
              <span class="inline-flex items-center rounded-l-lg border border-r-0 border-line-strong/60 bg-surface2 px-3 text-muted" aria-hidden="true">@</span>
              <input :id="`${id}-h`" v-model="form.handle" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="24" class="input rounded-l-none" :class="shown('handle') ? 'input-error' : ''" :aria-invalid="shown('handle') ? 'true' : undefined" :aria-describedby="`${id}-hh`" @input="handleEdited = true; form.handle = form.handle.toLowerCase()" />
            </div>
            <p :id="`${id}-hh`" class="mt-1 text-sm" :class="shown('handle') ? 'text-lost' : 'text-muted'" :role="shown('handle') ? 'alert' : undefined">{{ shown("handle") || `Your profile address: /tipsters/${form.handle || "your-handle"}. Lowercase letters, numbers, _ or -. It cannot change after approval.` }}</p>
          </div>
          <div>
            <label :for="`${id}-b`" class="label">About you</label>
            <textarea :id="`${id}-b`" v-model="form.bio" rows="4" :maxlength="BIO_MAX" class="input" :class="shown('bio') ? 'input-error' : ''" :aria-invalid="shown('bio') ? 'true' : undefined" :aria-describedby="`${id}-bh`" />
            <p :id="`${id}-bh`" class="mt-1 text-sm" :class="shown('bio') ? 'text-lost' : 'text-muted'">{{ shown("bio") || `What you follow and how you pick. ${form.bio.length}/${BIO_MAX}` }}</p>
          </div>
          <fieldset>
            <legend class="sr-only">Leagues you follow</legend>
            <div class="flex items-end gap-2">
              <TipstersLeagueCombo v-model="leagueText" class="flex-1" label="Leagues you follow" :maxlength="40" :hint="`Up to ${LEAGUES_MAX}. Pick from the list or type a name and press Add.`" :error="shown('leagues')" @select="addTypedLeague" @enter="addTypedLeague" />
              <UiButton variant="secondary" :disabled="!leagueText.trim() || form.leagues.length >= LEAGUES_MAX" class="mb-[1.6rem]" @click="addTypedLeague">Add</UiButton>
            </div>
            <ul v-if="form.leagues.length" class="mt-2 flex flex-wrap gap-2" aria-label="Chosen leagues">
              <li v-for="l in form.leagues" :key="l" class="inline-flex items-center gap-1 rounded-lg border border-line bg-surface2 py-1 pl-2.5 pr-1 text-sm">{{ l }}<button type="button" class="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-surface" :aria-label="`Remove ${l}`" @click="removeLeague(l)"><UiIcon name="x" :size="14" /></button></li>
            </ul>
          </fieldset>
          <label v-if="!profile || status === 'rejected'" class="flex items-start gap-2.5 text-sm">
            <input v-model="agreed" type="checkbox" class="mt-0.5 h-5 w-5 shrink-0" :aria-invalid="touched && !agreed ? 'true' : undefined" />
            <span>I am 18 or over, these tips are my own opinion, and I accept the tipster rules.<span v-if="touched && !agreed" class="block text-lost">Tick this to send your application.</span></span>
          </label>
          <div class="flex flex-wrap gap-2">
            <UiButton type="submit" :loading="busy">{{ status === "pending" ? "Save application" : status === "rejected" ? "Send again" : "Send application" }}</UiButton>
            <UiButton v-if="status === 'pending'" variant="secondary" @click="editing = false; touched = false; serverError = ''">Cancel</UiButton>
          </div>
        </form>
      </div>

      <aside class="lg:sticky lg:top-20 lg:self-start">
        <TipstersRules />
      </aside>
    </div>
  </div>
</template>
