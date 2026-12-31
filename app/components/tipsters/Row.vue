<script setup lang="ts">
import type { TipsterListItem } from "~/types/tipsters";
import { RANKED_MIN_SETTLED, formResults, formatPct, formatUnits, unitsTone } from "~/utils/tipsters";
// One tipster as a table-like row: rank (or a dash with "Not ranked yet: N of 20 settled"), name and handle with
// leagues, then win rate (the ranking figure), profit (secondary), tips and form.
// Status reads from the figures and words, never from coloured stripes.
const props = defineProps<{ item: TipsterListItem }>();
const s = computed(() => props.item.stats);
const leagues = computed(() => props.item.leagues.slice(0, 3).join(", ") + (props.item.leagues.length > 3 ? ` +${props.item.leagues.length - 3}` : ""));
</script>
<template>
  <li class="ts-row">
    <span class="ts-rank text-center font-display text-xl tabular-nums" :class="item.rank ? 'text-fg' : 'text-sm font-sans font-semibold text-muted'">
      <template v-if="item.rank">{{ item.rank }}</template><template v-else><span aria-hidden="true">&ndash;</span><span class="sr-only">Not ranked</span></template>
    </span>
    <NuxtLink :to="`/tipsters/${item.handle}`" class="ts-who group flex min-w-0 items-center gap-3 rounded-md">
      <TipstersAvatar :name="item.displayName" :size="40" />
      <span class="min-w-0">
        <span class="block truncate font-semibold group-hover:underline">{{ item.displayName }}</span>
        <span class="block truncate text-xs text-muted">@{{ item.handle }}<template v-if="leagues"> · {{ leagues }}</template></span>
        <span v-if="!item.rank" class="block text-xs font-semibold text-muted">Not ranked yet: {{ Math.min(s.settled, RANKED_MIN_SETTLED) }} of {{ RANKED_MIN_SETTLED }} settled</span>
      </span>
    </NuxtLink>
    <dl class="ts-figs">
      <div><dt>Win rate</dt><dd class="font-display text-lg tabular-nums">{{ formatPct(s.winRate) }}</dd></div>
      <div><dt>Profit</dt><dd class="text-sm !font-normal tabular-nums" :class="unitsTone(s.profit)">{{ formatUnits(s.profit) }}</dd></div>
      <div><dt>Tips</dt><dd class="tabular-nums">{{ s.total }}</dd></div>
    </dl>
    <div class="ts-form">
      <TipsFormStrip v-if="s.form.length" :results="formResults(s.form)" />
      <span v-else class="text-xs text-muted">No results yet</span>
    </div>
  </li>
</template>
<style scoped>
.ts-row { display: grid; grid-template-columns: 2.25rem minmax(0, 1fr); column-gap: 0.75rem; row-gap: 0.5rem; align-items: center; padding: 0.75rem; }
.ts-rank { grid-row: span 2; align-self: start; padding-top: 0.5rem; }
.ts-figs { display: flex; gap: 1.25rem; grid-column: 2; }
.ts-figs dt { font-size: 0.75rem; color: rgb(var(--muted)); }
.ts-figs dd { font-weight: 600; }
.ts-form { grid-column: 2; }
@media (min-width: 768px) {
  .ts-row { grid-template-columns: 3rem minmax(0, 1fr) 14rem 16rem; column-gap: 1rem; padding: 0.75rem 1rem; }
  .ts-rank { grid-row: auto; align-self: center; padding-top: 0; }
  .ts-figs { grid-column: 3; justify-content: space-between; }
  .ts-figs dt { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ts-figs > div { width: 33%; text-align: right; }
  .ts-form { grid-column: 4; justify-self: end; }
}
</style>
