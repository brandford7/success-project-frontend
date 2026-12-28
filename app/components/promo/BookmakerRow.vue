<script setup lang="ts">
import type { PromoItem } from "~/utils/promotions";
// One bookmaker on /bookmakers. Phones: stacked lines (logo, offer, code, payments, full-width link). Wide: one row
// aligned to the column heads above the list; the field labels stay for screen readers.
const props = defineProps<{ item: PromoItem; href: string; eager?: boolean }>();
const root = ref<HTMLElement | null>(null);
usePromoViews(root, () => [props.item]);
</script>
<template>
  <li ref="root" class="bk-row">
    <h2 class="flex min-w-0 font-sans text-base font-semibold tracking-normal"><PromoPartnerLogo :item="item" :height="28" :max-width="120" :eager="eager" /></h2>
    <dl class="contents">
      <div class="min-w-0" :class="item.bonusHeadline || item.bonusTerms ? '' : 'hidden md:block'">
        <dt class="text-xs text-muted md:sr-only">Welcome offer</dt>
        <dd v-if="item.bonusHeadline" class="font-semibold">{{ item.bonusHeadline }}</dd>
        <dd v-if="item.bonusTerms" class="mt-0.5 text-xs text-muted">{{ item.bonusTerms }}</dd>
      </div>
      <div class="min-w-0" :class="item.promoCode ? '' : 'hidden md:block'">
        <dt class="text-xs text-muted md:sr-only">Promo code</dt>
        <dd v-if="item.promoCode"><PromoCopyCode :code="item.promoCode" :partner="item.name" /></dd>
        <dd v-else class="text-muted"><span aria-hidden="true">–</span><span class="sr-only">No code needed</span></dd>
      </div>
      <div class="min-w-0" :class="item.paymentMethods.length ? '' : 'hidden md:block'">
        <dt class="text-xs text-muted md:sr-only">Payment methods</dt>
        <dd v-if="item.paymentMethods.length" class="text-sm">{{ item.paymentMethods.join(", ") }}</dd>
        <dd v-else class="text-muted"><span aria-hidden="true">–</span><span class="sr-only">Not listed</span></dd>
      </div>
    </dl>
    <a :href="href" rel="sponsored nofollow noopener" target="_blank" class="btn btn-primary whitespace-nowrap" :aria-label="`Claim the ${item.name} bonus (sponsored, opens in a new tab)`">Claim bonus<UiIcon name="externalLink" :size="16" /></a>
  </li>
</template>
<style scoped>
.bk-row { display: grid; gap: 0.5rem; padding: 1rem 0; }
@media (min-width: 768px) {
  .bk-row { grid-template-columns: var(--bk-cols); align-items: center; gap: 1rem; }
}
</style>
