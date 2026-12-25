<script setup lang="ts">
import type { TipFilters, DayOption, LeagueFacet } from "~/utils/tipFilters";
import { dayLabel, dayLong, dateBounds, ymd, activeFilterCount } from "~/utils/tipFilters";
import { createSearchInput, SEARCH_MAX } from "~/utils/searchInput";
// Tips browser controls: Upcoming | Results tabs, a day strip with a date picker, a sticky bar (league, Free/VIP,
// team search; a Filters sheet on phones), Results quick chips, then removable active-filter chips with the count.
// Everything applies at once; the parent keeps the state in the URL.
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  filters: TipFilters; days: DayOption[]; dayCounts: Record<string, number> | null; countsKnown: boolean;
  leagues: LeagueFacet[]; leagueCountsKnown?: boolean; total: number | null; refreshing: boolean; hideAccess?: boolean; now: number; controls: string;
}>();
const emit = defineEmits<{ set: [Partial<TipFilters>, ("push" | "replace")?]; clear: []; picker: [boolean] }>();
const set = (p: Partial<TipFilters>, mode?: "push" | "replace") => emit("set", p, mode);

// --- tabs (WAI-ARIA tabs: arrow keys move and select) ---
const tabs = [{ key: "upcoming", label: "Upcoming" }, { key: "results", label: "Results" }] as const;
const tabEls = ref<HTMLElement[]>([]);
function onTabKey(e: KeyboardEvent) {
  const i = tabs.findIndex((t) => t.key === props.filters.tab);
  const j = ["ArrowRight", "ArrowLeft"].includes(e.key) ? 1 - i : e.key === "Home" ? 0 : e.key === "End" ? 1 : -1;
  if (j < 0) return;
  e.preventDefault();
  set({ tab: tabs[j].key });
  nextTick(() => tabEls.value[j]?.focus());
}

// --- day strip ---
const today = computed(() => ymd(props.now));
const customDay = computed(() => (props.filters.day && !props.days.some((d) => d.key === props.filters.day) ? props.filters.day : ""));
const bounds = computed(() => dateBounds(props.filters.tab, props.now));
const countFor = (k: string) => props.dayCounts?.[k] ?? 0;
const plural = (n: number) => `${n} ${n === 1 ? "tip" : "tips"}`;
const dayAria = (d: DayOption) => (props.countsKnown ? `${d.long}, ${countFor(d.key) ? plural(countFor(d.key)) : "no tips"}` : d.long);
const strip = ref<HTMLElement | null>(null);
function revealDay() {
  const el = strip.value?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (el && strip.value) strip.value.scrollLeft = Math.max(0, el.offsetLeft - strip.value.offsetLeft - 16);
}
onMounted(revealDay);
watch(() => [props.filters.day, props.filters.tab], () => nextTick(revealDay));
function openPicker(e: Event) {
  const el = e.target as HTMLInputElement & { showPicker?: () => void };
  try { el.showPicker?.(); } catch { /* not allowed here: the native control still opens on tap */ }
}
function onDate(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  if (!v) return;
  set({ day: v, tab: v < today.value ? "results" : v > today.value ? "upcoming" : props.filters.tab });
}

// --- team search: debounced 300 ms, from 2 characters; clearing, Enter and Escape apply at once ---
const text = ref(props.filters.q);
const search = createSearchInput((q) => set({ q }, "replace"));
search.sync(props.filters.q);
// back/forward, a removed chip or Clear all changed the search: the field follows the URL
watch(() => props.filters.q, (q) => { if (q !== search.applied) { search.sync(q); text.value = q; } });
onBeforeUnmount(() => search.cancel());
const searchEl = ref<HTMLInputElement | null>(null);
function clearSearch() { text.value = ""; search.clear(); }
const typing = ref(false);
watch(() => props.refreshing, (r) => { if (!r) typing.value = false; });
function onInput() { typing.value = true; search.input(text.value); }

