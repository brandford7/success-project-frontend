<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Tip } from "~/types/tip";
import type { PredictedOutcome } from "~/types/gamification";

const props = defineProps<{ tip: Tip | null }>();
const emit = defineEmits<{ close: []; done: [string] }>();
const api = useApiServices();
const outcome = ref<PredictedOutcome | "">("");
const home = ref("");
const away = ref("");
const loading = ref(false);
const error = ref("");
const pwa = usePwa();
const push = usePush();
const step = ref<"form" | "reminders">("form");

watch(() => props.tip, () => { step.value = "form"; outcome.value = ""; home.value = ""; away.value = ""; error.value = ""; });

const teams = computed(() => { const t = (props.tip?.match ?? "").split(/\s+(?:vs\.?|v|-)\s+/i); return t.length === 2 ? t : [props.tip?.match ?? ""]; });
function setGoals(i: number, v: string) {
  const clean = v.replace(/\D/g, "").slice(0, 2);
  if (i === 0) home.value = clean; else away.value = clean;
}
function step1(i: number, d: number) {
  const cur = Number((i === 0 ? home.value : away.value) || 0);
  setGoals(i, String(Math.max(0, Math.min(30, cur + d))));
}
const opts: { v: PredictedOutcome; label: string; hint: string }[] = [
  { v: "win", label: "Tip wins", hint: "The pick lands" },
  { v: "lose", label: "Tip loses", hint: "The pick fails" },
]; // no "Void" call: a voided tip voids every prediction, so it could never score

async function submit() {
  if (!props.tip) return;
  error.value = "";
  const hasH = home.value !== "", hasA = away.value !== "";
  if (hasH !== hasA) { error.value = "Enter both scores or leave both empty."; return; }
  loading.value = true;
  try {
    await api.gamification.predict({
      tipId: props.tip.id,
      predictedOutcome: outcome.value as PredictedOutcome,
      ...(hasH ? { predictedHomeScore: Number(home.value), predictedAwayScore: Number(away.value) } : {}),
    });
    toast.success("Prediction locked in");
    emit("done", props.tip.id);
    pwa.recordPrediction(); // a meaningful moment: lets the install / reminders prompts appear later
    await push.refresh();
    if (push.showPrePrompt.value) step.value = "reminders"; // explainer first; the browser prompt only comes from its button
    else emit("close");
  } catch (e: any) {
    const s = e?.response?.status;
    error.value = s === 409 ? "You already predicted this match. Predictions are final." : s === 403 ? "This is a VIP tip. Upgrade to predict on it." : apiMessage(e, "Could not save your prediction.");
    if (s === 409) emit("done", props.tip.id);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <UiModal :open="!!tip" title="Make your prediction" @close="emit('close')">
    <PwaPushPrePrompt v-if="tip && step === 'reminders'" @done="emit('close')" />
    <template v-else-if="tip">
      <div class="rounded-lg border border-line p-3">
        <p class="text-xs font-semibold text-muted">{{ tip.league }}</p>
        <p v-for="(t, i) in teams" :key="i" class="mt-1 flex items-center gap-2 font-semibold"><TipsTeamBadge :name="t" :size="24" />{{ t }}</p>
        <p class="mt-2 text-sm text-muted">Our pick: <strong class="text-fg">{{ formatPick(tip.pick) }}</strong> <span class="tabular-nums">@ {{ Number(tip.odds).toFixed(2) }}</span></p>
      </div>
      <form class="mt-4 space-y-5" @submit.prevent="submit">
        <fieldset>
          <legend class="label">Will the tip win?</legend>
          <div class="seg-group grid-cols-2" role="radiogroup" aria-label="Your call">
            <label v-for="o in opts" :key="o.v" class="seg min-h-[56px]">
              <input v-model="outcome" type="radio" name="outcome" :value="o.v" class="sr-only" />
              <span>{{ o.label }}</span><span class="text-xs font-normal opacity-80">{{ o.hint }}</span>
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend class="label">Exact score <span class="font-normal text-muted">(optional, +20 XP if right)</span></legend>
          <div class="space-y-2">
            <div v-for="(t, i) in teams.length === 2 ? teams : ['Home', 'Away']" :key="i" class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-sm font-semibold">{{ t }}</span>
              <button type="button" class="btn btn-secondary min-w-tap px-0" :aria-label="`One goal fewer for ${t}`" @click="step1(i, -1)"><UiIcon name="minus" :size="18" /></button>
              <input :value="i === 0 ? home : away" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" class="input w-16 text-center text-xl font-extrabold tabular-nums" :aria-label="`Goals for ${t}`" @input="setGoals(i, ($event.target as HTMLInputElement).value)" />
              <button type="button" class="btn btn-secondary min-w-tap px-0" :aria-label="`One goal more for ${t}`" @click="step1(i, 1)"><UiIcon name="plus" :size="18" /></button>
            </div>
          </div>
        </fieldset>
        <p v-if="error" role="alert" class="error-message">{{ error }}</p>
        <div>
          <p class="mb-2 text-xs text-muted">Predictions are final once submitted.</p>
          <UiButton type="submit" block size="lg" :loading="loading" :disabled="!outcome">Lock in prediction</UiButton>
        </div>
      </form>
    </template>
  </UiModal>
</template>
