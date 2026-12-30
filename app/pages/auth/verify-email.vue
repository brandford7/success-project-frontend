<script setup lang="ts">
definePageMeta({ layout: "auth" });
useSeoMeta({ title: "Verify email", robots: "noindex" });

const route = useRoute();
const auth = useAuthStore();
const api = useApiServices();
const token = computed(() => (typeof route.query.token === "string" ? route.query.token : ""));
const state = ref<"loading" | "ok" | "error" | "missing">(token.value ? "loading" : "missing");
const linkBad = ref(true); // false = the check itself failed (network/server), not the link
const resending = ref(false);
const resent = ref("");

onMounted(async () => {
  if (!token.value) return;
  try {
    const r = await api.auth.verifyEmail(token.value);
    state.value = "ok";
    auth.hydrate();
    if (auth.isAuthenticated) auth.fetchUser();
  } catch (e) {
    const status = (e as { response?: { status?: number } })?.response?.status;
    linkBad.value = status === 400 || status === 404 || status === 410;
    state.value = "error";
  }
});

async function resend() {
  resending.value = true;
  resent.value = "";
  try {
    resent.value = (await api.auth.resendVerification()).message;
  } catch (e) {
    resent.value = apiMessage(e, "Could not send. Sign in and try again.");
  } finally {
    resending.value = false;
  }
}

const email = computed(() => auth.user?.email || "");

// What a newly verified member can do next: real pages, in the order most people use them.
const nextSteps = [
  { icon: "ball", title: "Today's free tips", text: "Picks with odds and the reasoning behind them, posted before kick-off.", to: "/tips" },
  { icon: "bell", title: "Turn on tip alerts", text: "Get a notification when new tips go up, so you never miss a kick-off.", to: "/profile#notifications" },
  { icon: "target", title: "Predict and climb", text: "Call match results, earn points and see where you rank.", to: "/predictions" },
  { icon: "telegram", title: "Join our Telegram channel", text: "New tips and results in your Telegram as soon as they are posted.", to: TELEGRAM_URL, external: true },
];
</script>

<template>
  <div aria-live="polite">
    <!-- Checking the link -->
    <div v-if="state === 'loading'" class="py-6 text-center">
      <UiIcon name="loader" :size="32" class="mx-auto animate-spin text-primary" />
      <p class="mt-4 font-semibold">Confirming your email…</p>
      <p class="mt-1 text-sm text-muted">This only takes a moment.</p>
    </div>

    <!-- Verified -->
    <div v-else-if="state === 'ok'">
      <div class="flex items-center gap-4">
        <span class="grid size-14 shrink-0 place-items-center rounded-full bg-won text-primary-on">
          <UiIcon name="check" :size="30" />
        </span>
        <div class="min-w-0">
          <p class="text-xs font-bold uppercase tracking-wider text-won">Email confirmed</p>
          <h1 class="font-display text-2xl font-extrabold leading-tight sm:text-3xl">You're all set</h1>
        </div>
      </div>
      <p class="mt-4 text-muted">
        <template v-if="email"><span class="break-all font-semibold text-fg">{{ email }}</span> is verified. </template>
        <template v-else>Your email is verified. </template>
        We'll use it for account and payment emails only.
      </p>

      <h2 class="mt-7 text-sm font-bold uppercase tracking-wider text-muted">What to do next</h2>
      <ol class="mt-2 divide-y divide-line border-y border-line">
        <li v-for="(s, i) in nextSteps" :key="s.to">
          <NuxtLink :to="s.to" :external="s.external" :target="s.external ? '_blank' : undefined" :rel="s.external ? 'noopener' : undefined" class="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3.5 hover:bg-surface2 focus-visible:bg-surface2">
            <span class="w-5 shrink-0 text-center font-display text-lg font-extrabold text-muted tabular-nums">{{ i + 1 }}</span>
            <UiTelegramIcon v-if="s.icon === 'telegram'" :size="22" class="shrink-0 text-primary" />
            <UiIcon v-else :name="s.icon" :size="22" class="shrink-0 text-primary" />
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ s.title }}</span>
              <span class="block text-sm text-muted">{{ s.text }}</span>
            </span>
            <UiIcon name="chevronRight" :size="18" class="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </NuxtLink>
        </li>
      </ol>

      <div class="mt-6 flex flex-col gap-2 sm:flex-row">
        <UiButton to="/tips" size="lg" class="sm:flex-1">See today's tips</UiButton>
        <UiButton v-if="auth.isAuthenticated" to="/dashboard" variant="secondary" size="lg" class="sm:flex-1">Go to dashboard</UiButton>
        <UiButton v-else to="/auth/login?redirect=/dashboard" variant="secondary" size="lg" class="sm:flex-1">Sign in</UiButton>
      </div>
    </div>

    <!-- Bad / expired link, or no link at all -->
    <div v-else>
      <div class="flex items-center gap-4">
        <span
          class="grid size-14 shrink-0 place-items-center rounded-full"
          :class="state === 'error' ? 'bg-lost-soft text-lost' : 'bg-primary-soft text-primary'"
        >
          <UiIcon :name="state === 'error' ? 'mailWarning' : 'mail'" :size="28" />
        </span>
        <div class="min-w-0">
          <p class="text-xs font-bold uppercase tracking-wider" :class="state === 'error' ? 'text-lost' : 'text-primary'">
            {{ state === "error" ? (linkBad ? "Link not valid" : "Something went wrong") : "One more step" }}
          </p>
          <h1 class="font-display text-2xl font-extrabold leading-tight sm:text-3xl">
            {{ state === "error" ? (linkBad ? "This link didn't work" : "Couldn't confirm yet") : "Check your inbox" }}
          </h1>
        </div>
      </div>

      <template v-if="state === 'error'">
        <p class="mt-4 text-muted">{{ linkBad ? "This verification link has expired or has already been used." : "We couldn't check your link just now. Check your connection, then open the link from your email again." }}</p>
        <ul v-if="linkBad" class="mt-4 space-y-2 text-sm text-muted">
          <li class="flex gap-2"><UiIcon name="info" :size="16" class="mt-0.5 shrink-0" />Each link works once. If you've already verified, you're done: just sign in.</li>
          <li class="flex gap-2"><UiIcon name="clock" :size="16" class="mt-0.5 shrink-0" />Links expire after a while. Send a new one below and use the latest email.</li>
        </ul>
      </template>
      <template v-else>
        <p class="mt-4 text-muted">Open the link we emailed you to confirm your address. It can take a minute or two to arrive.</p>
        <p class="mt-2 text-sm text-muted">Not there? Look in Spam or Promotions, or send a new one.</p>
      </template>

      <div class="mt-6 flex flex-col gap-2">
        <UiButton v-if="auth.isAuthenticated" size="lg" block :loading="resending" @click="resend">
          <UiIcon name="send" :size="18" />Send a new link
        </UiButton>
        <UiButton v-else size="lg" block to="/auth/login?redirect=/auth/verify-email">Sign in to resend</UiButton>
        <UiButton :to="auth.isAuthenticated ? '/dashboard' : '/'" variant="secondary" size="lg" block>
          {{ auth.isAuthenticated ? "Go to dashboard" : "Back to home" }}
        </UiButton>
      </div>
      <p v-if="resent" role="status" class="mt-3 text-center text-sm text-muted">{{ resent }}</p>
    </div>
  </div>
</template>
