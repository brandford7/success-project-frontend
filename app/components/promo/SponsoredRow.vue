<script setup lang="ts">
import type { PromoItem } from "~/utils/promotions";
// The one sponsored row a long fixture list may carry (admin switch, never for VIPs). Same grid as a fixture row:
// the label where the kickoff time sits, the logo and offer where the teams sit, the code and link on the right.
const props = defineProps<{ item: PromoItem; href: string }>();
const root = ref<HTMLElement | null>(null);
usePromoViews(root, () => [props.item]);
</script>
<template>
  <aside ref="root" class="fx-row" aria-label="Sponsored">
    <div class="fx-time"><span class="block pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Ad<span class="sr-only">, sponsored</span></span></div>
    <div class="fx-teams min-w-0">
      <PromoPartnerLogo :item="item" :height="24" :max-width="100" class="max-w-full" />
      <p v-if="item.bonusHeadline" class="mt-0.5 text-sm text-fg">{{ item.bonusHeadline }}</p>
      <PromoMeta label="Ad" :label-shown="false" />
    </div>
    <div class="fx-side">
      <PromoCopyCode v-if="item.promoCode" :code="item.promoCode" :partner="item.name" />
      <a :href="href" rel="sponsored nofollow noopener" target="_blank" class="fx-predict whitespace-nowrap" :aria-label="`Claim the ${item.name} offer (sponsored, opens in a new tab)`">Claim<UiIcon name="externalLink" :size="14" /></a>
    </div>
  </aside>
</template>
