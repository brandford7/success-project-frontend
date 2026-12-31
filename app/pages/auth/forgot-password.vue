<script setup lang="ts">
import * as yup from "yup";
definePageMeta({ layout: "auth", middleware: "guest" });
useGuestRedirect();
useSeoMeta({ title: "Forgot password", robots: "noindex" });

const { $api } = useNuxtApp();
const form = reactive({ email: "" });
const { errors, validate } = useYupForm(yup.object({ email: yup.string().trim().required("Email is required").email("Enter a valid email") }), form);
const loading = ref(false);
const message = ref("");
const failure = ref("");

async function submit() {
  failure.value = "";
  if (!(await validate())) return;
  loading.value = true;
  try {
    const { data } = await $api.post("/auth/forgot-password", { email: form.email.trim() });
    message.value = data.message;
  } catch (e) {
    failure.value = apiMessage(e, "Could not send the reset link. Try again later.");
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-center text-2xl font-extrabold">Reset your password</h1>
    <p class="mt-1 text-center text-sm text-muted">Enter your account email and we will send a reset link.</p>
    <div v-if="message" role="status" class="mt-5 rounded-lg bg-won-soft p-3 text-sm text-won">{{ message }}</div>
    <form v-else class="mt-5 space-y-4" novalidate @submit.prevent="submit">
      <div v-if="failure" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ failure }}</div>
      <UiFormField v-model="form.email" label="Email" type="email" autocomplete="email" inputmode="email" :error="errors.email" required />
      <UiButton type="submit" block size="lg" :loading="loading">Send reset link</UiButton>
    </form>
    <p class="mt-4 flex items-start gap-2 text-sm text-muted"><UiIcon name="info" :size="16" class="mt-0.5 shrink-0" /><span>Signed up with a phone number? Reset links go by email. Add an email so you can reset your password and get receipts: once you are signed in, go to <NuxtLink to="/profile#account" class="font-semibold text-primary hover:underline">your profile</NuxtLink>.</span></p>
    <p class="mt-5 text-center text-sm"><NuxtLink to="/auth/login" class="font-semibold text-primary hover:underline">Back to sign in</NuxtLink></p>
  </div>
</template>