// --- league popover (desktop) and filters sheet (phones) ---
const leagueOpen = ref(false);
const pop = ref<HTMLElement | null>(null);
const leagueBtn = ref<HTMLElement | null>(null);
const popId = useId();
function closePop(focus = true) { leagueOpen.value = false; if (focus) leagueBtn.value?.focus(); }
function onDocDown(e: PointerEvent) { if (leagueOpen.value && pop.value && !pop.value.contains(e.target as Node)) closePop(false); }
watch(leagueOpen, async (o) => {
  if (!import.meta.client) return;
  if (o) { document.addEventListener("pointerdown", onDocDown); await nextTick(); pop.value?.querySelector<HTMLElement>("input")?.focus(); }
  else document.removeEventListener("pointerdown", onDocDown);
});
onBeforeUnmount(() => { if (import.meta.client) document.removeEventListener("pointerdown", onDocDown); });
const sheet = ref(false);
// league counts are fetched only while a picker is open
watch(() => leagueOpen.value || sheet.value, (o) => emit("picker", o));
const sheetCount = computed(() => [props.filters.league, props.hideAccess ? "" : props.filters.access].filter(Boolean).length);
const accesses = [["", "All"], ["free", "Free"], ["vip", "VIP"]] as const;
const results = [["", "All"], ["won", "Won"], ["lost", "Lost"], ["void", "Void"]] as const;

// --- active filters ---
const chips = computed(() => {
  const f = props.filters;
  const out: { key: string; label: string; patch: Partial<TipFilters> }[] = [];
  if (f.day) out.push({ key: "day", label: dayLabel(f.day, props.now), patch: { day: "" } });
  if (f.league) out.push({ key: "league", label: f.league, patch: { league: "" } });
  if (f.access && !props.hideAccess) out.push({ key: "access", label: f.access === "vip" ? "VIP tips" : "Free tips", patch: { access: "" } });
  if (f.result) out.push({ key: "result", label: f.result[0].toUpperCase() + f.result.slice(1), patch: { result: "" } });
  if (f.q) out.push({ key: "q", label: `“${f.q}”`, patch: { q: "" } });
  return out;
});
const countLabel = computed(() => (props.total === null ? "" : plural(props.total)));
const any = computed(() => activeFilterCount(props.filters) > 0);
function clearAll() { text.value = ""; search.sync(""); emit("clear"); }
</script>

