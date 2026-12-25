<script setup lang="ts">
// Each badge keeps its own icon. Unlocked first (navy/gold medallion), then locked ones by nearest to unlock,
// with real progress computed from the player's own stats (never invented).
const props = defineProps<{ badges: any[]; unlocked?: string[]; stats?: any }>();
const set = computed(() => new Set(props.unlocked ?? []));
const key = (b: any) => b.code ?? b.id ?? b.name;
const on = (b: any) => !props.unlocked || set.value.has(key(b));
const ICON: Record<string, string> = { check: "circleCheck", target: "target", crosshair: "crosshair", flame: "flame", fire: "flame", bolt: "zap", calendar: "calendarCheck", heart: "calendarCheck", star: "star", medal: "medal", trophy: "trophy" };
const RULE: Record<string, { stat: string; noun: string }> = {
  predictions_correct: { stat: "predictionsCorrect", noun: "correct calls" },
  win_streak: { stat: "longestWinStreak", noun: "correct in a row" },
  login_streak: { stat: "longestLoginStreak", noun: "days in a row" },
  total_points: { stat: "totalPoints", noun: "XP" },
};
const n = (x: number) => x.toLocaleString("en-GB");
// the backend calls them points; the app's one unit is XP
const desc = (b: any) => String(b.description || "").replace(/\bpoints?\b/gi, "XP");
function progress(b: any): { have: number; need: number; noun: string } | null {
  const r = b.unlockRule;
  const def = r && RULE[String(r.type).toLowerCase()];
  if (!def || !props.stats || typeof r.threshold !== "number") return null;
  return { have: Math.min(Number(props.stats[def.stat] ?? 0), r.threshold), need: r.threshold, noun: def.noun };
}
const sorted = computed(() =>
  [...props.badges].sort((a, b) => {
    if (on(a) !== on(b)) return on(a) ? -1 : 1;
    const pa = progress(a), pb = progress(b);
    return (pb ? pb.have / pb.need : 0) - (pa ? pa.have / pa.need : 0);
  }),
);
const unlockedList = computed(() => sorted.value.filter(on));
const lockedList = computed(() => sorted.value.filter((b) => !on(b)));
</script>
<template>
  <div>
    <section v-if="unlocked && unlockedList.length" aria-labelledby="ach-won-h">
      <h2 id="ach-won-h" class="text-xl">Unlocked</h2>
      <ul class="mt-3 flex flex-wrap gap-x-6 gap-y-4">
        <li v-for="b in unlockedList" :key="key(b)" class="w-24 text-center">
          <span class="vip-scope mx-auto grid h-14 w-14 place-items-center rounded-full"><UiIcon :name="ICON[b.icon] || 'award'" :size="26" class="text-gold" /></span>
          <span class="mt-2 block text-sm font-semibold leading-tight">{{ b.name }}</span>
          <span class="mt-0.5 block text-xs text-muted">{{ desc(b) }}</span>
        </li>
      </ul>
    </section>
    <section :class="unlocked && unlockedList.length ? 'mt-10' : ''" aria-labelledby="ach-lock-h">
      <h2 id="ach-lock-h" class="text-xl">{{ unlocked ? "Still to earn" : "Badges" }}</h2>
      <ul class="mt-2 divide-y divide-line border-y border-line">
        <li v-for="b in (unlocked ? lockedList : sorted)" :key="key(b)" class="flex min-h-[56px] items-center gap-3 py-2">
          <UiIcon :name="ICON[b.icon] || 'award'" :size="22" class="shrink-0 text-muted" />
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{ b.name }}</span>
            <span class="block text-sm text-muted">{{ desc(b) }}</span>
          </span>
          <span v-if="progress(b)" class="w-32 shrink-0 text-right sm:w-40">
            <span class="block h-1 overflow-hidden rounded-full bg-surface2" aria-hidden="true"><span class="block h-full origin-left bg-primary" :style="{ transform: `scaleX(${progress(b)!.have / progress(b)!.need})` }" /></span>
            <span class="mt-1 block text-xs tabular-nums text-muted">{{ n(progress(b)!.have) }} of {{ n(progress(b)!.need) }} {{ progress(b)!.noun }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
