<script setup lang="ts">
import * as yup from "yup";
import { toast } from "@hoppscotch/vue-sonner";

definePageMeta({ layout: "auth", middleware: "guest" });
useGuestRedirect();
useSeoMeta({ title: "Create account", description: "Create a free Success Secrets Bet account to make predictions and climb the leaderboard.", robots: "noindex" });

const auth = useAuthStore();
const mode = ref<"email" | "phone">("email");
const form = reactive({ email: "", phoneNumber: "", password: "", confirm: "", age: false });

const schema = computed(() =>
  yup.object({
    email: mode.value === "email" ? yup.string().trim().required("Email is required").email("Enter a valid email") : yup.string(),
    phoneNumber: mode.value === "phone" ? yup.string().trim().required("Phone number is required").matches(/^0?[0-9\s-]{9,11}$/, "Enter your number without the country code, e.g. 24 123 4567") : yup.string(),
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
      mode.value === "email" ? { email: form.email.trim(), password: form.password } : { phoneNumber: "+233" + form.phoneNumber.replace(/[\s-]/g, "").replace(/^0/, ""), password: form.password },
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
      <div v-else>
        <label for="phone" class="label">Phone number<span class="text-lost" aria-hidden="true"> *</span></label>
        <div class="flex items-stretch overflow-hidden rounded-lg border border-line-strong bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40" :class="errors.phoneNumber ? 'border-lost' : ''">
          <span class="flex items-center border-r border-line bg-surface2 px-3 font-semibold tabular-nums text-muted" aria-hidden="true">+233</span>
          <input id="phone" v-model="form.phoneNumber" type="tel" inputmode="tel" autocomplete="tel-national" class="min-h-tap w-full bg-transparent px-3 text-base text-fg focus:outline-none" placeholder="24 123 4567" :aria-invalid="errors.phoneNumber ? 'true' : undefined" :aria-describedby="errors.phoneNumber ? 'phone-err' : undefined" required />
        </div>
        <p v-if="errors.phoneNumber" id="phone-err" class="error-message" role="alert">{{ errors.phoneNumber }}</p>
      </div>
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
