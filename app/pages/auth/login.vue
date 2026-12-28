<script setup lang="ts">
import * as yup from "yup";
import { toast } from "@hoppscotch/vue-sonner";

definePageMeta({ layout: "auth", middleware: "guest" });
useGuestRedirect();
useSeoMeta({ title: "Sign in", description: "Sign in to Success Secrets Bet to see your tips, predictions and rank.", robots: "noindex" });

const auth = useAuthStore();
const route = useRoute();
const form = reactive({ identifier: "", password: "" });
const schema = yup.object({
  identifier: yup.string().trim().required("Email or phone number is required"),
  password: yup.string().required("Password is required"),
});
const { errors, validate } = useYupForm(schema, form);
const formError = ref("");

async function submit() {
  formError.value = "";
  if (!(await validate())) return;
  try {
    await auth.login({ identifier: normalizeIdentifier(form.identifier), password: form.password });
    toast.success("Signed in");
    const r = typeof route.query.redirect === "string" && route.query.redirect.startsWith("/") ? route.query.redirect : auth.isAdmin || auth.user?.roles?.includes("admin") ? "/admin" : "/dashboard";
    await navigateTo(r);
  } catch (e: any) {
    formError.value = e?.response?.status === 403 ? "Too many failed attempts. Your account is temporarily locked, try again later." : auth.error || "Login failed";
  }
}
</script>

<template>
  <div>
    <h1 class="text-center text-2xl font-extrabold">Welcome back</h1>
    <p class="mt-1 text-center text-sm text-muted">Sign in to see your tips and rank.</p>
    <form class="mt-6 space-y-4" novalidate @submit.prevent="submit">
      <div v-if="formError" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ formError }}</div>
      <UiFormField v-model="form.identifier" label="Email or phone number" autocomplete="username" inputmode="email" hint="For a phone number, include the country code, e.g. +233 24 123 4567 or +91 98765 43210." :error="errors.identifier" required />
      <UiPasswordField v-model="form.password" label="Password" autocomplete="current-password" :error="errors.password" />
      <div class="text-right"><NuxtLink to="/auth/forgot-password" class="text-sm font-semibold text-primary underline-offset-2 hover:underline">Forgot password?</NuxtLink></div>
      <UiButton type="submit" block size="lg" :loading="auth.loading">Sign in</UiButton>
    </form>
    <p class="mt-5 text-center text-sm text-muted">New here? <NuxtLink to="/auth/register" class="font-semibold text-primary underline-offset-2 hover:underline">Create an account</NuxtLink></p>
  </div>
</template>
