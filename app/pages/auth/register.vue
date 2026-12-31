<script setup lang="ts">
import * as yup from "yup";
import { toast } from "@hoppscotch/vue-sonner";

definePageMeta({ layout: "auth", middleware: "guest" });
useGuestRedirect();
useSeoMeta({ title: "Create account", description: "Create a free Success Secrets Bet account to make predictions and climb the leaderboard.", robots: "noindex" });

const auth = useAuthStore();
const mode = ref<"email" | "phone">("email");
const form = reactive({ email: "", phoneNumber: "", dial: "+233", password: "", confirm: "", age: false });
// any country: pick the code (UiPhoneInput pre-selects it from this device's time zone) or type a full +<code> number
const phoneE164 = computed(() => buildE164(form.dial, form.phoneNumber));

const schema = computed(() =>
  yup.object({
    email: mode.value === "email" ? yup.string().trim().required("Email is required").email("Enter a valid email") : yup.string(),
    phoneNumber: mode.value === "phone" ? yup.string().trim().required("Phone number is required").test("e164", "Check the number and the country code, e.g. +91 98765 43210 or +254 712 345 678", () => !!phoneE164.value) : yup.string(),
    password: passwordRule(yup),
    confirm: yup.string().oneOf([yup.ref("password")], "Passwords do not match"),
    age: yup.boolean().oneOf([true], "You must confirm you are 18 or older"),
  }),
);
const formError = ref("");
const errors = reactive<Record<string, string>>({});

async function submit() {
  formError.value = "";
  Object.keys(errors).forEach((k) => delete errors[k]);
  try {
    await schema.value.validate(form, { abortEarly: false });
  } catch (e: any) {
    for (const err of e.inner ?? []) if (err.path && !errors[err.path]) errors[err.path] = err.message;
    return;
  }
  try {
    // strict backend DTO: send only email OR phoneNumber, plus password
    await auth.register(
      mode.value === "email" ? { email: form.email.trim(), password: form.password } : { phoneNumber: phoneE164.value!, password: form.password },
    );
    toast.success("Account created");
    await navigateTo(mode.value === "email" ? "/profile?verify=1" : "/dashboard");
  } catch {
    formError.value = auth.error || "Registration failed";
  }
}
</script>

<template>
  <div>
    <h1 class="text-center text-2xl font-extrabold">Create your account</h1>
    <p class="mt-1 text-center text-sm text-muted">Free to join. Make predictions, earn XP, climb the ranks.</p>
    <div class="seg-group mt-5 grid-cols-2" role="radiogroup" aria-label="Sign up with">
      <button type="button" role="radio" class="seg" :aria-checked="mode === 'email'" @click="mode = 'email'">Email</button>
      <button type="button" role="radio" class="seg" :aria-checked="mode === 'phone'" @click="mode = 'phone'">Phone</button>
    </div>
    <form class="mt-4 space-y-4" novalidate @submit.prevent="submit">
      <div v-if="formError" role="alert" class="rounded-lg bg-lost-soft p-3 text-sm text-lost">{{ formError }}</div>
      <UiFormField v-if="mode === 'email'" v-model="form.email" label="Email" type="email" autocomplete="email" inputmode="email" :error="errors.email" required />
      <UiPhoneInput v-else v-model="form.phoneNumber" v-model:dial="form.dial" required :error="errors.phoneNumber" />
      <UiPasswordField v-model="form.password" required label="Password" autocomplete="new-password" strength hint="8-72 characters with upper and lower case plus a number or symbol." :error="errors.password" />
      <UiPasswordField v-model="form.confirm" required label="Confirm password" autocomplete="new-password" :error="errors.confirm" />
      <div>
        <label class="flex min-h-tap items-start gap-3 text-sm"><input v-model="form.age" type="checkbox" class="mt-1 h-5 w-5" :aria-invalid="errors.age ? 'true' : undefined" /><span>I am 18 or older and accept the <NuxtLink to="/terms" class="underline">Terms</NuxtLink> and <NuxtLink to="/privacy" class="underline">Privacy Policy</NuxtLink>.</span></label>
        <p v-if="errors.age" class="error-message" role="alert">{{ errors.age }}</p>
      </div>
      <UiButton type="submit" block size="lg" :loading="auth.loading">Create account</UiButton>
    </form>
    <p class="mt-5 text-center text-sm text-muted">Already registered? <NuxtLink to="/auth/login" class="font-semibold text-primary underline-offset-2 hover:underline">Sign in</NuxtLink></p>
  </div>
</template>
