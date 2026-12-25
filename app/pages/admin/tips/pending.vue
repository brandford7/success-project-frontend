<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Tip } from "~/types/tip";
import { suggestResult, type SettleResult } from "~/utils/settle";
import { splitTeams } from "~/utils/tipDrafts";
// Settle queue, in bulk: enter the final score per row and the suggested result (from score + pick, for common
// full-time markets) appears; confirm it or pick another. "Settle N tips" shows a summary first, then settles them
// in one request and reports each row.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: settle tips", robots: "noindex" });

const api = useApiServices();
const route = useRoute();
const router = useRouter();
const scope = computed(() => (route.query.scope === "all" ? "all" : "past")); // default: the work queue (past kickoff)

const rows = ref<Tip[]>([]);
const loading = ref(true);
const failed = ref(false);
type Draft = { chosen: "" | SettleResult; home: string; away: string; notes: string; open: boolean; done?: SettleResult; error?: string };
const drafts = reactive<Record<string, Draft>>({});
const confirmOpen = ref(false);
const busy = ref(false);

async function load() {
  loading.value = true; failed.value = false;
  try {
    const r = await api.tips.list({ status: "pending" as any, page: 1, limit: 100 });
    const now = Date.now();
    rows.value = r.data
      .filter((t) => scope.value === "all" || +new Date(t.kickoffTime) < now)
      .sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime)); // oldest first: that is the queue
    for (const t of rows.value) drafts[t.id] ??= { chosen: "", home: "", away: "", notes: "", open: false };
  } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);
watch(scope, load);

const teams = (t: Tip) => (splitTeams(t.match) ?? [t.match, ""]) as [string, string];
const abbr = (t: Tip, i: number) => teams(t)[i].replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
const started = (t: Tip) => +new Date(t.kickoffTime) < Date.now();
function sinceKickoff(t: Tip) {
  const h = Math.floor((Date.now() - +new Date(t.kickoffTime)) / 3600e3);
  return h < 1 ? "Started under an hour ago" : h < 48 ? `Started ${h}h ago` : `Started ${Math.floor(h / 24)} days ago`;
}
const score = (d: Draft) => (d.home !== "" && d.away !== "" ? [Number(d.home), Number(d.away)] as const : null);
// Suggestions: shown at once from the local rules, then replaced by the server's (settle-bulk dryRun) for that score.
const serverSuggest = reactive<Record<string, { status: SettleResult | null }>>({});
const scoreKey = (id: string) => { const d = drafts[id]; return d && score(d) ? `${id}:${d.home}-${d.away}` : ""; };
let dryTimer: ReturnType<typeof setTimeout> | null = null;
let drySeq = 0;
function queueDryRun() {
  if (dryTimer) clearTimeout(dryTimer);
  dryTimer = setTimeout(async () => {
    const list = rows.value.filter((t) => !drafts[t.id]?.done && scoreKey(t.id) && !serverSuggest[scoreKey(t.id)]);
    if (!list.length) return;
    const mine = ++drySeq;
    try {
      const r = await api.adminTips.settleBulk(list.map((t) => { const s = score(drafts[t.id])!; return { tipId: t.id, homeScore: s[0], awayScore: s[1] }; }), true);
      if (mine !== drySeq) return;
      for (const x of r.results ?? []) {
        const d = drafts[x.tipId];
        if (!d || !score(d)) continue;
        serverSuggest[`${x.tipId}:${d.home}-${d.away}`] = { status: (["won", "lost", "void"].includes(String(x.suggestedStatus)) ? x.suggestedStatus : null) as SettleResult | null };
        if (x.alreadySettled) d.error = "Already settled, probably by another admin. Reload the queue.";
      }
    } catch { /* local suggestions stay */ }
  }, 500);
}
onBeforeUnmount(() => { if (dryTimer) clearTimeout(dryTimer); });
function suggestion(t: Tip): { status: SettleResult; reason: string } | null {
  const d = drafts[t.id];
  const s = d && score(d);
  if (!s) return null;
  const local = suggestResult(t.pick, t.category, s[0], s[1], teams(t));
  const srv = serverSuggest[scoreKey(t.id)];
  if (srv) return srv.status ? { status: srv.status, reason: local?.status === srv.status ? local.reason : "checked by the server" } : null;
  return local;
}
const effective = (t: Tip): "" | SettleResult => drafts[t.id]?.chosen || suggestion(t)?.status || "";
function rowProblem(t: Tip): string | null {
  const d = drafts[t.id];
  if (!d || d.done) return null;
  if ((d.home === "") !== (d.away === "")) return "Enter both scores or neither";
  if (d.home !== "" && (!/^\d{1,2}$/.test(d.home) || !/^\d{1,2}$/.test(d.away))) return "Scores are whole numbers";
  const r = effective(t);
  if (r && r !== "void" && !started(t)) return "Only Void before kickoff";
  return null;
}
const batch = computed(() => rows.value.filter((t) => !drafts[t.id]?.done && effective(t) && !rowProblem(t)));
const overridden = (t: Tip) => { const s = suggestion(t); return !!(s && drafts[t.id].chosen && drafts[t.id].chosen !== s.status); };
function setScore(t: Tip, side: "home" | "away", v: string) {
  const d = drafts[t.id];
  d[side] = v.replace(/\D/g, "").slice(0, 2);
  d.error = undefined;
  queueDryRun();
}
function choose(t: Tip, r: SettleResult) { const d = drafts[t.id]; d.chosen = d.chosen === r && suggestion(t)?.status !== r ? "" : r; d.error = undefined; }

