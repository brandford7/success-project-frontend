<script setup lang="ts">
import type { PromoItem } from "~/utils/promotions";
// One quiet line under a tips list: "Bet these tips at [logo] 1xBet · code SSB [copy] · Get bonus", with the
// Sponsored / 18+ line beside it. Shown once per list (never per row). The view is counted on this line itself.
const props = defineProps<{ item: PromoItem; href: string }>();
const root = ref<HTMLElement | null>(null);
usePromoViews(root, () => [props.item]);
</script>
<template>
  <aside ref="root" aria-label="Sponsored: bet these tips" class="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-line py-1.5 text-sm">
    <span class="text-muted">Bet these tips at</span>
    <PromoPartnerLogo :item="item" :height="22" :max-width="96" class="shrink-0 max-w-full" />
    <span v-if="item.promoCode" class="inline-flex items-center gap-1"><span class="text-muted">code</span><PromoCopyCode :code="item.promoCode" :partner="item.name" /></span>
    <a :href="href" rel="sponsored nofollow noopener" target="_blank" class="inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`Get the ${item.name} bonus (sponsored, opens in a new tab)`">Get bonus<UiIcon name="externalLink" :size="14" /></a>
    <PromoMeta label="Sponsored" class="sm:ml-auto" />
  </aside>
</template>
