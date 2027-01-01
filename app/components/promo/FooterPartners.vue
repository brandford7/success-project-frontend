<script setup lang="ts">
// "Our partners" in the footer: a row of logos, greyscale until hovered or focused. They link to the /bookmakers
// comparison (not straight to the bookmaker): the footer is there for trust, the offers are compared on that page.
const promo = usePromotions("footer");
const items = promo.items;
const root = ref<HTMLElement | null>(null);
usePromoViews(root, items);
</script>
<template>
  <section v-if="items.length" ref="root" aria-labelledby="partners-h" class="border-t border-line">
    <div class="container-page py-4">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="partners-h" class="font-sans text-sm font-semibold tracking-normal">Our partners</h2>
        <NuxtLink to="/bookmakers" class="inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary underline-offset-2 hover:underline">Compare bookmakers<UiIcon name="chevronRight" :size="14" /></NuxtLink>
      </div>
      <ul class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <li v-for="it in items" :key="it.id">
          <NuxtLink to="/bookmakers" class="partner-logo inline-flex min-h-tap items-center rounded-md" :aria-label="`${it.name}: compare on our bookmakers page`">
            <PromoPartnerLogo :item="it" :height="24" :max-width="112" decorative name-class="text-sm" />
          </NuxtLink>
        </li>
      </ul>
      <PromoMeta label="Sponsored" />
    </div>
  </section>
</template>
<style scoped>
.partner-logo { filter: grayscale(1); opacity: 0.75; transition: filter 150ms, opacity 150ms; }
.partner-logo:hover, .partner-logo:focus-visible { filter: none; opacity: 1; }
</style>
