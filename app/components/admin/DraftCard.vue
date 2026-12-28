<script setup lang="ts">
import type { TipDraft, DraftIssue, DraftField } from "~/utils/tipDrafts";
import type { Suggestion } from "~/composables/useAdminPosting";
import { marketOptions } from "~/utils/picks";
// One tip draft as a card: a summary that reads like the public fixture row, and the fields to correct it.
// Problems are listed on the card and next to each field. Fields open automatically when there is an error.
interface TeamState { value: string; candidates: string[]; isNew: boolean; needsReview: boolean }
type NameField = "home" | "away" | "league";
const props = defineProps<{ draft: TipDraft; issues: DraftIssue[]; title: string; removable?: boolean; showSchedule?: boolean; source?: string; startOpen?: boolean; teams?: Partial<Record<NameField, TeamState>>; needsConfirm?: boolean }>();
const emit = defineEmits<{ change: [Partial<TipDraft>]; remove: []; confirmTeam: [NameField, string]; confirmNames: [] }>();
const sides = computed(() => (["home", "away", "league"] as const).filter((s) => props.teams?.[s] && (props.teams[s]!.needsReview || props.teams[s]!.isNew)));
const sideLabel: Record<NameField, string> = { home: "Home team", away: "Away team", league: "League" };
const uid = useId();
const errors = computed(() => props.issues.filter((i) => i.level === "error"));
const warnings = computed(() => props.issues.filter((i) => i.level === "warning"));
const editing = ref(props.startOpen || errors.value.length > 0);
watch(() => errors.value.length, (n, o) => { if (n > (o ?? 0)) editing.value = true; });
// only errors mark a field red; warnings ("check the kickoff") stay in the card's list
const fieldMsg = (f: DraftField) => props.issues.find((i) => i.field === f && i.level === "error")?.message;
const fid = (f: string) => `${uid}-${f}`;
const set = (patch: Partial<TipDraft>) => emit("change", patch);
function onTeam(side: "home" | "away", s: Suggestion) {
  set({ [side]: s.value, ...(!props.draft.league && s.league ? { league: s.league, country: s.country ?? "" } : {}) } as Partial<TipDraft>);
}
const kickoffLabel = computed(() => {
  const d = props.draft.kickoff ? new Date(props.draft.kickoff + ":00Z") : null;
  return d && !Number.isNaN(+d) ? new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d) + " GMT" : "No kickoff";
});
</script>

