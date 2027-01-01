<script setup lang="ts">
// "Today's slip": a bookmaker booking code that loads our tips into the bet slip. Rows and hairlines like the offer
// strip: the tips it holds, the total of our posted odds, one code per bookmaker with a copy button and a tracked
// "Open" link (/go/<slug>?p=booking), three short steps, and the honest note. Client-loaded; renders the `fallback`
// slot (the usual single offer) once the answer is known and there is no code, and nothing while loading.
import { BOOKING_NOTE, BOOKING_STEPS, oddsText, type BookingPlacement } from "~/utils/booking";
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ placement: Exclude<BookingPlacement, "tip">; max?: number; headingLevel?: 2 | 3 }>(), { max: 1, headingLevel: 2 });
const b = useBookingSlips(props.placement);
const shown = computed(() => b.slips.value.slice(0, props.max));
const settled = computed(() => b.status.value === "success" || b.status.value === "error");
const uid = useId();
</script>
<template>
  <div v-if="shown.length" v-bind="$attrs">
    <section v-for="(slip, si) in shown" :key="slip.key" :aria-labelledby="`${uid}-${si}`" class="border-b border-line py-3">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <component :is="`h${headingLevel}`" :id="`${uid}-${si}`" class="flex min-w-0 items-center gap-2 font-sans text-base font-semibold tracking-normal">
          <UiIcon name="ticket" :size="18" class="text-muted" />
          <span class="text-xs font-semibold uppercase tracking-wide text-muted">{{ slip.isVip ? "VIP slip" : "Today's slip" }}</span>
          <span class="min-w-0 break-words">{{ slip.label }}</span>
        </component>
        <p v-if="slip.totalOdds" class="text-sm text-muted">Total odds when posted <span class="font-semibold tabular-nums text-fg">{{ oddsText(slip.totalOdds) }}</span></p>
      </div>
      <ol class="mt-1 divide-y divide-line text-sm" :aria-label="`Tips in ${slip.label}`">
        <li v-for="t in slip.tips" :key="t.id" class="flex flex-wrap items-baseline gap-x-2 py-1.5">
          <UiLocalTime :value="t.kickoffTime" format="time" class="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted" />
          <NuxtLink :to="tipPath(t)" class="min-w-0 flex-1 font-semibold underline-offset-2 hover:underline">{{ t.match }}</NuxtLink>
          <span class="text-fg">{{ formatPick(t.pick) }}</span>
          <span class="tabular-nums text-muted">{{ oddsText(t.odds) }}</span>
        </li>
      </ol>
      <ul class="mt-1 divide-y divide-line border-t border-line" :aria-label="`Booking codes for ${slip.label}`">
        <!-- phones: bookmaker on its own line, then code, Copy and a short "Open" on one line; wider: all on one line -->
        <li v-for="c in slip.codes" :key="c.id" class="flex flex-wrap items-center gap-x-3 py-1.5">
          <PromoPartnerLogo :item="c.partner" :height="24" :max-width="110" class="basis-full sm:min-w-[7rem] sm:basis-auto" />
          <PromoCopyCode :code="c.code" :partner="c.partner.name" kind="booking" />
          <a v-if="b.href(c)" :href="b.href(c)" rel="sponsored nofollow noopener" target="_blank" class="ml-auto inline-flex min-h-tap items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary underline-offset-2 hover:underline" :aria-label="`Open ${c.partner.name} to load the slip (sponsored, opens in a new tab)`"><span class="sm:hidden">Open</span><span class="hidden sm:inline">Open {{ c.partner.name }}</span><UiIcon name="externalLink" :size="14" /></a>
        </li>
      </ul>
      <details class="group text-sm">
        <summary class="inline-flex min-h-tap cursor-pointer list-none items-center gap-1 font-semibold text-primary"><UiIcon name="chevronDown" :size="16" class="transition-transform group-open:rotate-180" />How to use a booking code</summary>
        <ol class="mb-2 ml-5 list-decimal space-y-1 text-fg">
          <li v-for="s in BOOKING_STEPS" :key="s">{{ s }}</li>
        </ol>
      </details>
      <p class="text-xs text-muted">{{ BOOKING_NOTE }}</p>
      <PromoRewardLine v-if="!slip.isVip" />
      <PromoMeta label="Sponsored" />
    </section>
  </div>
  <slot v-else-if="settled" name="fallback" />
</template>