async function settleAll() {
  const list = batch.value;
  if (!list.length || busy.value) return; // a second click while settling does nothing
  busy.value = true;
  const items = list.map((t) => {
    const d = drafts[t.id];
    const s = score(d);
    return { id: t.id, status: effective(t) as SettleResult, s, notes: d.notes.trim() };
  });
  const results = new Map<string, { ok: boolean; status?: string; error?: string }>();
  try {
    // rows with a score go in one settle-bulk call with the confirmed status; a Void without a score uses the single endpoint
    const withScore = items.filter((i) => i.s);
    if (withScore.length) {
      try {
        const r = await api.adminTips.settleBulk(withScore.map((i) => ({ tipId: i.id, homeScore: i.s![0], awayScore: i.s![1], status: i.status, ...(i.notes ? { resultNotes: i.notes } : {}) })));
        for (const x of r.results ?? []) results.set(String(x.tipId), { ok: !!x.ok, status: x.status, error: x.alreadySettled ? "Already settled, probably by another admin" : x.error });
        for (const i of withScore) if (!results.has(i.id)) results.set(i.id, { ok: false, error: "No answer for this row" });
      } catch (e: any) {
        if (![404, 405].includes(e?.response?.status)) throw e;
        for (const i of withScore) {
          try { await api.adminTips.settleOne(i.id, { status: i.status, homeScore: i.s![0], awayScore: i.s![1], ...(i.notes ? { resultNotes: i.notes } : {}) }); results.set(i.id, { ok: true, status: i.status }); }
          catch (err) { results.set(i.id, { ok: false, error: apiMessage(err, "Could not settle") }); }
        }
      }
    }
    for (const i of items.filter((x) => !x.s)) {
      try { await api.adminTips.settleOne(i.id, { status: i.status, ...(i.notes ? { resultNotes: i.notes } : {}) }); results.set(i.id, { ok: true, status: i.status }); }
      catch (err) { results.set(i.id, { ok: false, error: apiMessage(err, "Could not settle") }); }
    }
    let ok = 0;
    for (const [id, res] of results) {
      const d = drafts[id];
      if (!d) continue;
      if (res.ok) { d.done = (res.status as SettleResult) || items.find((i) => i.id === id)!.status; d.error = undefined; ok++; }
      else d.error = res.error || "Could not settle";
    }
    const bad = results.size - ok;
    if (ok) toast.success(`${ok} ${ok === 1 ? "tip" : "tips"} settled. Predictions are scored.`);
    if (bad) toast.error(`${bad} could not be settled. See the rows marked in red.`);
    confirmOpen.value = false;
  } catch (e) {
    toast.error(apiMessage(e, "Nothing was settled. Try again."));
  } finally { busy.value = false; }
}
const settledCount = computed(() => rows.value.filter((t) => drafts[t.id]?.done).length);
function clearSettled() { rows.value = rows.value.filter((t) => !drafts[t.id]?.done); }
const RESULTS: { v: SettleResult; label: string; on: string }[] = [
  { v: "won", label: "Won", on: "!bg-won !text-surface" },
  { v: "lost", label: "Lost", on: "!bg-lost !text-surface" },
  { v: "void", label: "Void", on: "!bg-void !text-surface" },
];
const label = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);
</script>

