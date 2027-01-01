<script setup lang="ts">
// "Sign up with our code, get 7 days VIP free": the concrete reason to open an account through our links, on every
// offer unit. A plain internal link to /bookmakers/reward, where the rules and the claim form are.
import { REWARD_LINE, REWARD_PATH } from "~/utils/booking";
</script>
<template>
  <NuxtLink :to="REWARD_PATH" class="inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-fg underline-offset-2 hover:text-primary hover:underline">
    <UiIcon name="gift" :size="16" class="text-gold" />{{ REWARD_LINE }}<UiIcon name="chevronRight" :size="14" class="text-muted" />
  </NuxtLink>
</template>
