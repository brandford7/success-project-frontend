<script setup lang="ts">
definePageMeta({ layout: "auth" });
useSeoMeta({ title: "You are offline", robots: "noindex" });
</script>

<template>
  <div class="text-center">
    <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-surface2 text-muted"><UiIcon name="wifiOff" :size="28" /></span>
    <h1 class="mt-3 text-2xl font-extrabold">You are offline</h1>
    <p class="mt-2 text-sm text-muted">We cannot reach the server right now. Tips, predictions and your account need a connection, so nothing is shown from memory.</p>
    <a href="/" class="btn btn-primary mt-5">Try again</a>
  </div>
</template>
