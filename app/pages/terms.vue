<script setup lang="ts">
useSeoMeta({ title: "Terms of use", description: "Terms of use for Success Secrets Bet, including age limits and no-guarantee disclaimer." });
const { licence } = useRuntimeConfig().public;
</script>
<template>
  <div class="container-page max-w-3xl py-8 prose-legal">
    <h1 class="text-3xl font-extrabold">Terms of use</h1>
    <p class="text-sm">Last updated 30 Dec 2026</p>
    <template v-if="licence"><h2>Licence</h2><p>{{ licence }}</p></template>
    <h2>1. Eligibility</h2><p>You must be at least 18 years old, or the legal gambling age in your country if higher, to use this service.</p>
    <h2>2. No guarantees</h2><p>Tips and predictions are opinions provided for information and entertainment. They are not financial advice and outcomes are never guaranteed. Past results do not predict future results. You are solely responsible for any bets you place.</p>
    <h2>3. VIP subscriptions</h2><p>VIP plans are billed through third-party payment providers. Access starts after payment is verified. You can turn off auto-renew at any time from your profile and keep access until the paid period ends.</p>
    <h2>4. Accounts</h2><p>Keep your credentials secure. We may suspend accounts that abuse the service, the leaderboard or payments.</p>
    <h2>5. Advertising and affiliate links</h2><p>Some links on this site go to bookmakers we partner with, such as on the Bookmakers page, under a tip ("Bet this tip at") and in the footer. They are marked "Sponsored" or "Ad". If you open an account or deposit through them, the bookmaker may pay us a commission, at no cost to you. Partnerships never change our tips, the order in which we publish them or their recorded results. Offers belong to the bookmaker, are for people aged 18 or over, and are subject to the bookmaker's own terms and to the law in your country. We are not responsible for a bookmaker's services.</p>
    <h2>6. Tipsters</h2><p>Members aged 18 or over can apply to post their own tips as tipsters. A tipster's tips are that tipster's own opinion, not advice or tips from Success Secrets Bet. Every tipster tip is recorded automatically when it is posted, locks 5 minutes before kickoff and is settled by Success Secrets Bet after the match; tipsters cannot settle their own tips. Like any tip, a tipster's tip can lose, and a tipster's past record does not predict future results. Tipsters must not promise results (for example "sure win", "guaranteed" or "fixed match"), must not post contact details or links, and must not use names that look like Success Secrets Bet or its staff. A tipster may post one tip per match, and one tip per team within 36 hours, whatever the spelling of the team names. After posting, the match, kickoff, market, pick and odds of a tip cannot change; changes to the reasoning are shown publicly with their time. A tip can be withdrawn only within 10 minutes of posting, and the number of withdrawn tips is shown on the tipster's profile. Success Secrets Bet may correct a tip's odds to the real market price, and the tip then says so. Changes to a tipster's name, bio or leagues are reviewed before they show. Tips posted after kick-off or for the wrong fixture are voided. We review applications and can reject an application, or suspend a tipster and hide their profile, if these terms are broken.</p>
    <h2>7. Contact</h2><p>Questions about these terms: use the contact details published on the site.</p>
  </div>
</template>
