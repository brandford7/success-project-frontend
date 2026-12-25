<script setup lang="ts">
const props = defineProps<{ error: { statusCode: number; statusMessage?: string; message?: string } }>();
const is404 = computed(() => props.error.statusCode === 404);
useHead({ title: is404.value ? "Page not found" : "Something went wrong", meta: [{ name: "robots", content: "noindex" }] });
const goHome = () => clearError({ redirect: "/" });
</script>

<template>
  <NuxtLayout name="auth">
    <div class="text-center">
      <p class="font-display text-6xl text-primary">{{ error.statusCode }}</p>
      <h1 class="mt-2 text-2xl font-extrabold">{{ is404 ? "Offside: page not found" : error.statusCode >= 500 ? "The service did not answer" : "That request did not work" }}</h1>
      <p class="mt-2 text-sm text-muted">{{ is404 ? "The page you are looking for does not exist or has moved." : `Error ${error.statusCode}. Your session and predictions are safe; try again in a moment.` }}</p>
      <div class="mt-5 flex justify-center gap-2">
        <button type="button" class="btn btn-primary" @click="goHome">Back to home</button>
        <NuxtLink to="/tips" class="btn btn-secondary" @click="clearError()">Browse tips</NuxtLink>
      </div>
    </div>
  </NuxtLayout>
</template>