<template>
  <article class="card overflow-hidden" :aria-labelledby="`${uid}-t`">
    <header class="flex items-start gap-3 px-4 py-3">
      <div class="min-w-0 flex-1">
        <p :id="`${uid}-t`" class="text-xs font-semibold text-muted">{{ title }}<template v-if="draft.league"> · {{ draft.league }}</template></p>
        <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-semibold" :class="draft.home || draft.away ? '' : 'text-muted'">
          {{ draft.home || "Home" }}<span v-if="teams?.home?.isNew" class="pill bg-info-soft text-info">New team</span>
          <span class="font-normal text-muted">vs</span>
          {{ draft.away || "Away" }}<span v-if="teams?.away?.isNew" class="pill bg-info-soft text-info">New team</span>
        </p>
        <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="tabular-nums">{{ kickoffLabel }}</span>
          <span v-if="draft.pick" class="pick-badge inline-flex overflow-hidden rounded-md border border-line-strong/60 text-xs"><span class="px-1.5 py-0.5 font-semibold">{{ formatPick(draft.pick) }}</span><span v-if="draft.odds" class="border-l border-line-strong/60 px-1.5 py-0.5 tabular-nums text-muted">{{ draft.odds }}</span></span>
          <UiVipBadge v-if="draft.isVip" />
          <span v-else class="text-xs text-muted">Free</span>
          <span v-if="draft.publishAt" class="pill bg-info-soft text-info"><UiIcon name="clock" :size="12" />Scheduled</span>
        </p>
      </div>
      <button type="button" class="btn btn-ghost min-h-tap min-w-tap shrink-0 px-2" :aria-expanded="editing" :aria-controls="`${uid}-f`" @click="editing = !editing"><UiIcon name="edit" :size="16" /><span class="sr-only sm:not-sr-only">{{ editing ? "Done" : "Edit" }}</span></button>
      <button v-if="removable" type="button" class="btn btn-ghost min-h-tap min-w-tap shrink-0 px-2 text-lost" :aria-label="`Remove ${title}`" @click="emit('remove')"><UiIcon name="trash" :size="16" /></button>
    </header>
    <div v-for="side in sides" :key="side" class="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5" role="group" :aria-label="`${sideLabel[side]} check, ${title}`">
      <p class="w-full text-sm sm:w-auto"><span class="text-muted">{{ sideLabel[side] }}:</span> <strong>{{ teams![side]!.value }}</strong></p>
      <template v-if="teams![side]!.needsReview">
        <button v-for="c in teams![side]!.candidates" :key="c" type="button" class="chip" @click="emit('confirmTeam', side, c)"><span>Did you mean <strong>{{ c }}</strong>?</span></button>
        <button type="button" class="chip" @click="emit('confirmTeam', side, teams![side]!.value)">Keep “{{ teams![side]!.value }}”{{ teams![side]!.isNew ? (side === "league" ? " as a new league" : " as a new team") : "" }}</button>
      </template>
      <span v-else class="inline-flex items-center gap-1 text-sm text-won"><UiIcon name="check" :size="14" />Confirmed</span>
    </div>
    <div v-if="needsConfirm" class="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
      <p class="text-sm">Some names on this line are new to us.</p>
      <button type="button" class="chip" @click="emit('confirmNames')">Use the names as typed</button>
    </div>
    <ul v-if="issues.length" class="space-y-1 border-t border-line px-4 py-2 text-sm" :aria-label="`Problems in ${title}`">
      <li v-for="(i, n) in errors" :key="'e' + n" class="flex items-start gap-1.5 text-lost"><UiIcon name="circleAlert" :size="16" class="mt-0.5 shrink-0" />{{ i.message }}</li>
      <li v-for="(i, n) in warnings" :key="'w' + n" class="flex items-start gap-1.5 text-warning"><UiIcon name="alert" :size="16" class="mt-0.5 shrink-0" />{{ i.message }}</li>
    </ul>
    <p v-if="source" class="border-t border-line px-4 py-1.5 font-mono text-xs text-muted">{{ source }}</p>
    <div v-show="editing" :id="`${uid}-f`" class="grid gap-3 border-t border-line p-4 sm:grid-cols-2">
      <div>
        <AdminComboInput :model-value="draft.home" type="team" label="Home team" :input-id="fid('home')" :invalid="!!fieldMsg('home')" :describedby="fieldMsg('home') ? fid('home-e') : undefined" @update:model-value="(v: string) => set({ home: v })" @select="(s: Suggestion) => onTeam('home', s)" />
        <p v-if="fieldMsg('home')" :id="fid('home-e')" class="error-message">{{ fieldMsg("home") }}</p>
      </div>
      <div>
        <AdminComboInput :model-value="draft.away" type="team" label="Away team" :input-id="fid('away')" :invalid="!!fieldMsg('away')" :describedby="fieldMsg('away') ? fid('away-e') : undefined" @update:model-value="(v: string) => set({ away: v })" @select="(s: Suggestion) => onTeam('away', s)" />
        <p v-if="fieldMsg('away')" :id="fid('away-e')" class="error-message">{{ fieldMsg("away") }}</p>
      </div>
      <div>
        <AdminComboInput :model-value="draft.league" type="league" label="League" :input-id="fid('league')" :invalid="!!fieldMsg('league')" :describedby="fieldMsg('league') ? fid('league-e') : undefined" @update:model-value="(v: string) => set({ league: v })" @select="(s: Suggestion) => set({ league: s.value, ...(s.country ? { country: s.country } : {}) })" />
        <p v-if="fieldMsg('league')" :id="fid('league-e')" class="error-message">{{ fieldMsg("league") }}</p>
      </div>
      <div>
        <label :for="fid('kickoff')" class="label">Kickoff (GMT)</label>
        <input :id="fid('kickoff')" type="datetime-local" class="input" :class="fieldMsg('kickoff') ? 'input-error' : ''" :value="draft.kickoff" :aria-invalid="!!fieldMsg('kickoff') || undefined" :aria-describedby="fieldMsg('kickoff') ? fid('kickoff-e') : undefined" @input="set({ kickoff: ($event.target as HTMLInputElement).value })" />
        <p v-if="fieldMsg('kickoff')" :id="fid('kickoff-e')" class="error-message">{{ fieldMsg("kickoff") }}</p>
      </div>
      <div>
        <AdminComboInput :model-value="draft.pick" type="pick" label="Pick" :input-id="fid('pick')" :invalid="!!fieldMsg('pick')" :describedby="fieldMsg('pick') ? fid('pick-e') : undefined" @update:model-value="(v: string) => set({ pick: v })" @select="(s: Suggestion) => set({ pick: s.value, ...(s.category ? { category: s.category } : {}) })" />
        <p v-if="fieldMsg('pick')" :id="fid('pick-e')" class="error-message">{{ fieldMsg("pick") }}</p>
      </div>
      <div>
        <label :for="fid('category')" class="label">Market</label>
        <select :id="fid('category')" class="input" :value="draft.category" @change="set({ category: ($event.target as HTMLSelectElement).value })">
          <option value="">Choose a market</option>
          <option v-for="m in marketOptions(draft.category)" :key="m" :value="m">{{ m }}</option>
        </select>
      </div>
      <div>
        <label :for="fid('odds')" class="label">Odds</label>
        <input :id="fid('odds')" type="text" inputmode="decimal" enterkeyhint="done" class="input tabular-nums" :class="fieldMsg('odds') ? 'input-error' : ''" :value="draft.odds" autocomplete="off" aria-required="true" :aria-invalid="!!fieldMsg('odds') || undefined" :aria-describedby="fieldMsg('odds') ? fid('odds-e') : undefined" @input="set({ odds: ($event.target as HTMLInputElement).value })" />
        <p v-if="fieldMsg('odds')" :id="fid('odds-e')" class="error-message">{{ fieldMsg("odds") }}</p>
      </div>
      <label class="flex min-h-tap items-center justify-between gap-3 self-end rounded-lg border border-line px-3">
        <span class="font-semibold">VIP tip</span>
        <input type="checkbox" role="switch" class="switch" :checked="draft.isVip" @change="set({ isVip: ($event.target as HTMLInputElement).checked })" />
      </label>
      <div v-if="showSchedule" class="sm:col-span-2">
        <label :for="fid('publishAt')" class="label">Publish at (GMT) <span class="font-normal text-muted">empty = now</span></label>
        <input :id="fid('publishAt')" type="datetime-local" class="input" :class="fieldMsg('publishAt') ? 'input-error' : ''" :value="draft.publishAt" :aria-describedby="fieldMsg('publishAt') ? fid('publishAt-e') : undefined" @input="set({ publishAt: ($event.target as HTMLInputElement).value })" />
        <p v-if="fieldMsg('publishAt')" :id="fid('publishAt-e')" class="error-message">{{ fieldMsg("publishAt") }}</p>
      </div>
    </div>
  </article>
</template>