<template>
  <div class="pb-28">
    <AdminPageHeader title="Settle tips" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Settle' }]">
      <div class="seg-group grid-cols-2" role="radiogroup" aria-label="Which tips">
        <button type="button" role="radio" class="seg px-3" :aria-checked="scope === 'past'" @click="router.replace({ query: {} })">Past kickoff</button>
        <button type="button" role="radio" class="seg px-3" :aria-checked="scope === 'all'" @click="router.replace({ query: { scope: 'all' } })">All pending</button>
      </div>
    </AdminPageHeader>
    <p class="mb-3 text-muted">Enter each final score: the result is suggested from the pick for common full-time markets. Check it, change it if needed, then settle them together. Settling scores predictions and cannot be undone here.</p>

    <div class="card overflow-hidden">
      <div v-if="loading" class="space-y-px"><div v-for="i in 5" :key="i" class="skeleton h-16 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Pending tips did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!rows.length" title="Nothing waiting" :text="scope === 'past' ? 'Every tip past kickoff is settled.' : 'There are no pending tips.'" icon="listChecks" />
      <ul v-else class="divide-y divide-line">
        <li v-for="t in rows" :key="t.id" class="px-4 py-3" :class="drafts[t.id].done ? 'bg-surface2' : drafts[t.id].error ? 'bg-lost-soft/40' : ''">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
            <div class="min-w-[200px] flex-1">
              <p class="font-semibold">{{ t.match }} <UiVipBadge v-if="t.isVip" /></p>
              <p class="flex flex-wrap gap-x-3 text-xs text-muted"><span>{{ t.league }}</span><span>{{ formatPick(t.pick) }} <span class="tabular-nums">@ {{ Number(t.odds).toFixed(2) }}</span></span><span v-if="t.category">{{ formatMarket(t.category) }}</span></p>
              <p class="text-xs" :class="started(t) ? 'font-semibold text-lost' : 'text-muted'">{{ started(t) ? sinceKickoff(t) : `Kicks off ${formatShortDateTime(t.kickoffTime)} GMT, only Void allowed before kickoff` }}</p>
            </div>
            <template v-if="drafts[t.id].done">
              <p class="flex items-center gap-2 font-semibold" role="status"><UiIcon name="circleCheck" :size="18" class="text-won" />Settled as {{ label(drafts[t.id].done!) }}<span v-if="score(drafts[t.id])" class="tabular-nums text-muted">{{ drafts[t.id].home }}–{{ drafts[t.id].away }}</span></p>
            </template>
            <template v-else>
              <div class="flex items-center gap-1.5" role="group" :aria-label="`Final score, ${t.match}`">
                <input :value="drafts[t.id].home" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="next" class="input w-16 text-center text-lg font-semibold tabular-nums" :placeholder="abbr(t, 0)" :aria-label="`${teams(t)[0] || 'Home'} goals`" @input="setScore(t, 'home', ($event.target as HTMLInputElement).value)" />
                <UiIcon name="minus" :size="12" class="text-muted" />
                <input :value="drafts[t.id].away" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="done" class="input w-16 text-center text-lg font-semibold tabular-nums" :placeholder="abbr(t, 1)" :aria-label="`${teams(t)[1] || 'Away'} goals`" @input="setScore(t, 'away', ($event.target as HTMLInputElement).value)" />
              </div>
              <div>
                <div class="seg-group grid-cols-3" role="radiogroup" :aria-label="`Result for ${t.match}`">
                  <button v-for="r in RESULTS" :key="r.v" type="button" role="radio" class="seg min-h-[44px] px-3 disabled:cursor-not-allowed disabled:opacity-50" :class="effective(t) === r.v ? r.on : ''" :aria-checked="effective(t) === r.v" :disabled="!started(t) && r.v !== 'void'" @click="choose(t, r.v)">{{ r.label }}</button>
                </div>
                <p class="mt-1 min-h-[1rem] text-xs" aria-live="polite">
                  <template v-if="suggestion(t) && !overridden(t)"><span class="font-semibold">Suggested</span> from the score: {{ suggestion(t)!.reason }}</template>
                  <template v-else-if="overridden(t)"><span class="font-semibold text-warning">Changed</span> from the suggested {{ label(suggestion(t)!.status) }}</template>
                  <template v-else-if="score(drafts[t.id])"><span class="text-muted">No suggestion for this market: choose the result</span></template>
                </p>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" :aria-expanded="drafts[t.id].open" :aria-label="`Note for ${t.match}`" @click="drafts[t.id].open = !drafts[t.id].open"><UiIcon name="edit" :size="16" /></button>
            </template>
          </div>
          <p v-if="rowProblem(t)" class="mt-2 text-xs text-lost">{{ rowProblem(t) }}</p>
          <p v-if="drafts[t.id].error" class="mt-2 flex items-center gap-1.5 text-sm text-lost" role="alert"><UiIcon name="circleAlert" :size="16" />{{ drafts[t.id].error }}</p>
          <div v-if="drafts[t.id].open && !drafts[t.id].done" class="mt-3 max-w-xl">
            <label :for="`n-${t.id}`" class="label">Result note (optional)</label>
            <textarea :id="`n-${t.id}`" v-model="drafts[t.id].notes" rows="2" class="input input-sm" />
            <p v-if="t.reasoning" class="mt-2 text-xs text-muted">Reasoning: {{ t.reasoning }}</p>
          </div>
        </li>
      </ul>
    </div>

    <div class="action-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:left-52">
      <div class="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <p class="flex-1 text-sm text-muted" role="status" aria-live="polite">{{ batch.length }} ready to settle<template v-if="settledCount">, {{ settledCount }} settled <button type="button" class="font-semibold text-primary underline" @click="clearSettled">Hide settled</button></template></p>
        <UiButton :disabled="!batch.length" class="w-full sm:w-auto" @click="confirmOpen = true">Settle {{ batch.length }} {{ batch.length === 1 ? "tip" : "tips" }}</UiButton>
      </div>
    </div>

    <UiModal :open="confirmOpen" :title="`Settle ${batch.length} ${batch.length === 1 ? 'tip' : 'tips'}?`" @close="confirmOpen = false">
      <p class="text-sm text-muted">Predictions on these tips are scored straight away.</p>
      <ul class="mt-3 max-h-[50dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
        <li v-for="t in batch" :key="t.id" class="flex items-center gap-3 px-3 py-2">
          <span class="min-w-0 flex-1"><span class="block truncate font-semibold">{{ t.match }}</span><span class="block text-xs text-muted">{{ formatPick(t.pick) }}<template v-if="score(drafts[t.id])">, {{ drafts[t.id].home }}–{{ drafts[t.id].away }}</template></span></span>
          <span class="pill" :class="effective(t) === 'won' ? 'bg-won-soft text-won' : effective(t) === 'lost' ? 'bg-lost-soft text-lost' : 'bg-void-soft text-void'">{{ label(effective(t)) }}</span>
          <span v-if="overridden(t)" class="text-xs text-warning">changed</span>
        </li>
      </ul>
      <div class="mt-5 flex justify-end gap-2">
        <UiButton variant="secondary" @click="confirmOpen = false">Cancel</UiButton>
        <UiButton :loading="busy" @click="settleAll">Settle {{ batch.length }}</UiButton>
      </div>
    </UiModal>
  </div>
</template>
