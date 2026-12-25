<script setup lang="ts">
import * as yup from "yup";
definePageMeta({ layout: "auth" });
useSeoMeta({ title: "Choose a new password", robots: "noindex" });

const { $api } = useNuxtApp();
const route = useRoute();
const token = computed(() => (typeof route.query.token === "string" ? route.query.token : ""));
const form = reactive({ password: "", confirm: "" });
const { errors, validate } = useYupForm(
  yup.object({ password: passwordRule(yup), confirm: yup.string().oneOf([yup.ref("password")], "Passwords do not match") }),
  form,
);
const loading = ref(false);
const done = ref("");
const failure = ref("");

async function submit() {
  failure.value = "";
  if (!(await validate())) return;
  loading.value = true;
  try {
    const { data } = await $api.post("/auth/reset-password", { token: token.value, newPassword: form.password });
    done.value = data.message;
    setTimeout(() => navigateTo("/auth/login"), 2500);
  } catch (e) {
    failure.value = apiMessage(e, "This reset link is invalid or has expired. Request a new one.");
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-center text-2xl font-extrabold">Choose a new password</h1>
    <div v-if="!token" role="alert" class="mt-5 rounded-lg bg-lost-soft p-3 text-sm text-lost">Missing reset token. <NuxtLink to="/auth/forgot-password" class="underline">Request a new link</NuxtLink>.</div>
    <div v-else-if="done" role="status" class="mt-5 rounded-lg bg-won-soft p-3 text-sm text-won">{{ done }} Redirecting to sign in…</div>
    <form v-else class="mt-5 space-y-4" novalidate @submit.prevent="submit">
      <div v-if="failure" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ failure }}</div>
      <UiPasswordField v-model="form.password" label="New password" autocomplete="new-password" strength :error="errors.password" />
      <UiPasswordField v-model="form.confirm" label="Confirm new password" autocomplete="new-password" :error="errors.confirm" />
      <UiButton type="submit" block size="lg" :loading="loading">Update password</UiButton>
    </form>
  </div>
</template>
