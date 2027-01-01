<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import { REWARD_DAYS, REWARD_NOTE_MAX, claimFormProblems, claimState, normalizeAccountId, withPlacement, type MyRewardClaim } from "~/utils/booking";
import { siteClickPath } from "~/utils/promo-proxy";

// 7 days of VIP for a new bookmaker account opened through our link or code. The partners are the ones allowed in the
// visitor's country (same list as /bookmakers); each join link goes through /go/<slug>?p=reward so sign-ups from
// this page show in the stats. The claim form is for signed-in members and is checked by hand in admin.
const promo = usePromotions("bookmakers", { server: true });
const partners = computed(() => promo.items.value);
const lead = computed(() => partners.value.find((p) => p.promoCode) ?? partners.value[0] ?? null);
const others = computed(() => partners.value.filter((p) => p.id !== lead.value?.id).map((p) => p.name));
const joinHref = (clickUrl: string) => siteClickPath(withPlacement(clickUrl, "reward"));

useSeoMeta({
  title: `${REWARD_DAYS} days of VIP free when you join a partner bookmaker`,
  description: `Open a new account with one of our partner bookmakers through our link or promo code, make your first deposit and send us your account ID: we add ${REWARD_DAYS} days of VIP. One per member, checked by hand. 18+.`,
  ogTitle: `${REWARD_DAYS} days of VIP free | Success Secrets Bet`,
});

const api = useApiServices();
const auth = useAuthStore();
const mounted = ref(false);
const signedIn = computed(() => mounted.value && auth.isAuthenticated);
const claims = ref<MyRewardClaim[]>([]);
const claimsLoaded = ref(false);
const state = computed(() => claimState(claims.value));
const latest = computed(() => claims.value[0] ?? null);

async function loadClaims() {
  if (!auth.isAuthenticated) return;
  try { claims.value = await api.rewards.mine(); } catch { claims.value = []; } finally { claimsLoaded.value = true; }
}
onMounted(async () => {
  mounted.value = true;
  auth.hydrate();
  if (auth.isAuthenticated && (await auth.ensureToken())) await loadClaims();
  else claimsLoaded.value = true;
});

const form = reactive({ partnerId: "", accountId: "", note: "" });
watch(partners, (ps) => { if (!form.partnerId && ps.length === 1) form.partnerId = ps[0]!.id; }, { immediate: true });
const touched = ref(false);
const busy = ref(false);
const serverError = ref("");
const problems = computed(() => claimFormProblems(form));
const shown = (k: keyof typeof problems.value) => (touched.value ? problems.value[k] ?? "" : "");
const chosen = computed(() => partners.value.find((p) => p.id === form.partnerId) ?? null);
const uid = useId();

async function submit() {
  touched.value = true; serverError.value = "";
  if (Object.keys(problems.value).length) {
    nextTick(() => document.querySelector<HTMLElement>('#claim-form [aria-invalid="true"]')?.focus());
    return;
  }
  busy.value = true;
  try {
    const c = await api.rewards.submit({ partnerId: form.partnerId, accountId: normalizeAccountId(form.accountId), note: form.note.trim() || null });
    claims.value = [c, ...claims.value];
    form.accountId = ""; form.note = ""; touched.value = false;
    toast.success("Request sent. We check requests once a day.");
  } catch (e) {
    serverError.value = apiMessage(e, "Could not send the request");
  } finally { busy.value = false; }
}
</script>

