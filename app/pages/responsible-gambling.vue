<script setup lang="ts">
useSeoMeta({ title: "Responsible gambling", description: "Tips for staying in control of your betting, and where to get free help." });
const { helpline } = useRuntimeConfig().public;
</script>
<template>
  <div class="container-page max-w-3xl py-8 prose-legal">
    <h1 class="text-3xl font-extrabold">Responsible gambling</h1>
    <p class="text-sm">Last updated 24 Dec 2026</p>
    <p>Betting should be entertainment, never a way to make money or solve financial problems. Our tips are opinions and can lose.</p>
    <ul>
      <li>You must be 18 or older.</li>
      <li>Only stake money you can afford to lose. Set a budget and a time limit before you start.</li>
      <li>Never chase losses and never bet while upset or under the influence.</li>
      <li>Take regular breaks and track how much you spend.</li>
    </ul>
    <p>If gambling is affecting you or someone you know, contact a free, confidential support service in your country, or ask your bookmaker to set deposit limits or self-exclude.</p>
    <template v-if="helpline">
      <h2>Where to get help in Ghana</h2>
      <p>{{ helpline }}</p>
    </template>
    <template v-else>
      <h2>Getting help</h2>
      <p>Talk to someone you trust, or speak to a doctor or counsellor about how gambling is affecting you. Help is confidential and it is never too early to ask.</p>
    </template>
  </div>
</template>
