<script setup lang="ts">
definePageMeta({ layout: "auth" });
useSeoMeta({ title: "Verify email", robots: "noindex" });

const route = useRoute();
const auth = useAuthStore();
const api = useApiServices();
const token = computed(() => (typeof route.query.token === "string" ? route.query.token : ""));
const state = ref<"loading" | "ok" | "error" | "missing">(token.value ? "loading" : "missing");
const message = ref("");
const resending = ref(false);
const resent = ref("");

onMounted(async () => {
  if (!token.value) return;
  try {
    const r = await api.auth.verifyEmail(token.value);
    message.value = r.message;
    state.value = "ok";
    auth.hydrate();
    if (auth.isAuthenticated) auth.fetchUser();
  } catch (e) {
    message.value = apiMessage(e, "This verification link is invalid or has expired.");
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
</script>

<template>
  <div class="text-center">
    <h1 class="text-2xl font-extrabold">Email verification</h1>
    <div aria-live="polite" class="mt-5">
      <p v-if="state === 'loading'" class="text-muted">Verifying your email…</p>
      <div v-else-if="state === 'ok'" class="rounded-lg bg-won-soft p-4 text-won"><UiIcon name="check" :size="24" class="mx-auto mb-1" />{{ message }}</div>
      <div v-else class="rounded-lg bg-lost-soft p-4 text-lost">{{ state === "missing" ? "This page needs a verification link from your email." : message }}</div>
    </div>
    <div v-if="state === 'error' || state === 'missing'" class="mt-5 space-y-2">
      <UiButton v-if="auth.isAuthenticated" variant="secondary" :loading="resending" @click="resend">Send a new verification email</UiButton>
      <UiButton v-else variant="secondary" to="/auth/login?redirect=/auth/verify-email">Sign in to resend</UiButton>
      <p v-if="resent" role="status" class="text-sm text-muted">{{ resent }}</p>
    </div>
    <UiButton class="mt-5" to="/dashboard">Continue</UiButton>
  </div>
</template>
