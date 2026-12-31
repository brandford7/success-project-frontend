<script setup lang="ts">
import type { ProfitStats, ProfitSummary } from "~/types/tip";
import { FORM_LETTER, MIN_RATE_SAMPLE, formatProfitUnits, monthLabel, profitLine, rateOrNull } from "~/utils/profit";
// Profit at a flat 1-unit stake: summary line, last 10 results, free / VIP split and a month-by-month table.
// Tables on wider screens; plain rows on phones. Every loss is shown with a minus sign.
const props = defineProps<{ stats: ProfitStats }>();

const splitRows = computed(() => [
  { label: "Free tips", s: props.stats.free },
  { label: "VIP tips", s: props.stats.vip },
  { label: "All tips", s: props.stats.overall },
].filter((r) => r.s.tips > 0 || r.label === "All tips"));
const tone = (n: number) => (n > 0 ? "text-won" : n < 0 ? "text-lost" : "text-muted");
const FORM_CLS = { won: "bg-won-soft text-won", lost: "bg-lost-soft text-lost", void: "bg-void-soft text-void" } as const;
const FORM_NAME = { won: "won", lost: "lost", void: "void" } as const;
const avg = (s: ProfitSummary) => (s.settled ? s.avgOdds.toFixed(2) : null);
const smallTitle = (settled: number) => (settled ? `${settled} settled, a rate is shown from ${MIN_RATE_SAMPLE}` : "No settled tips");
</script>