<template>
  <!-- display: contents so the sticky bar sticks within the whole list column, not just this block -->
  <div class="contents">
    <div role="tablist" aria-label="Tips" class="seg-group grid-cols-2 sm:w-80" @keydown="onTabKey">
      <button v-for="t in tabs" :id="`tab-${t.key}`" :key="t.key" ref="tabEls" type="button" role="tab" class="seg" :aria-selected="filters.tab === t.key" :tabindex="filters.tab === t.key ? 0 : -1" :aria-controls="controls" @click="set({ tab: t.key })">{{ t.label }}</button>
    </div>

    <div class="mt-3 flex items-center gap-2">
      <div ref="strip" role="group" :aria-label="filters.tab === 'upcoming' ? 'Match day' : 'Result day'" class="chip-scroll -ml-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pb-0.5 pl-4 sm:ml-0 sm:pl-0">
        <button type="button" class="day-chip" :aria-pressed="!filters.day" @click="set({ day: '' })">{{ filters.tab === "upcoming" ? "All upcoming" : "All results" }}</button>
        <button v-for="d in days" :key="d.key" type="button" class="day-chip" :aria-pressed="filters.day === d.key" :data-empty="countsKnown && !countFor(d.key)" :aria-label="dayAria(d)" @click="set({ day: d.key })">{{ d.label }}</button>
        <button v-if="customDay" type="button" class="day-chip" aria-pressed="true" :aria-label="dayLong(customDay)">{{ dayLabel(customDay, now) }}</button>
      </div>
      <label class="chip relative shrink-0 cursor-pointer px-3" title="Pick a date">
        <UiIcon name="calendar" :size="18" />
        <input type="date" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" :min="bounds.min" :max="bounds.max" :value="filters.day" aria-label="Pick a date" @click="openPicker" @change="onDate" />
      </label>
    </div>

    <div class="filter-bar mt-3">
      <div class="flex items-center gap-2">
        <div ref="pop" class="relative hidden sm:block">
          <button ref="leagueBtn" type="button" class="chip max-w-[14rem] whitespace-nowrap" :aria-expanded="leagueOpen" aria-haspopup="dialog" :aria-controls="popId" @click="leagueOpen = !leagueOpen">
            <span class="truncate">{{ filters.league || "All leagues" }}</span><UiIcon name="chevronDown" :size="16" class="shrink-0" />
          </button>
          <div v-if="leagueOpen" :id="popId" role="dialog" aria-label="Choose a league" class="card absolute left-0 top-full z-40 mt-2 w-80 p-3 shadow-lg" @keydown.esc.stop="closePop()">
            <TipsLeagueList :leagues="leagues" :selected="filters.league" :counts-known="!!leagueCountsKnown" @select="(v: string) => { set({ league: v }); closePop(); }" />
          </div>
        </div>
        <div v-if="!hideAccess" role="radiogroup" aria-label="Access" class="seg-group hidden grid-cols-3 p-0.5 sm:grid">
          <button v-for="a in accesses" :key="a[0]" type="button" role="radio" class="seg min-h-[38px] px-3" :aria-checked="filters.access === a[0]" @click="set({ access: a[0] })">{{ a[1] }}</button>
        </div>
        <div class="relative min-w-0 flex-1">
          <label for="tip-search" class="sr-only">Search teams</label>
          <UiIcon name="search" :size="18" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input id="tip-search" ref="searchEl" v-model="text" type="search" enterkeyhint="search" :maxlength="SEARCH_MAX" class="input tip-search pl-10 pr-20" placeholder="Search teams" autocomplete="off" spellcheck="false" @input="onInput" @keydown.enter.prevent="search.submit(text)" @keydown.esc.prevent="clearSearch" />
          <UiIcon v-if="refreshing && typing" name="loader" :size="16" class="absolute right-11 top-1/2 -translate-y-1/2 animate-spin text-muted" aria-hidden="true" />
          <button v-if="text" type="button" class="absolute right-1 top-1/2 inline-flex min-h-[40px] min-w-[40px] -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-surface2 hover:text-fg" aria-label="Clear search" @click="clearSearch(); searchEl?.focus()"><UiIcon name="x" :size="18" /></button>
        </div>
        <button type="button" class="chip shrink-0 sm:hidden" aria-haspopup="dialog" :aria-label="sheetCount ? `Filters, ${sheetCount} active` : 'Filters'" @click="sheet = true">
          <UiIcon name="sliders" :size="18" /><span>Filters</span><span v-if="sheetCount" class="rounded-full bg-primary px-1.5 text-xs text-primary-on" aria-hidden="true">{{ sheetCount }}</span>
        </button>
      </div>
    </div>

    <div v-if="filters.tab === 'results'" role="group" aria-label="Result" class="mt-3 flex gap-2">
      <button v-for="r in results" :key="r[0]" type="button" class="chip" :aria-pressed="filters.result === r[0]" @click="set({ result: r[0] })">{{ r[1] }}</button>
    </div>

    <div class="mt-3 flex min-h-[36px] flex-wrap items-center gap-2">
      <p class="mr-1 text-sm font-semibold tabular-nums" role="status" aria-live="polite" aria-atomic="true">{{ countLabel }}</p>
      <button v-for="c in chips" :key="c.key" type="button" class="filter-chip" :aria-label="`Remove filter: ${c.label}`" @click="c.key === 'q' ? clearSearch() : set(c.patch)">
        <span class="max-w-[12rem] truncate">{{ c.label }}</span><UiIcon name="x" :size="14" class="text-muted" />
      </button>
      <button v-if="any" type="button" class="min-h-[36px] rounded-lg px-1.5 text-sm font-semibold text-primary hover:underline" @click="clearAll">Clear all</button>
    </div>

    <UiModal :open="sheet" title="Filters" @close="sheet = false">
      <fieldset v-if="!hideAccess">
        <legend class="label">Access</legend>
        <div role="radiogroup" aria-label="Access" class="seg-group grid-cols-3">
          <button v-for="a in accesses" :key="a[0]" type="button" role="radio" class="seg" :aria-checked="filters.access === a[0]" @click="set({ access: a[0] })">{{ a[1] }}</button>
        </div>
      </fieldset>
      <div :class="hideAccess ? '' : 'mt-5'">
        <p class="label">League</p>
        <TipsLeagueList :leagues="leagues" :selected="filters.league" :counts-known="!!leagueCountsKnown" @select="(v: string) => set({ league: v })" />
      </div>
      <UiButton class="mt-4 w-full" @click="sheet = false">{{ total === null ? "Done" : `Show ${countLabel}` }}</UiButton>
    </UiModal>
  </div>
</template>
