<script setup lang="ts">
import type { OwnTipsterTip, TipsterTipEditInput, TipsterTipInput } from "~/types/tipsters";
import { ODDS_MAX, ODDS_MIN, REASONING_MAX, TIPSTER_MARKETS, blankTipForm, isoToLocal, localToIso, locksAtLabel, tipBody, tipEditBody, tipEditProblems, tipFormProblems, type TipForm } from "~/utils/tipsters";
import { formatKickoff } from "~/utils/format";
// Post or edit a tipster tip. Same rules as the API (checked again there): "Home vs Away", kickoff 5 minutes to
// 14 days ahead in the visitor's local time, the seven stage-1 picks, odds 1.10 to 10.00, optional reasoning.
// Editing (`tip` given): match, league, kickoff, market, pick and odds are fixed once posted; only the reasoning changes.
const props = defineProps<{ tip?: OwnTipsterTip | null; busy?: boolean; serverError?: string; submitLabel: string; idPrefix: string }>();
const emit = defineEmits<{ submit: [TipsterTipInput]; edit: [TipsterTipEditInput]; cancel: [] }>();
const editMode = computed(() => !!props.tip);
const form = reactive<TipForm>(blankTipForm());
const touched = ref(false);
function reset() {
  touched.value = false;
  const t = props.tip;
  Object.assign(form, t
    ? { match: t.match, league: t.league, kickoffLocal: isoToLocal(t.kickoffTime), category: t.category, pick: t.pick, odds: Number(t.odds).toFixed(2), reasoning: t.reasoning ?? "" }
    : blankTipForm());
}
watch(() => props.tip, reset, { immediate: true });
defineExpose({ reset });

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { timer = setInterval(() => (now.value = Date.now()), 30_000); });
onBeforeUnmount(() => clearInterval(timer));
const problems = computed(() => (editMode.value ? tipEditProblems(form) : tipFormProblems(form, now.value)));
const shown = (k: keyof TipForm) => (touched.value ? problems.value[k] : undefined);
const market = computed(() => TIPSTER_MARKETS.find((m) => m.category === form.category) ?? TIPSTER_MARKETS[0]);
watch(() => form.category, () => { if (!market.value.picks.includes(form.pick)) form.pick = ""; });
const pickLabel = (p: string) => p.replace(/^Both teams to score: /, "");
const zone = computed(() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } });
const iso = computed(() => localToIso(form.kickoffLocal));
const kickoffHint = computed(() => `Your local time${zone.value ? ` (${zone.value})` : ""}, on a 5-minute mark such as 17:00 or 17:05.${iso.value && !problems.value.kickoffLocal ? ` ${locksAtLabel(iso.value, zone.value || undefined)}.` : " Tips lock 5 minutes before kickoff."}`);
// the earliest and latest allowed values for the picker (local)
const minLocal = computed(() => isoToLocal(new Date(now.value + 6 * 60_000).toISOString()));
const maxLocal = computed(() => isoToLocal(new Date(now.value + 14 * 86_400_000).toISOString()));

function submit() {
  touched.value = true;
  if (Object.keys(problems.value).length) {
    nextTick(() => document.querySelector<HTMLElement>(`#${props.idPrefix}-form [aria-invalid="true"]`)?.focus());
    return;
  }
  if (editMode.value) emit("edit", tipEditBody(form));
  else emit("submit", tipBody(form));
}
const p = props.idPrefix;
</script>

