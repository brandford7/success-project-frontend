<script setup lang="ts">
const year = new Date().getFullYear();
const { helpline, licence } = useRuntimeConfig().public;
const links = [
  { to: "/tips", label: "Tips" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/vip/pricing", label: "VIP plans" },
  { to: "/terms", label: "Terms of use" },
  { to: "/privacy", label: "Privacy policy" },
  { to: "/responsible-gambling", label: "Responsible gambling" },
];
</script>
<template>
  <footer class="border-t border-line bg-surface pb-20 md:pb-0">
    <div class="container-page grid gap-8 py-8 text-sm md:grid-cols-[1.2fr_1fr_1.3fr]">
      <div>
        <p class="flex items-center gap-2 font-display text-base font-extrabold"><UiBrandMark :size="32" />Success Secrets Bet <span class="badge-18 text-muted">18+</span></p>
      </div>
      <nav aria-label="Footer">
        <ul class="grid grid-cols-2 gap-x-4">
          <li v-for="l in links" :key="l.to"><NuxtLink :to="l.to" class="inline-flex min-h-[40px] items-center whitespace-nowrap underline-offset-2 hover:underline">{{ l.label }}</NuxtLink></li>
        </ul>
      </nav>
      <div class="rounded-lg border border-line bg-surface2 p-4 text-muted">
        <p><strong class="text-fg">18+ only.</strong> Tips can lose. Stake only what you can afford.</p>
        <p v-if="helpline" class="mt-2">Help: {{ helpline }}</p>
        <p v-else class="mt-2"><NuxtLink to="/responsible-gambling" class="underline underline-offset-2">Staying in control</NuxtLink></p>
        <p v-if="licence" class="mt-2">Licence: {{ licence }}</p>
      </div>
    </div>
    <p class="border-t border-line py-3 text-center text-xs text-muted">&copy; {{ year }} Success Secrets Bet</p>
  </footer>
</template>
