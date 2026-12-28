<script setup lang="ts">
import type { Tally } from "~/utils/hubs";
import { winRateCell } from "~/utils/hubs";
// Won / lost / void per row as a plain data table (hairline rows, tabular figures). Win rate only from 30 settled tips.
defineProps<{ caption: string; first: string; rows: (Tally & { label: string; to?: string; sub?: string })[]; captionHidden?: boolean }>();
</script>
<template>
  <div class="overflow-hidden rounded-card border border-line bg-surface">
    <table class="w-full text-sm">
      <caption :class="captionHidden ? 'sr-only' : 'bg-surface2 px-3 py-2 text-left font-semibold sm:px-4'">{{ caption }}</caption>
      <thead>
        <tr class="border-b border-line text-xs text-muted">
          <th scope="col" class="px-3 py-2 text-left font-semibold sm:px-4">{{ first }}</th>
          <th scope="col" class="w-12 px-1 py-2 text-right font-semibold"><abbr title="Won" class="no-underline">W</abbr></th>
          <th scope="col" class="w-12 px-1 py-2 text-right font-semibold"><abbr title="Lost" class="no-underline">L</abbr></th>
          <th scope="col" class="w-12 px-1 py-2 text-right font-semibold"><abbr title="Void" class="no-underline">V</abbr></th>
          <th scope="col" class="w-16 px-3 py-2 text-right font-semibold sm:px-4">Win rate</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-line">
        <tr v-for="r in rows" :key="r.label">
          <th scope="row" class="px-3 py-2.5 text-left font-normal sm:px-4">
            <NuxtLink v-if="r.to" :to="r.to" class="inline-flex min-h-[28px] items-center font-semibold underline-offset-2 hover:underline">{{ r.label }}</NuxtLink>
            <span v-else class="font-semibold">{{ r.label }}</span>
            <span v-if="r.sub" class="block text-xs text-muted">{{ r.sub }}</span>
          </th>
          <td class="px-1 py-2.5 text-right tabular-nums text-won">{{ r.won }}</td>
          <td class="px-1 py-2.5 text-right tabular-nums text-lost">{{ r.lost }}</td>
          <td class="px-1 py-2.5 text-right tabular-nums text-muted">{{ r.voided }}</td>
          <td class="px-3 py-2.5 text-right tabular-nums sm:px-4">
            <template v-if="winRateCell(r)">{{ winRateCell(r) }}</template>
            <span v-else class="text-muted" :title="r.settled ? `${r.settled} settled, a rate is shown from 30` : 'No settled tips yet'"><span aria-hidden="true">&ndash;</span><span class="sr-only">{{ r.settled ? `${r.settled} settled, too few for a rate` : "none settled" }}</span></span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
