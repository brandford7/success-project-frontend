<script setup lang="ts">
// One quiet offer line closed by a hairline (the page supplies the line above) on the home page and the dashboard: "Offer · [logo] · headline · Claim".
// Client-loaded after hydration; never requested or shown for VIPs; renders nothing without a partner.
// The reward line ("Sign up with our code, get 7 days VIP free") gives the concrete reason to join through us.
const props = defineProps<{ placement: "home" | "dashboard" }>();
const promo = usePromotions(props.placement);
const item = computed(() => promo.items.value[0] ?? null);
const root = ref<HTMLElement | null>(null);
usePromoViews(root, promo.items);
</script>
<template>
  <aside v-if="item" ref="root" aria-label="Advertisement" class="border-b border-line py-2">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-xs font-semibold uppercase tracking-wide text-muted">Offer</span>
      <PromoPartnerLogo :item="item" :height="24" :max-width="120" class="shrink-0 max-w-full" />
      <span v-if="item.bonusHeadline" class="min-w-0 flex-1 basis-full text-sm text-fg sm:basis-40">{{ item.bonusHeadline }}</span>
      <span v-else class="flex-1" />
      <PromoCopyCode v-if="item.promoCode" :code="item.promoCode" :partner="item.name" />
      <a :href="promo.href(item)" rel="sponsored nofollow noopener" target="_blank" class="inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`Claim the ${item.name} offer (advertisement, opens in a new tab)`">Claim<UiIcon name="externalLink" :size="14" /></a>
    </div>
    <p v-if="item.bonusTerms" class="text-xs text-muted">{{ item.bonusTerms }}</p>
    <PromoRewardLine />
    <PromoMeta label="Ad" />
  </aside>
</template>
