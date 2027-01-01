<script setup lang="ts">
// "Bet this tip at ..." under the pick on the tip page: one line per partner (up to 3). The partners are fetched
// during SSR; the line itself renders after mount, once "now" is known.
// Rows and hairlines only; the logo, the code with a copy button and the join link. Nothing renders without partners.
// Under it, when one of today's booking codes holds this tip: "Load this tip on 1xBet · code ABC123 [copy] · Open 1xBet"
// (client-loaded; VIP codes only for VIP members).
// The odds on the tip are ours, as posted: nothing here calls them a bookmaker's odds.
import { isBeforeKickoff } from "~/utils/promotions";
import { BOOKING_NOTE, joinLabel } from "~/utils/booking";
// Only before kickoff: once the match has started (the fixture rows say "Live") or is settled, the line goes away.
// `now` follows the fixture rows: null until mounted (so SSR and cached pages never show a stale line), then once a minute.
const props = withDefaults(defineProps<{ tipId: string; kickoffTime: string; status?: string }>(), { status: "pending" });
const promo = usePromotions("tip_line", { tipId: () => props.tipId, server: true });
const items = promo.items;
const booking = useBookingSlips("tip", { tipId: () => props.tipId });
const loads = computed(() => booking.slips.value.flatMap((s) => s.codes.map((c) => ({ slip: s, c }))));
const root = ref<HTMLElement | null>(null);
const now = ref<number | null>(null);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { now.value = Date.now(); timer = setInterval(() => (now.value = Date.now()), 60_000); });
onBeforeUnmount(() => clearInterval(timer));
const open = computed(() => isBeforeKickoff({ status: props.status, kickoffTime: props.kickoffTime }, now.value));
usePromoViews(root, () => (open.value ? items.value : []));
</script>
<template>
  <section v-if="open && items.length" ref="root" aria-label="Sponsored: bet this tip" class="border-t border-line px-4 py-3 sm:px-6">
    <p class="text-xs font-semibold text-muted">Bet this tip at</p>
    <ul class="divide-y divide-line">
      <li v-for="it in items" :key="it.id" class="grid gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div class="min-w-0">
          <PromoPartnerLogo :item="it" :height="24" :max-width="120" />
          <p v-if="it.bonusHeadline" class="mt-0.5 text-sm text-fg">{{ it.bonusHeadline }}</p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-x-3">
          <PromoCopyCode v-if="it.promoCode" :code="it.promoCode" :partner="it.name" />
          <a :href="promo.href(it)" rel="sponsored nofollow noopener" target="_blank" class="inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`${joinLabel(it)} (sponsored, opens in a new tab)`">{{ joinLabel(it) }}<UiIcon name="externalLink" :size="14" /></a>
        </div>
      </li>
    </ul>
    <PromoRewardLine />
    <PromoMeta label="Sponsored" />
  </section>
  <section v-if="open && loads.length" aria-label="Sponsored: load this tip with a booking code" class="border-t border-line px-4 py-3 sm:px-6">
    <ul class="divide-y divide-line">
      <li v-for="{ slip, c } in loads" :key="c.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
        <span class="inline-flex min-w-0 items-center gap-1.5 text-sm">
          <UiIcon name="ticket" :size="16" class="text-muted" />
          <span>Load this tip on <span class="font-semibold">{{ c.partner.name }}</span><template v-if="slip.tips.length > 1">, in a slip of {{ slip.tips.length }} tips</template></span>
        </span>
        <PromoCopyCode :code="c.code" :partner="c.partner.name" kind="booking" />
        <a v-if="booking.href(c)" :href="booking.href(c)" rel="sponsored nofollow noopener" target="_blank" class="ml-auto inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`Open ${c.partner.name} to load the slip (sponsored, opens in a new tab)`">Open {{ c.partner.name }}<UiIcon name="externalLink" :size="14" /></a>
      </li>
    </ul>
    <p class="text-xs text-muted">{{ BOOKING_NOTE }}</p>
    <PromoMeta label="Sponsored" />
  </section>
</template>
