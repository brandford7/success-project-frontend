<script setup lang="ts">
import type { Tip } from "~/types/tip";
// One fixture as a scoreboard row: fixed time/state column, two team rows with initials badges and the score on the
// right, then the pick + odds as one compact chip and the outcome as words. Status reads from typography and the
// score, never from coloured stripes.
// `predictable=false`: no Predict button (tipster tips: predictions are for house tips only).
const props = withDefaults(defineProps<{ tip: Tip; predicted?: boolean; link?: boolean; headingLevel?: 2 | 3 | 4; showLeague?: boolean; marketing?: boolean; hideVip?: boolean; predictable?: boolean }>(), { headingLevel: 3, link: true, predictable: true });
const emit = defineEmits<{ predict: [Tip] }>();

const kickoff = computed(() => new Date(props.tip.kickoffTime));
const teams = computed(() => { const t = props.tip.match.split(/\s+(?:vs\.?|v|-)\s+/i); return t.length === 2 ? t : [props.tip.match]; });
const settled = computed(() => props.tip.status !== "pending");
const hasScore = computed(() => props.tip.homeScore != null && props.tip.awayScore != null);
const winner = computed(() => (!hasScore.value ? -1 : props.tip.homeScore! > props.tip.awayScore! ? 0 : props.tip.homeScore! < props.tip.awayScore! ? 1 : -1));
const locked = computed(() => props.tip.isVip && !props.tip.pick);
const lower = computed(() => isLowerConfidence(props.tip));
// the booking-code slip on this page that holds this tip (filled by PromoSlipRow on the client)
const slipIndex = useSlipIndex();
const inSlip = computed(() => slipIndex.value[props.tip.id] ?? null);

// time-relative state only after mount (SSR and first client render must match), refreshed once a minute
const now = ref<number | null>(null);
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { now.value = Date.now(); timer = setInterval(() => (now.value = Date.now()), 60_000); });
onBeforeUnmount(() => clearInterval(timer));
const inPlay = computed(() => !settled.value && now.value !== null && kickoff.value.getTime() <= now.value);
const countdown = computed(() => (now.value === null || settled.value ? null : kickoffCountdown(kickoff.value, now.value)));
const canPredict = computed(() => props.predictable && !settled.value && now.value !== null && !inPlay.value && !locked.value);
// kickoff in the visitor's zone: GMT in the server HTML, local after mount (same two-line shape, so nothing shifts)
const tz = useViewerTimeZone();
const time = computed(() => formatKickoffTime(kickoff.value, tz.value));
const zone = computed(() => zoneLabel(kickoff.value, tz.value));
const timeTitle = computed(() => formatKickoff(kickoff.value, tz.value));
const OUTCOME: Record<string, { word: string; cls: string; icon: string }> = {
  won: { word: "Tip won", cls: "text-won", icon: "check" },
  lost: { word: "Tip lost", cls: "text-lost", icon: "x" },
  void: { word: "Void", cls: "text-void", icon: "minus" },
};
const NuxtLinkC = resolveComponent("NuxtLink");
const to = computed(() => (props.link ? tipPath(props.tip) : undefined));
</script>

<template>
  <article class="fx-row">
    <!-- time / state column -->
    <div class="fx-time">
      <template v-if="settled"><span class="block text-sm font-semibold">FT</span></template>
      <template v-else-if="inPlay"><span class="flex items-center justify-center gap-1 text-sm font-semibold text-lost"><UiIcon name="radio" :size="14" />Live</span></template>
      <template v-else><time :datetime="tip.kickoffTime" :title="timeTitle" class="block font-display text-lg leading-none tabular-nums">{{ time }}</time><span class="mt-0.5 block whitespace-nowrap leading-4 text-muted" :class="zone.length > 5 ? 'text-[10px] tracking-tight' : 'text-[11px]'">{{ zone }}</span></template>
    </div>

    <!-- teams (score in a fixed column right after the names) -->
    <component :is="`h${headingLevel}`" class="fx-teams min-w-0 font-sans font-normal tracking-normal">
      <component :is="to ? NuxtLinkC : 'span'" :to="to" class="group block rounded-md" :aria-label="`${showLeague ? tip.league + ' ' : ''}${teams.join(' ')}${hasScore ? ` ${tip.homeScore} ${tip.awayScore}, final score ${tip.homeScore} to ${tip.awayScore}` : ''}`">
        <span v-if="showLeague" class="mb-1 block truncate text-xs text-muted">{{ tip.league }}</span>
        <span v-for="(team, i) in teams" :key="i" class="fx-team">
          <TipsTeamBadge :name="team" :size="22" />
          <span class="fx-name min-w-0 flex-1 group-hover:underline" :class="winner === i ? 'font-semibold text-fg' : winner === -1 ? 'text-fg' : 'text-muted'">{{ team }}</span>
          <span v-if="teams.length === 2 && settled && hasScore" class="w-7 shrink-0 text-right font-display text-xl leading-none tabular-nums" :class="winner === i || winner === -1 ? 'text-fg' : 'text-muted'">{{ i === 0 ? tip.homeScore : tip.awayScore }}</span>
        </span>
      </component>
    </component>

    <!-- pick, outcome, action -->
    <div class="fx-side">
      <span v-if="locked" class="inline-flex items-center gap-1.5 text-xs font-semibold"><span class="vip-scope inline-flex items-center gap-1 rounded px-1.5 py-0.5"><UiIcon name="lock" :size="12" />VIP</span><span class="fx-wide-only">VIP pick</span></span>
      <span v-else class="inline-flex min-w-0 items-center gap-1.5">
        <span v-if="tip.isVip && !hideVip" class="vip-scope inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold"><UiIcon name="crown" :size="12" /><span class="sr-only">VIP</span></span>
        <UiPickBadge :pick="tip.pick" :odds="tip.odds" />
        <span v-if="lower" class="whitespace-nowrap text-xs text-muted" title="Below our usual standard: see the write-up">Lower confidence</span>
      </span>
      <a v-if="inSlip" :href="`#${inSlip.anchor}`" class="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-primary underline-offset-2 hover:underline"><UiIcon name="ticket" :size="12" />In {{ inSlip.title }} code</a>
      <span v-if="settled && OUTCOME[tip.status]" class="inline-flex items-center gap-1 text-sm font-semibold" :class="OUTCOME[tip.status].cls"><UiIcon :name="OUTCOME[tip.status].icon" :size="14" />{{ OUTCOME[tip.status].word }}</span>
      <span v-else-if="predicted" class="inline-flex items-center gap-1 text-sm font-semibold text-primary"><UiIcon name="circleCheck" :size="14" /><span>Your call is in</span></span>
      <button v-else-if="canPredict" type="button" class="fx-predict"  :aria-label="`Predict ${teams.join(' versus ')}`" @click="emit('predict', tip)"><UiIcon name="target" :size="16" />Predict</button>
      <span v-else-if="countdown" class="text-xs text-muted">{{ countdown }}</span>
      <span v-else-if="inPlay" class="text-xs text-muted">Awaiting result</span>
    </div>
  </article>
</template>