<template>
  <div class="container-page max-w-3xl py-6 sm:py-8">
    <nav aria-label="Breadcrumb" class="text-sm text-muted"><NuxtLink to="/bookmakers" class="inline-flex min-h-[32px] items-center gap-1 underline-offset-2 hover:underline"><UiIcon name="chevronLeft" :size="14" />Bookmakers</NuxtLink></nav>
    <h1 class="mt-1 flex items-center gap-2 text-4xl sm:text-5xl"><UiIcon name="gift" :size="30" class="text-gold" />{{ REWARD_DAYS }} days of VIP, free</h1>
    <p v-if="lead" class="mt-3 max-w-[65ch] text-lg">
      Join {{ lead.name }}<template v-if="lead.promoCode"> with code <strong class="font-semibold">{{ lead.promoCode }}</strong></template>, make your first deposit, then send us your {{ lead.name }} account ID to get {{ REWARD_DAYS }} days of VIP free.
      <template v-if="others.length">The same works with {{ others.join(", ").replace(/, ([^,]*)$/, " and $1") }}.</template>
    </p>
    <p v-else class="mt-3 max-w-[65ch] border-y border-line py-4 text-muted">There are no partner bookmakers for your country at the moment, so this reward is not available here.</p>

    <template v-if="partners.length">
      <section class="mt-8" aria-labelledby="steps-h">
        <h2 id="steps-h" class="text-2xl">How it works</h2>
        <ol class="mt-3 divide-y divide-line border-y border-line">
          <li class="py-3">
            <p><span class="font-semibold">1. Open a new account through our link, with our promo code.</span></p>
            <ul class="mt-2 divide-y divide-line" aria-label="Partner bookmakers">
              <li v-for="p in partners" :key="p.id" class="flex flex-wrap items-center gap-x-3 py-1.5">
                <PromoPartnerLogo :item="p" :height="24" :max-width="110" class="min-w-0 flex-1 sm:min-w-[7rem] sm:flex-none" />
                <PromoCopyCode v-if="p.promoCode" :code="p.promoCode" :partner="p.name" class="order-last w-full sm:order-none sm:w-auto" />
                <a v-if="joinHref(p.clickUrl)" :href="joinHref(p.clickUrl)" rel="sponsored nofollow noopener" target="_blank" class="sm:ml-auto inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`Join ${p.name}${p.promoCode ? ` with code ${p.promoCode}` : ''} (sponsored, opens in a new tab)`">Join {{ p.name }}<UiIcon name="externalLink" :size="14" /></a>
              </li>
            </ul>
          </li>
          <li class="py-3"><p><span class="font-semibold">2. Make your first deposit</span> on the new account. Deposit only what you can afford to lose.</p></li>
          <li class="py-3"><p><span class="font-semibold">3. Send us your account ID</span> with the form below. You find it in your profile on the bookmaker's site or app.</p></li>
          <li class="py-3"><p><span class="font-semibold">4. We check it</span> in our partner dashboard, usually within a day, and add {{ REWARD_DAYS }} days of VIP to your account. You get an email either way.</p></li>
        </ol>
      </section>

      <section class="mt-8" aria-labelledby="rules-h">
        <h2 id="rules-h" class="text-2xl">The rules</h2>
        <ul class="mt-3 space-y-2 text-sm">
          <li class="flex items-start gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>One reward per member.</span></li>
          <li class="flex items-start gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>Only new accounts opened through our link or with our promo code count. Existing accounts do not.</span></li>
          <li class="flex items-start gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>Every request is reviewed by hand. If we cannot find the account in our partner dashboard, we reject the request and tell you why.</span></li>
          <li class="flex items-start gap-2"><UiIcon name="check" :size="16" class="mt-0.5 text-muted" /><span>If you already have VIP, the {{ REWARD_DAYS }} days are added to the end of it.</span></li>
          <li class="flex items-start gap-2"><span class="badge-18 mt-0.5">18+</span><span>VIP tips are opinions and can lose, like free tips. Bet only what you can afford.</span></li>
        </ul>
      </section>

      <section id="claim" class="mt-8 border-t border-line pt-6" aria-labelledby="claim-h">
        <h2 id="claim-h" class="text-2xl">Send your account ID</h2>
        <div v-if="!mounted || (signedIn && !claimsLoaded)" class="mt-3 space-y-2"><div class="skeleton h-5 w-2/3" /><div class="skeleton h-11 w-full" /></div>
        <div v-else-if="!signedIn" class="mt-3">
          <p class="text-muted">Sign in to send your account ID. The VIP days go on your Success Secrets Bet account.</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <UiButton to="/auth/login?redirect=%2Fbookmakers%2Freward">Sign in</UiButton>
            <UiButton variant="secondary" to="/auth/register?redirect=%2Fbookmakers%2Freward">Join free</UiButton>
          </div>
        </div>
        <template v-else>
          <p v-if="state === 'approved'" class="mt-3 flex items-start gap-2"><UiIcon name="circleCheck" class="mt-0.5 text-won" /><span>You received the reward for your {{ claims.find((c) => c.status === "approved")?.partner.name }} account. It is one per member.</span></p>
          <p v-else-if="state === 'pending'" class="mt-3 flex items-start gap-2"><UiIcon name="clock3" class="mt-0.5 text-muted" /><span>Your {{ latest?.partner.name }} account ID <strong class="font-semibold">{{ latest?.accountId }}</strong> is waiting for review. We check requests once a day and email you the answer.</span></p>
          <p v-else-if="state === 'rejected' && latest?.reason" class="mt-3 flex items-start gap-2 text-sm"><UiIcon name="circleX" class="mt-0.5 text-lost" /><span>Your last request ({{ latest.partner.name }}, {{ latest.accountId }}) was not approved: {{ latest.reason }} You can send a new one.</span></p>

          <form v-if="state === 'none' || state === 'rejected'" id="claim-form" class="mt-4 max-w-md space-y-4" novalidate @submit.prevent="submit">
            <div>
              <label :for="`${uid}-p`" class="label">Bookmaker you joined<span class="text-lost" aria-hidden="true"> *</span></label>
              <select :id="`${uid}-p`" v-model="form.partnerId" class="input" :class="shown('partnerId') ? 'input-error' : ''" :aria-invalid="shown('partnerId') ? 'true' : undefined" :aria-describedby="shown('partnerId') ? `${uid}-pe` : undefined">
                <option value="" disabled>Choose</option>
                <option v-for="p in partners" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
              <p v-if="shown('partnerId')" :id="`${uid}-pe`" class="error-message" role="alert">{{ shown("partnerId") }}</p>
            </div>
            <UiFormField v-model="form.accountId" :label="chosen ? `Your ${chosen.name} account ID` : 'Your account ID'" required autocomplete="off" inputmode="text" hint="Letters, digits or dashes, as shown in your bookmaker profile." :error="shown('accountId')" />
            <div>
              <label :for="`${uid}-n`" class="label">Note (optional)</label>
              <textarea :id="`${uid}-n`" v-model="form.note" rows="3" :maxlength="REWARD_NOTE_MAX" class="input" :class="shown('note') ? 'input-error' : ''" :aria-describedby="`${uid}-nh`" />
              <p :id="`${uid}-nh`" class="mt-1 text-sm text-muted">For example the date you joined. {{ form.note.length }}/{{ REWARD_NOTE_MAX }}</p>
            </div>
            <p v-if="serverError" class="error-message" role="alert">{{ serverError }}</p>
            <UiButton type="submit" :loading="busy">Send for review</UiButton>
          </form>
        </template>
      </section>
    </template>

    <p class="mt-8 max-w-[65ch] text-sm text-muted">
      <strong class="font-semibold text-fg">Advertising disclosure:</strong> Success Secrets Bet is paid when you open an account or deposit through our links.
      Payments never change our tips or their results. Offers are set by each bookmaker, are for new customers aged 18 or over, and can change.
    </p>
    <PromoMeta label="Sponsored" />
  </div>
</template>
