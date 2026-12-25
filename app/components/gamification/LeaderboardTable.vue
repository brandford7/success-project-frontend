<script setup lang="ts">
import type { LeaderboardRow } from "~/types/gamification";
const props = defineProps<{ rows: LeaderboardRow[]; meId?: string | null }>();
// competition ranking: tied points share the best rank ("=3, =3, =5"); medals follow it
const rk = computed(() => rankLabels(props.rows));
const ordered = computed(() => [...props.rows].sort(byPosition));
const MEDAL = ["text-gold", "text-void", "text-warning"];
</script>
<template>
  <div class="card overflow-hidden" data-slot="leaderboard">
    <table class="w-full text-left text-sm">
      <caption class="sr-only">Leaderboard</caption>
      <thead class="bg-surface3 text-xs font-semibold text-muted">
        <tr><th scope="col" class="w-20 px-4 py-2.5">Rank</th><th scope="col" class="px-2 py-2.5">Player</th><th scope="col" class="px-4 py-2.5 text-right">XP</th></tr>
      </thead>
      <tbody>
        <tr v-for="r in ordered" :key="r.userId" class="h-12 border-t border-line" :class="r.userId === meId ? 'bg-primary-soft' : ''">
          <td class="px-4 font-extrabold tabular-nums">
            <span class="inline-flex items-center gap-1.5"><UiIcon v-if="rk(r).rank <= 3" name="medal" :size="16" :class="MEDAL[rk(r).rank - 1]" :label="`Rank ${rk(r).rank}`" />{{ rk(r).label }}</span>
          </td>
          <td class="px-2 font-semibold">{{ r.displayName }}<span v-if="r.userId === meId" class="pill ml-2 bg-primary text-primary-on">You</span></td>
          <td class="px-4 text-right font-semibold tabular-nums">{{ r.points.toLocaleString("en-GB") }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