<template>
  <div>
    <p class="text-lg">{{ profitLine(stats.overall) }}</p>
    <div v-if="stats.overall.form.length" class="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span class="text-muted">Last {{ stats.overall.form.length }}, newest first</span>
      <ol class="flex gap-1" :aria-label="`Last ${stats.overall.form.length} results, newest first`">
        <li v-for="(f, i) in stats.overall.form" :key="i" class="inline-flex h-6 w-6 items-center justify-center rounded text-xs font-bold" :class="FORM_CLS[f]"><span aria-hidden="true">{{ FORM_LETTER[f] }}</span><span class="sr-only">{{ FORM_NAME[f] }}</span></li>
      </ol>
    </div>

    <!-- free / VIP split -->
    <h3 class="mt-5 font-sans text-base font-semibold">Free and VIP</h3>
    <div class="mt-2 overflow-hidden rounded-card border border-line bg-surface">
      <table class="hidden w-full text-sm sm:table">
        <caption class="sr-only">Profit, ROI and average odds for free and VIP tips</caption>
        <thead>
          <tr class="border-b border-line text-xs text-muted">
            <th scope="col" class="px-4 py-2 text-left font-semibold">Type</th>
            <th scope="col" class="px-2 py-2 text-right font-semibold">Tips</th>
            <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Won" class="no-underline">W</abbr></th>
            <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Lost" class="no-underline">L</abbr></th>
            <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Void" class="no-underline">V</abbr></th>
            <th scope="col" class="px-2 py-2 text-right font-semibold">Win rate</th>
            <th scope="col" class="px-2 py-2 text-right font-semibold">Avg odds</th>
            <th scope="col" class="px-2 py-2 text-right font-semibold">Profit</th>
            <th scope="col" class="px-4 py-2 text-right font-semibold">ROI</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line">
          <tr v-for="r in splitRows" :key="r.label">
            <th scope="row" class="px-4 py-2.5 text-left font-semibold">{{ r.label }}</th>
            <td class="px-2 py-2.5 text-right tabular-nums">{{ r.s.tips }}</td>
            <td class="px-2 py-2.5 text-right tabular-nums text-won">{{ r.s.won }}</td>
            <td class="px-2 py-2.5 text-right tabular-nums text-lost">{{ r.s.lost }}</td>
            <td class="px-2 py-2.5 text-right tabular-nums text-muted">{{ r.s.void }}</td>
            <td class="px-2 py-2.5 text-right tabular-nums"><template v-if="rateOrNull(r.s.winRate, r.s.settled, false)">{{ rateOrNull(r.s.winRate, r.s.settled, false) }}</template><span v-else class="text-muted" :title="smallTitle(r.s.settled)">&ndash;</span></td>
            <td class="px-2 py-2.5 text-right tabular-nums">{{ avg(r.s) ?? "–" }}</td>
            <td class="px-2 py-2.5 text-right font-semibold tabular-nums" :class="tone(r.s.profit)">{{ formatProfitUnits(r.s.profit) }}</td>
            <td class="px-4 py-2.5 text-right tabular-nums"><template v-if="rateOrNull(r.s.roi, r.s.settled)">{{ rateOrNull(r.s.roi, r.s.settled) }}</template><span v-else class="text-muted" :title="smallTitle(r.s.settled)">&ndash;</span></td>
          </tr>
        </tbody>
      </table>
      <ul class="divide-y divide-line sm:hidden">
        <li v-for="r in splitRows" :key="r.label" class="px-3 py-2.5">
          <p class="flex items-baseline justify-between gap-3"><span class="font-semibold">{{ r.label }}</span><span class="font-semibold tabular-nums" :class="tone(r.s.profit)">{{ formatProfitUnits(r.s.profit) }} units</span></p>
          <p class="mt-0.5 text-xs text-muted tabular-nums">{{ r.s.tips }} tips: {{ r.s.won }} won, {{ r.s.lost }} lost, {{ r.s.void }} void<template v-if="avg(r.s)"> · avg odds {{ avg(r.s) }}</template><template v-if="rateOrNull(r.s.roi, r.s.settled)"> · ROI {{ rateOrNull(r.s.roi, r.s.settled) }}</template></p>
        </li>
      </ul>
    </div>

    <!-- month by month -->
    <template v-if="stats.months.length">
      <h3 class="mt-5 font-sans text-base font-semibold">Month by month</h3>
      <div class="mt-2 overflow-hidden rounded-card border border-line bg-surface">
        <table class="hidden w-full text-sm sm:table">
          <caption class="sr-only">Results and profit by month, newest first (months by kickoff, Ghana time)</caption>
          <thead>
            <tr class="border-b border-line text-xs text-muted">
              <th scope="col" class="px-4 py-2 text-left font-semibold">Month</th>
              <th scope="col" class="px-2 py-2 text-right font-semibold">Tips</th>
              <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Won" class="no-underline">W</abbr></th>
              <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Lost" class="no-underline">L</abbr></th>
              <th scope="col" class="px-2 py-2 text-right font-semibold"><abbr title="Void" class="no-underline">V</abbr></th>
              <th scope="col" class="px-2 py-2 text-right font-semibold">Win rate</th>
              <th scope="col" class="px-2 py-2 text-right font-semibold">Profit</th>
              <th scope="col" class="px-4 py-2 text-right font-semibold">ROI</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr v-for="m in stats.months" :key="m.month">
              <th scope="row" class="px-4 py-2.5 text-left font-semibold">{{ monthLabel(m.month) }}</th>
              <td class="px-2 py-2.5 text-right tabular-nums">{{ m.tips }}</td>
              <td class="px-2 py-2.5 text-right tabular-nums text-won">{{ m.won }}</td>
              <td class="px-2 py-2.5 text-right tabular-nums text-lost">{{ m.lost }}</td>
              <td class="px-2 py-2.5 text-right tabular-nums text-muted">{{ m.void }}</td>
              <td class="px-2 py-2.5 text-right tabular-nums"><template v-if="rateOrNull(m.winRate, m.settled, false)">{{ rateOrNull(m.winRate, m.settled, false) }}</template><span v-else class="text-muted" :title="smallTitle(m.settled)">&ndash;</span></td>
              <td class="px-2 py-2.5 text-right font-semibold tabular-nums" :class="tone(m.profit)">{{ formatProfitUnits(m.profit) }}</td>
              <td class="px-4 py-2.5 text-right tabular-nums"><template v-if="rateOrNull(m.roi, m.settled)">{{ rateOrNull(m.roi, m.settled) }}</template><span v-else class="text-muted" :title="smallTitle(m.settled)">&ndash;</span></td>
            </tr>
          </tbody>
        </table>
        <ul class="divide-y divide-line sm:hidden">
          <li v-for="m in stats.months" :key="m.month" class="px-3 py-2.5">
            <p class="flex items-baseline justify-between gap-3"><span class="font-semibold">{{ monthLabel(m.month) }}</span><span class="font-semibold tabular-nums" :class="tone(m.profit)">{{ formatProfitUnits(m.profit) }} units</span></p>
            <p class="mt-0.5 text-xs text-muted tabular-nums">{{ m.tips }} tips: {{ m.won }} won, {{ m.lost }} lost, {{ m.void }} void<template v-if="rateOrNull(m.winRate, m.settled, false)"> · {{ rateOrNull(m.winRate, m.settled, false) }} won</template><template v-if="rateOrNull(m.roi, m.settled)"> · ROI {{ rateOrNull(m.roi, m.settled) }}</template></p>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