<template>
  <form :id="`${p}-form`" class="space-y-4" novalidate @submit.prevent="submit">
    <p v-if="serverError" class="rounded-lg bg-lost-soft px-3 py-2 text-lost" role="alert">{{ serverError }}</p>
    <template v-if="tip">
      <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-surface2 px-3 py-2 text-sm">
        <dt class="text-muted">Match</dt><dd class="font-semibold">{{ tip.match }}</dd>
        <dt class="text-muted">League</dt><dd>{{ tip.league }}</dd>
        <dt class="text-muted">Kickoff</dt><dd>{{ formatKickoff(new Date(tip.kickoffTime)) }}</dd>
        <dt class="text-muted">Market</dt><dd>{{ market.label }}</dd>
        <dt class="text-muted">Pick</dt><dd class="font-semibold">{{ pickLabel(tip.pick) }}</dd>
        <dt class="text-muted">Odds</dt><dd class="tabular-nums">{{ Number(tip.odds).toFixed(2) }}</dd>
      </dl>
      <p class="text-sm text-muted">Everything above is fixed once posted. Only the reasoning can change, and every change shows on your profile. A tip can be withdrawn only within 10 minutes of posting.</p>
    </template>
    <template v-else>
    <UiFormField v-model="form.match" label="Match" required autocomplete="off" hint='Home team first, for example "Arsenal vs Chelsea".' :error="shown('match')" />
    <TipstersLeagueCombo v-model="form.league" label="League" required :error="shown('league')" />
    <div>
      <label :for="`${p}-ko`" class="label">Kickoff<span class="text-lost" aria-hidden="true"> *</span></label>
      <input :id="`${p}-ko`" v-model="form.kickoffLocal" type="datetime-local" :min="minLocal" :max="maxLocal" class="input" :class="shown('kickoffLocal') ? 'input-error' : ''" :aria-invalid="shown('kickoffLocal') ? 'true' : undefined" :aria-describedby="`${p}-koh`" />
      <p :id="`${p}-koh`" class="mt-1 text-sm" :class="shown('kickoffLocal') ? 'text-lost' : 'text-muted'" :role="shown('kickoffLocal') ? 'alert' : undefined">{{ shown("kickoffLocal") || kickoffHint }}</p>
    </div>
    <fieldset>
      <legend class="label">Market</legend>
      <div class="seg-group grid-cols-3" role="radiogroup" aria-label="Market">
        <button v-for="m in TIPSTER_MARKETS" :key="m.category" type="button" role="radio" class="seg px-2 text-xs sm:text-sm" :aria-checked="form.category === m.category" @click="form.category = m.category">{{ m.label }}</button>
      </div>
    </fieldset>
    </template>
    <fieldset v-if="!tip">
      <legend class="label">Pick<span class="text-lost" aria-hidden="true"> *</span></legend>
      <div class="seg-group" :class="market.picks.length === 3 ? 'grid-cols-3' : 'grid-cols-2'" role="radiogroup" aria-label="Pick" :aria-invalid="shown('pick') ? 'true' : undefined" :aria-describedby="shown('pick') ? `${p}-pe` : undefined">
        <button v-for="pk in market.picks" :key="pk" type="button" role="radio" class="seg px-2" :aria-checked="form.pick === pk" @click="form.pick = pk">{{ pickLabel(pk) }}</button>
      </div>
      <p v-if="shown('pick')" :id="`${p}-pe`" class="error-message" role="alert">{{ shown("pick") }}</p>
    </fieldset>
    <UiFormField v-if="!tip" v-model="form.odds" label="Odds" required inputmode="decimal" autocomplete="off" :hint="`Decimal odds from ${ODDS_MIN.toFixed(2)} to ${ODDS_MAX.toFixed(2)}, as offered when you post. Pick and odds cannot change after posting.`" :error="shown('odds')" />
    <div>
      <label :for="`${p}-r`" class="label">Reasoning</label>
      <textarea :id="`${p}-r`" v-model="form.reasoning" rows="3" :maxlength="REASONING_MAX" class="input" :class="shown('reasoning') ? 'input-error' : ''" :aria-invalid="shown('reasoning') ? 'true' : undefined" :aria-describedby="`${p}-rh`" />
      <p :id="`${p}-rh`" class="mt-1 text-sm" :class="shown('reasoning') ? 'text-lost' : 'text-muted'">{{ shown("reasoning") || `Optional: why you like this pick. ${form.reasoning.length}/${REASONING_MAX}` }}</p>
    </div>
    <div class="flex flex-wrap gap-2">
      <UiButton type="submit" :loading="busy">{{ submitLabel }}</UiButton>
      <UiButton v-if="tip" variant="secondary" @click="emit('cancel')">Cancel</UiButton>
    </div>
  </form>
</template>
