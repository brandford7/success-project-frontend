<script setup lang="ts">
useSeoMeta({ title: "Terms of use", description: "Terms of use for Success Secrets Bet, including age limits and no-guarantee disclaimer." });
const { licence } = useRuntimeConfig().public;
</script>
<template>
  <div class="container-page max-w-3xl py-8 prose-legal">
    <h1 class="text-3xl font-extrabold">Terms of use</h1>
    <p class="text-sm">Last updated 24 Dec 2026</p>
    <template v-if="licence"><h2>Licence</h2><p>{{ licence }}</p></template>
    <h2>1. Eligibility</h2><p>You must be at least 18 years old, or the legal gambling age in your country if higher, to use this service.</p>
    <h2>2. No guarantees</h2><p>Tips and predictions are opinions provided for information and entertainment. They are not financial advice and outcomes are never guaranteed. Past results do not predict future results. You are solely responsible for any bets you place.</p>
    <h2>3. VIP subscriptions</h2><p>VIP plans are billed through third-party payment providers. Access starts after payment is verified. You can turn off auto-renew at any time from your profile and keep access until the paid period ends.</p>
    <h2>4. Accounts</h2><p>Keep your credentials secure. We may suspend accounts that abuse the service, the leaderboard or payments.</p>
    <h2>5. Contact</h2><p>Questions about these terms: use the contact details published on the site.</p>
  </div>
</template>
