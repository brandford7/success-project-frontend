<script setup lang="ts">
useSeoMeta({ title: "Responsible gambling", description: "Tips for staying in control of your betting, and where to get free help." });
const { helpline } = useRuntimeConfig().public;
</script>
<template>
  <div class="container-page max-w-3xl py-8 prose-legal">
    <h1 class="text-3xl font-extrabold">Responsible gambling</h1>
    <p class="text-sm">Last updated 28 Dec 2026</p>
    <p>Betting should be entertainment, never a way to make money or solve financial problems. Our tips are opinions and can lose.</p>
    <ul>
      <li>You must be 18 or older.</li>
      <li>Only stake money you can afford to lose. Set a budget and a time limit before you start.</li>
      <li>Never chase losses and never bet while upset or under the influence.</li>
      <li>Take regular breaks and track how much you spend.</li>
    </ul>
    <p>If gambling is affecting you or someone you know, contact a free, confidential support service in your country, or ask your bookmaker to set deposit limits or self-exclude.</p>
    <h2>About the bookmaker offers on this site</h2>
    <p>We show offers from partner bookmakers, marked "Sponsored" or "Ad", and we are paid when people sign up through them. A bonus is never free money: read the wagering rules and minimum deposit before you accept one, and never deposit more to unlock a bonus than you planned to spend. VIP members see fewer offers.</p>
    <h2>Where to get help</h2>
    <p>Help is free and confidential, and it is never too early to ask. Talk to someone you trust, or speak to a doctor, counsellor or local health service about how gambling is affecting you.</p>
    <p v-if="helpline"><strong>Helpline:</strong> {{ helpline }}</p>
    <h3 class="mt-6 font-sans text-base font-bold tracking-normal">Anywhere in the world</h3>
    <ul>
      <li><a href="https://www.gamblingtherapy.org" rel="noopener" target="_blank" class="font-semibold text-primary underline">Gambling Therapy</a>: free online support in many languages, with live chat, forums and support groups, run by the charity Gordon Moody.</li>
      <li><a href="https://www.gamblersanonymous.org" rel="noopener" target="_blank" class="font-semibold text-primary underline">Gamblers Anonymous</a>: free self-help meetings in many countries, in person and online.</li>
    </ul>
    <h3 class="mt-6 font-sans text-base font-bold tracking-normal">By region</h3>
    <ul>
      <li><strong>United Kingdom:</strong> <a href="https://www.gamcare.org.uk" rel="noopener" target="_blank" class="font-semibold text-primary underline">GamCare</a> runs the free National Gambling Helpline, and the <a href="https://www.nhs.uk/live-well/addiction-support/gambling-addiction/" rel="noopener" target="_blank" class="font-semibold text-primary underline">NHS</a> offers specialist gambling treatment.</li>
      <li><strong>India:</strong> Tele-MANAS, the Government of India's free mental health helpline, can talk you through gambling problems.</li>
      <li><strong>Africa, Pakistan, Bangladesh and elsewhere:</strong> contact a local health service, clinic or counsellor, or use Gambling Therapy above, which is free from any country.</li>
    </ul>
    <p>Most bookmakers also let you set deposit limits, take a break or self-exclude from your account settings.</p>
  </div>
</template>
