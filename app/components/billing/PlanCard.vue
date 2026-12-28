<script setup lang="ts">
import type { Plan } from "~/types/billing";
const props = defineProps<{ plan: Plan; selected?: boolean; badge?: string | null }>();
// short duration words for the button ("Choose monthly"), never the full plan name
const short = computed(() => { const n = props.plan.intervalCount || 1; const w = props.plan.interval; return n === 1 ? ({ day: "daily", week: "weekly", month: "monthly", year: "annual" } as Record<string, string>)[w] ?? w : plural(w, n); });
const emit = defineEmits<{ select: [Plan] }>();
// optional USD estimate (NUXT_PUBLIC_USD_PER_GHS); hidden when the rate is not configured
const usdPerGhs = useRuntimeConfig().public.usdPerGhs;
const usd = computed(() => approxUsd(props.plan.priceMinor, props.plan.currency, usdPerGhs));
// price split for display: "GHS" small, figure large (formatMoney gives "GHS 1,000")
const amount = (minor: number) => formatMoney(minor, props.plan.currency).replace(`${props.plan.currency} `, "");
// per-month figure rounded to whole units (a derived reading aid, not a price)
const perMonthMinor = (minor: number) => Math.round(minor / 100) * 100;
const unit = computed(() => {
  const n = props.plan.intervalCount || 1;
  const w = props.plan.interval;
  return n > 1 ? plural(w, n) : `a ${w}`;
});
// a real derived figure, not a "save x%" claim
const perMonth = computed(() => (props.plan.interval === "month" && props.plan.intervalCount > 1 ? amount(perMonthMinor(props.plan.priceMinor / props.plan.intervalCount)) : props.plan.interval === "year" ? amount(perMonthMinor(props.plan.priceMinor / 12 / (props.plan.intervalCount || 1))) : null));
</script>
<template>
  <div class="card card-pad relative flex flex-col" :class="[plan.isPopular ? 'vip-scope' : '', selected ? 'ring-2 ring-primary' : '']">
    <span v-if="badge" class="pill absolute -top-3 left-4 bg-gold text-gold-on">{{ badge }}</span>
    <h3 class="font-sans text-base font-semibold">{{ plan.name }}</h3>
    <p class="mt-2 flex items-baseline gap-1.5"><span class="text-lg font-semibold">{{ plan.currency }}</span><span class="text-4xl font-extrabold tabular-nums">{{ amount(plan.priceMinor) }}</span><span class="text-sm text-muted">{{ plan.intervalCount > 1 ? "for " : "" }}{{ unit }}</span></p>
    <p v-if="usd" class="mt-1 text-sm text-muted">{{ usd }}</p>
    <p class="mt-1 min-h-[20px] text-sm text-muted"><template v-if="perMonth">{{ plan.currency }} {{ perMonth }} a month</template></p>
    <div class="flex-1" />
    <UiButton class="mt-5 whitespace-nowrap" :variant="selected ? 'primary' : 'secondary'" block :aria-pressed="!!selected" @click="emit('select', plan)">{{ selected ? `${plan.name} selected` : `Choose ${short}` }}</UiButton>
  </div>
</template>
