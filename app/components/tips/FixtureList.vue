<script setup lang="ts">
import type { Tip } from "~/types/tip";
import { LIST_ROW_AFTER, listRowIndex, listHasBetLine } from "~/utils/promotions";
import { leagueHubPath } from "~/utils/hubs";
import { leagueSlug } from "~/utils/sitemap";
// Fixture list: day headings, then one panel per day with competition sub-headings and hairline-divided rows.
// Promotions (client-loaded, after hydration): ONE quiet "Bet these tips at <partner>" line under the list when it has
// open tips (never a link per row), and at most one sponsored row after the 8th fixture when the admin switched list
// rows on (never for VIPs). `promos=false` opts out (pages that already carry an offer line, locked teasers).
// Tipster lists pass `house=false`: rows are not links (tipster tips have no house tip page), there is no Predict button
// and league sub-headings do not link to the house league hubs.
const props = withDefaults(defineProps<{ tips: Tip[]; predicted?: Set<string>; order?: "asc" | "desc"; groupByDay?: boolean; dayLevel?: 2 | 3; marketing?: boolean; hideVip?: boolean; promos?: boolean; house?: boolean }>(), { order: "asc", groupByDay: true, dayLevel: 2, promos: true, house: true });
const emit = defineEmits<{ predict: [Tip] }>();
// League sub-headings link to the league hub (/tips/league/<slug>) when the league has a free tip in the list (hubs
// list free tips, so a VIP-only league would 404) and the list is not already on that hub.
const route = useRoute();
function leagueLink(lg: { name: string; items: Tip[] }): string | null {
  // a name that slugs to nothing (no Latin letters or digits) has no hub URL
  if (!props.house || !lg.name || !leagueSlug(lg.name) || !lg.items.some((t) => !t.isVip)) return null;
  const to = leagueHubPath(lg.name);
  return route.path === to ? null : to;
}
// Day headings use the visitor's calendar days once mounted (GMT days in the server HTML and during hydration).
const tz = useViewerTimeZone();
const groups = computed(() => {
  const dir = props.order === "asc" ? 1 : -1;
  const sorted = [...props.tips].sort((a, b) => dir * (+new Date(a.kickoffTime) - +new Date(b.kickoffTime)));
  const days: { label: string; leagues: { name: string; country?: string; items: Tip[] }[] }[] = [];
  for (const t of sorted) {
    const label = props.groupByDay ? dayGroup(new Date(t.kickoffTime), now.value ?? Date.now(), tz.value) : "";
    let day = days[days.length - 1];
    if (!day || day.label !== label) { day = { label, leagues: [] }; days.push(day); }
    let lg = day.leagues.find((l) => l.name === t.league);
    if (!lg) { lg = { name: t.league, country: t.country, items: [] }; day.leagues.push(lg); }
    lg.items.push(t);
  }
  return days;
});

const auth = useAuthStore();
const uid = useId();
// "now" as the fixture rows use it for "Live": null until mounted, then refreshed once a minute. The bet line needs
// at least one tip still before kickoff (a list of started or settled tips gets none).
const now = ref<number | null>(null);
let nowTimer: ReturnType<typeof setInterval> | undefined;
onMounted(() => { now.value = Date.now(); nowTimer = setInterval(() => (now.value = Date.now()), 60_000); });
onBeforeUnmount(() => clearInterval(nowTimer));
const hasOpen = computed(() => listHasBetLine(props.tips, now.value));
const bet = usePromotions("tip_line", { key: `promo:tip_line:list:${uid}`, enabled: () => !!props.promos && hasOpen.value });
const betAt = computed(() => bet.items.value[0] ?? null);
const row = usePromotions("list_row", { key: `promo:list_row:${uid}`, enabled: () => !!props.promos && props.tips.length > LIST_ROW_AFTER });
const mounted = ref(false);
onMounted(() => (mounted.value = true));
// position of each tip in display order, and the row the sponsored row follows (-1 = none)
const flat = computed(() => { const m = new Map<string, number>(); let i = 0; for (const d of groups.value) for (const l of d.leagues) for (const t of l.items) m.set(t.id, i++); return m; });
const slot = computed(() => (mounted.value ? listRowIndex({ total: props.tips.length, enabled: row.items.value.length > 0, isVip: !!auth.hasActiveVip, hasItem: !!row.items.value[0] }) : -1));
</script>
<template>
  <div class="space-y-6" data-slot="fixtures">
    <section v-for="(d, di) in groups" :key="d.label + di" :aria-label="d.label || 'Fixtures'">
      <component :is="`h${dayLevel}`" v-if="d.label" class="mb-2 font-display text-xl">{{ d.label }}</component>
      <div class="fx-panel overflow-hidden rounded-card border border-line bg-surface">
        <div v-for="(lg, li) in d.leagues" :key="lg.name" :class="li ? 'border-t border-line' : ''">
          <p class="flex items-baseline gap-2 bg-surface2 px-3 py-1.5 text-sm sm:px-4"><NuxtLink v-if="leagueLink(lg)" :to="leagueLink(lg)!" class="-my-3 inline-flex min-h-tap items-center font-semibold underline-offset-2 hover:underline">{{ lg.name }}</NuxtLink><span v-else class="font-semibold">{{ lg.name }}</span><span v-if="lg.country" class="text-xs text-muted">{{ lg.country }}</span></p>
          <ul class="divide-y divide-line">
            <template v-for="t in lg.items" :key="t.id">
              <li><TipsFixtureRow :tip="t" :heading-level="dayLevel === 2 ? 3 : 4" v-bind="{ ...(marketing ? { marketing: true } : {}), ...(hideVip ? { hideVip: true } : {}), ...(house ? {} : { link: false, predictable: false }) }" :predicted="predicted?.has(t.id)" @predict="emit('predict', $event)" /><slot name="after" :tip="t" /></li>
              <li v-if="slot >= 0 && flat.get(t.id) === slot && row.items.value[0]"><PromoSponsoredRow :item="row.items.value[0]" :href="row.href(row.items.value[0])" /></li>
            </template>
          </ul>
        </div>
      </div>
    </section>
    <PromoListBetLine v-if="betAt && hasOpen" :item="betAt" :href="bet.href(betAt)" class="-mt-4" />
  </div>
</template>
