<script setup lang="ts">
// Shared create/edit form: two columns on large screens, a live preview of the public match card, sticky save bar.
import LeagueAutocomplete from "~/components/tips/LeagueAutocomplete.vue";
import QuickPickSelector from "~/components/tips/QuickPickSelector.vue";
import type { Tip } from "~/types/tip";
import { splitTeams, validateDraft, emptyDraft, type DraftField } from "~/utils/tipDrafts";
import { marketOptions } from "~/utils/picks";
import type { Suggestion } from "~/composables/useAdminPosting";
// `blockPast`: creating (not editing) - a kickoff in the past is refused, as the API does.
const props = defineProps<{ form: any; saving?: boolean; submitLabel: string; showStatus?: boolean; showSchedule?: boolean; blockPast?: boolean }>();
const scheduled = ref(!!props.form.publishAt);
watch(scheduled, (on) => { if (!on) props.form.publishAt = ""; });
const emit = defineEmits<{ submit: [] }>();
const f = props.form;
// teams are separate fields (required, different), stored as "Home vs Away"
const initial = splitTeams(f.match || "") ?? [f.match || "", ""];
const home = ref(initial[0]);
const away = ref(initial[1]);
watch(() => f.match, (m) => { const t = splitTeams(m || ""); if (t && (t[0] !== home.value || t[1] !== away.value)) { home.value = t[0]; away.value = t[1]; } });
watch([home, away], () => { f.match = home.value || away.value ? `${home.value.trim()} vs ${away.value.trim()}` : ""; });
function onTeam(side: "home" | "away", s: Suggestion) {
  (side === "home" ? home : away).value = s.value;
  if (!f.league && s.league) { f.league = s.league; if (s.country) { f.country = s.country; countryLocked.value = true; } }
}
// the same rules as quick post and the grid (and the API): teams required and different, odds, a future kickoff
const tried = ref(false);
const problems = computed(() => {
  const issues = validateDraft(emptyDraft({ home: home.value, away: away.value, league: f.league, pick: f.pick, odds: String(f.odds ?? ""), kickoff: f.kickoffTime }));
  return issues.filter((i) => props.blockPast || i.message !== "Kickoff is in the past");
});
// before the first save, only the problems worth knowing while typing are shown (past kickoff, same team twice)
const LIVE = ["Kickoff is in the past", "Kickoff time is not valid", "Home and away are the same team"];
const msg = (field: DraftField) => problems.value.find((i) => i.field === field && (tried.value || LIVE.includes(i.message)))?.message;
function submit() {
  tried.value = true;
  const first = problems.value[0];
  if (first) {
    const ids: Partial<Record<DraftField, string>> = { home: "tf-home", away: "tf-away", kickoff: "ko", odds: "odds" };
    document.getElementById(ids[first.field as DraftField] ?? "")?.focus();
    return;
  }
  emit("submit");
}
const kickoffReadback = computed(() => {
  const d = f.kickoffTime ? new Date(f.kickoffTime + ":00Z") : null;
  if (!d || Number.isNaN(+d)) return "";
  const gmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const local = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  const offset = -new Date().getTimezoneOffset();
  return offset ? `${gmt} GMT (${local} on this device, ${tz})` : `${gmt} GMT`;
});
const markets = computed(() => marketOptions(f.category || ""));
const countryLocked = ref(!!f.country);
watch(() => f.country, (c) => { if (c && !countryLocked.value) countryLocked.value = true; }, { once: true });
const preview = computed<Tip>(() => ({
  id: "preview", match: f.match || "Home team vs Away team", league: f.league || "League", pick: f.pick || "Pick", category: f.category, odds: Number(f.odds) || 0,
  country: f.country, reasoning: f.reasoning, kickoffTime: f.kickoffTime ? new Date(f.kickoffTime + "Z").toISOString() : new Date().toISOString(),
  status: f.status || "pending", resultNotes: null, isVip: f.isVip, homeScore: null, awayScore: null, createdBy: { id: "" }, createdAt: "", updatedAt: "",
}) as any);
</script>
<template>
  <form class="pb-20" novalidate @submit.prevent="submit">
    <div v-if="tried && problems.length" class="mb-4 rounded-card border border-line bg-surface p-3 text-sm" role="alert">
      <p class="font-semibold text-lost">Fix {{ problems.length === 1 ? "this" : "these" }} before saving:</p>
      <ul class="mt-1 list-inside list-disc text-lost"><li v-for="(p, i) in problems" :key="i">{{ p.message }}</li></ul>
    </div>
    <div class="grid gap-5 lg:grid-cols-2">
      <section class="card card-pad space-y-4" aria-label="Match">
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <AdminComboInput v-model="home" type="team" label="Home team" input-id="tf-home" placeholder="Liverpool" :invalid="!!msg('home')" :describedby="msg('home') ? 'tf-home-e' : undefined" @select="(s: Suggestion) => onTeam('home', s)" />
            <p v-if="msg('home')" id="tf-home-e" class="error-message">{{ msg("home") }}</p>
          </div>
          <div>
            <AdminComboInput v-model="away" type="team" label="Away team" input-id="tf-away" placeholder="Manchester City" :invalid="!!msg('away')" :describedby="msg('away') ? 'tf-away-e' : undefined" @select="(s: Suggestion) => onTeam('away', s)" />
            <p v-if="msg('away')" id="tf-away-e" class="error-message">{{ msg("away") }}</p>
          </div>
        </div>
        <LeagueAutocomplete v-model="f.league" label="League" placeholder="Start typing a league" required @update:country="(c: string) => { f.country = c; countryLocked = true; }" @league-selected="(l: any) => { f.country = l.country; countryLocked = true; }" />
        <div>
          <UiFormField v-model="f.country" label="Country" :disabled="countryLocked" />
          <button v-if="countryLocked" type="button" class="mt-1 text-sm font-semibold text-primary underline" @click="countryLocked = false">Edit country</button>
        </div>
        <div>
          <label for="ko" class="label">Kickoff (GMT)</label>
          <input id="ko" v-model="f.kickoffTime" type="datetime-local" class="input" :class="msg('kickoff') ? 'input-error' : ''" required :aria-invalid="!!msg('kickoff') || undefined" aria-describedby="ko-help ko-e" />
          <p id="ko-help" class="mt-1 text-xs text-muted">Enter the time in GMT (Accra time).<template v-if="kickoffReadback"> <span class="font-semibold text-fg">{{ kickoffReadback }}</span></template></p>
          <p v-if="msg('kickoff')" id="ko-e" class="error-message">{{ msg("kickoff") }}</p>
        </div>
        <fieldset v-if="showSchedule">
          <legend class="label">Publish</legend>
          <div class="seg-group grid-cols-2 sm:w-72" role="radiogroup" aria-label="When to publish">
            <button type="button" role="radio" class="seg" :aria-checked="!scheduled" @click="scheduled = false">Now</button>
            <button type="button" role="radio" class="seg" :aria-checked="scheduled" @click="scheduled = true">Schedule</button>
          </div>
          <div v-if="scheduled" class="mt-3">
            <label for="pub" class="label">Publish at (GMT)</label>
            <input id="pub" v-model="f.publishAt" type="datetime-local" class="input" required />
            <p class="mt-1 text-xs text-muted">The tip stays hidden from the site until then. It must be before kickoff.</p>
          </div>
        </fieldset>
      </section>
      <section class="card card-pad space-y-4" aria-label="Pick">
        <QuickPickSelector v-model="f.pick" v-model:category="f.category" label="Betting pick" placeholder="e.g. Both teams to score" />
        <div>
          <label for="tf-market" class="label">Market <span class="font-normal text-muted">(set from the pick, change if needed)</span></label>
          <select id="tf-market" v-model="f.category" class="input">
            <option value="">Choose a market</option>
            <option v-for="m in markets" :key="m" :value="m">{{ m }}</option>
          </select>
        </div>
        <div>
          <label for="odds" class="label">Odds</label>
          <input id="odds" v-model="f.odds" type="text" inputmode="decimal" class="input w-32 tabular-nums" :class="msg('odds') ? 'input-error' : ''" placeholder="1.85" required :aria-invalid="!!msg('odds') || undefined" :aria-describedby="msg('odds') ? 'odds-e' : undefined" />
          <p v-if="msg('odds')" id="odds-e" class="error-message">{{ msg("odds") }}</p>
        </div>
        <label class="flex min-h-tap items-center justify-between gap-3"><span><span class="block font-semibold">VIP tip</span><span class="block text-xs text-muted">Only VIP members see the pick and reasoning</span></span><input v-model="f.isVip" type="checkbox" role="switch" class="switch" /></label>
        <div v-if="showStatus">
          <label for="st" class="label">Status</label>
          <select id="st" v-model="f.status" class="input"><option value="pending">Pending</option><option value="won">Won</option><option value="lost">Lost</option><option value="void">Void</option></select>
          <p class="mt-1 text-xs text-muted">Use Settle for results: it also scores predictions.</p>
        </div>
        <div>
          <label for="rs" class="label">Reasoning</label>
          <textarea id="rs" v-model="f.reasoning" rows="5" class="input" placeholder="Why this pick, in two or three sentences" />
        </div>
      </section>
    </div>
    <section class="mt-6 max-w-md" aria-label="Preview">
      <h2 class="mb-2 font-sans text-sm font-semibold text-muted">Preview of the public card</h2>
      <div class="fx-panel overflow-hidden rounded-card border border-line bg-surface"><p class="bg-surface2 px-4 py-1.5 text-sm font-semibold">{{ preview.league }}</p><TipsFixtureRow :tip="preview" :link="false" /></div>
    </section>
    <div class="action-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:left-52">
      <div class="mx-auto flex max-w-[1400px] justify-end gap-2 px-4 py-3 sm:px-6">
        <UiButton variant="secondary" to="/admin/tips">Cancel</UiButton>
        <UiButton type="submit" :loading="saving">{{ submitLabel }}</UiButton>
      </div>
    </div>
  </form>
</template>
