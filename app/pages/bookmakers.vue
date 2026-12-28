<script setup lang="ts">
// Partner bookmakers compared: SSR'd (cached 60 s per visitor country, see nuxt.config routeRules), disclosure first,
// then one row per partner in the admin's order. Offers, codes and logos all come from the admin (no placeholders).
const promo = usePromotions("bookmakers", { server: true });
const items = promo.items;
useSeoMeta({
  title: "Bookmakers: welcome bonuses and promo codes",
  description: "Compare our partner bookmakers: welcome offers, promo codes and payment methods such as cards and mobile money. 18+, T&Cs apply.",
  ogTitle: "Bookmakers: welcome bonuses and promo codes | Success Secrets Bet",
  ogDescription: "Welcome offers, promo codes and payment methods from our partner bookmakers. 18+, T&Cs apply.",
});
</script>

<template>
  <div class="container-page max-w-5xl py-6 sm:py-8">
    <h1 class="text-4xl sm:text-5xl">Bookmakers</h1>
    <p class="mt-3 max-w-[65ch] text-muted">
      <strong class="font-semibold text-fg">Advertising disclosure:</strong> these are our partners. Success Secrets Bet is paid when you open an account
      or deposit through the links on this page. Payments never change our tips or their results, which stay on the public record.
      Offers are set by each bookmaker, are for new customers aged 18 or over, and can change: read the bookmaker's terms before you sign up.
    </p>
    <PromoMeta label="Sponsored" class="mt-1" />

    <template v-if="items.length">
      <div class="bk-head mt-4 hidden border-b border-line pb-2 text-xs font-semibold text-muted md:grid" aria-hidden="true">
        <span>Bookmaker</span><span>Welcome offer</span><span>Promo code</span><span>Payment methods</span><span />
      </div>
      <ol class="bk-list mt-4 divide-y divide-line border-y border-line md:mt-0 md:border-t-0">
        <PromoBookmakerRow v-for="(it, i) in items" :key="it.id" :item="it" :href="promo.href(it)" :eager="i < 3" />
      </ol>
    </template>
    <p v-else class="mt-6 border-y border-line py-4 text-muted">There are no partner offers for your country at the moment.</p>

    <section class="mt-10 max-w-[65ch]" aria-labelledby="safe-h">
      <h2 id="safe-h" class="text-2xl">Bet with a limit</h2>
      <p class="mt-2 text-muted">Decide your budget before you deposit and never chase losses. Most bookmakers let you set deposit limits or take a break from your account settings.</p>
      <NuxtLink to="/responsible-gambling" class="mt-1 inline-flex min-h-tap items-center gap-1.5 text-sm font-semibold text-primary underline-offset-2 hover:underline">Responsible gambling<UiIcon name="chevronRight" :size="14" /></NuxtLink>
    </section>
  </div>
</template>

<style scoped>
.bk-head, .bk-list { --bk-cols: minmax(0, 14rem) minmax(0, 1.5fr) minmax(0, 11rem) minmax(0, 1fr) 9.5rem; }
.bk-head { grid-template-columns: var(--bk-cols); gap: 1rem; }
</style>
