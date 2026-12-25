<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Welcome to VIP", robots: "noindex" });
const auth = useAuthStore();
onMounted(() => auth.fetchUser());
</script>

<template>
  <div class="container-page max-w-lg py-16 text-center">
    <span class="vip-scope mx-auto grid h-20 w-20 place-items-center rounded-full"><UiIcon name="crown" :size="40" class="text-gold" /></span>
    <h1 class="mt-4 text-3xl font-extrabold">You are VIP</h1>
    <p class="mt-2 text-muted">Premium tips are now unlocked<span v-if="auth.user?.vipExpiresAt"> until {{ formatDate(auth.user.vipExpiresAt) }}</span>.</p>
    <div class="mt-6 flex flex-wrap justify-center gap-2"><UiButton to="/tips/vip">View VIP tips</UiButton><UiButton to="/profile" variant="secondary">Manage subscription</UiButton></div>
  </div>
</template>
