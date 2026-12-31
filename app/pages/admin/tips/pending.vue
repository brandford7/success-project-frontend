<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Tip } from "~/types/tip";
import type { SettleCheck } from "~/types/tipsters";
import { ODDS_MAX, ODDS_MIN, REASON_MAX } from "~/utils/tipsters";
import { suggestResult, type SettleResult } from "~/utils/settle";
import { splitTeams } from "~/utils/tipDrafts";
import { teamCodes } from "~/utils/adminTips";
// Settle queue, in bulk: enter the final score per row and the suggested result (from score + pick, for common
// full-time markets) appears; confirm it or pick another. "Settle N tips" shows a summary first, then settles them
// in one request and reports each row.
// Tipster tips also need a kickoff check: "Real kickoff was after posting" (settle normally) or "Posted after the
// match started" (void with a strike). Rows are flagged when another source has the same match at a different
// kickoff or a kickoff within 2 hours of the posted time. The admin can also correct the odds to the real price.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: settle tips", robots: "noindex" });

const api = useApiServices();
const route = useRoute();
const router = useRouter();
// default: the house work queue (past kickoff); "tipster" = tipster tips past kickoff (settled here like house tips)
const scope = computed(() => (route.query.scope === "all" ? "all" : route.query.scope === "tipster" ? "tipster" : "past"));

const rows = ref<Tip[]>([]);
const loading = ref(true);
const failed = ref(false);
type KickoffCheck = "" | "ok" | "late";
type Draft = {
  chosen: "" | SettleResult; home: string; away: string; notes: string; open: boolean; done?: SettleResult; error?: string;
  kickoff: KickoffCheck; strikeReason: string; oddsOpen: boolean; odds: string; oddsReason: string;
};
const checks = reactive<Record<string, SettleCheck>>({});
const drafts = reactive<Record<string, Draft>>({});
const confirmOpen = ref(false);
const busy = ref(false);

async function load() {
  loading.value = true; failed.value = false;
  try {
    const r = scope.value === "tipster"
      ? await api.tips.list({ source: "tipster", needsResult: true, page: 1, limit: 100 })
      : await api.tips.list({ status: "pending" as any, page: 1, limit: 100 });
    const now = Date.now();
    rows.value = r.data
      .filter((t) => scope.value === "all" || +new Date(t.kickoffTime) < now)
      .sort((a, b) => +new Date(a.kickoffTime) - +new Date(b.kickoffTime)); // oldest first: that is the queue
    for (const t of rows.value) drafts[t.id] ??= { chosen: "", home: "", away: "", notes: "", open: false, kickoff: "", strikeReason: "", oddsOpen: false, odds: "", oddsReason: "" };
    const tipsterIds = rows.value.filter((t) => t.tipster).map((t) => t.id);
    if (tipsterIds.length) api.adminTipsters.settleChecks(tipsterIds).then((list) => { for (const c of list) checks[c.tipId] = c; }).catch(() => {});
  } catch { failed.value = true; } finally { loading.value = false; }
}
const isTipster = (t: Tip) => !!t.tipster;
const FLAG_TEXT = { "kickoff-differs": "has this match with a different kickoff", "posted-near-kickoff": "has a kickoff within 2 hours of the posting time" } as const;
const flagLine = (f: SettleCheck["flags"][number]) => `${f.source === "house" ? "A house tip" : "Another tipster"} ${FLAG_TEXT[f.kind]}: ${formatShortDateTime(f.kickoffTime)} GMT`;

/* tipster tip posted after the match started: void with a strike (through the strike endpoint) */
async function voidWithStrike(t: Tip) {
  const d = drafts[t.id];
  const r = d.strikeReason.trim();
  if (r.length < 3) { d.error = "Say what was wrong, for example the real kickoff time."; return; }
  busy.value = true;
  try {
    const out = await api.adminTipsters.strike(t.id, r);
    d.done = "void"; d.error = undefined;
    toast.success(out.considerSuspending ? `Voided. ${out.strikes} strikes: consider suspending this tipster` : `Voided. Strike ${out.strikes} recorded`);
  } catch (e) { d.error = apiMessage(e, "Could not void the tip"); } finally { busy.value = false; }
}

/* correct a tipster tip's odds to the real price (logged with the reason, shown on the tip) */
async function correctOdds(t: Tip) {
  const d = drafts[t.id];
  const odds = Number(d.odds.replace(",", "."));
  if (!Number.isFinite(odds) || odds < ODDS_MIN || odds > ODDS_MAX) { d.error = `Odds between ${ODDS_MIN.toFixed(2)} and ${ODDS_MAX.toFixed(2)}`; return; }
  if (d.oddsReason.trim().length < 3) { d.error = "Give the reason, for example the real price and where it was seen."; return; }
  busy.value = true;
  try {
    const out = await api.adminTipsters.correctOdds(t.id, odds, d.oddsReason.trim());
    t.odds = out.odds as any;
    d.oddsOpen = false; d.error = undefined;
    toast.success(`Odds corrected from ${out.previousOdds.toFixed(2)} to ${out.odds.toFixed(2)}`);
  } catch (e) { d.error = apiMessage(e, "Could not correct the odds"); } finally { busy.value = false; }
}
onMounted(load);
watch(scope, load);

const teams = (t: Tip) => (splitTeams(t.match) ?? [t.match, ""]) as [string, string];
// the team code is a visible label above each score box (placeholders were cut off: "MAN", "MEĽ")
const codes = (t: Tip) => teamCodes(...teams(t));
const goalsLabel = (t: Tip, i: 0 | 1) => `${teams(t)[i] || (i ? "Away team" : "Home team")} goals`;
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
// the line under the result control: suggestion, override, or no rule for this market
function hint(t: Tip): { kind: "suggested" | "changed" | "none"; text: string } | null {
  const s = suggestion(t);
  if (s && !overridden(t)) return { kind: "suggested", text: s.reason };
  if (s && overridden(t)) return { kind: "changed", text: label(s.status) };
  if (score(drafts[t.id])) return { kind: "none", text: "No suggestion for this market: choose the result" };
  return null;
}
const effective = (t: Tip): "" | SettleResult => drafts[t.id]?.chosen || suggestion(t)?.status || "";
function rowProblem(t: Tip): string | null {
  const d = drafts[t.id];
  if (!d || d.done) return null;
  if ((d.home === "") !== (d.away === "")) return "Enter both scores or neither";
  if (d.home !== "" && (!/^\d{1,2}$/.test(d.home) || !/^\d{1,2}$/.test(d.away))) return "Scores are whole numbers";
  const r = effective(t);
  if (r && r !== "void" && !started(t)) return "Only Void before kickoff";
  if (r && isTipster(t) && d.kickoff === "") return "Check the kickoff first: was it after the tip was posted?";
  if (r && isTipster(t) && d.kickoff === "late") return "Posted after the match started: void it with a strike below";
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
    return { id: t.id, status: effective(t) as SettleResult, s, notes: d.notes.trim(), confirmed: isTipster(t) && d.kickoff === "ok" };
  });
  const results = new Map<string, { ok: boolean; status?: string; error?: string }>();
  try {
    // rows with a score go in one settle-bulk call with the confirmed status; a Void without a score uses the single endpoint
    const withScore = items.filter((i) => i.s);
    if (withScore.length) {
      try {
        const r = await api.adminTips.settleBulk(withScore.map((i) => ({ tipId: i.id, homeScore: i.s![0], awayScore: i.s![1], status: i.status, ...(i.notes ? { resultNotes: i.notes } : {}), ...(i.confirmed ? { kickoffConfirmed: true } : {}) })));
        for (const x of r.results ?? []) results.set(String(x.tipId), { ok: !!x.ok, status: x.status, error: x.alreadySettled ? "Already settled, probably by another admin" : x.error });
        for (const i of withScore) if (!results.has(i.id)) results.set(i.id, { ok: false, error: "No answer for this row" });
      } catch (e: any) {
        if (![404, 405].includes(e?.response?.status)) throw e;
        for (const i of withScore) {
          try { await api.adminTips.settleOne(i.id, { status: i.status, homeScore: i.s![0], awayScore: i.s![1], ...(i.notes ? { resultNotes: i.notes } : {}), ...(i.confirmed ? { kickoffConfirmed: true } : {}) }); results.set(i.id, { ok: true, status: i.status }); }
          catch (err) { results.set(i.id, { ok: false, error: apiMessage(err, "Could not settle") }); }
        }
      }
    }
    for (const i of items.filter((x) => !x.s)) {
      try { await api.adminTips.settleOne(i.id, { status: i.status, ...(i.notes ? { resultNotes: i.notes } : {}), ...(i.confirmed ? { kickoffConfirmed: true } : {}) }); results.set(i.id, { ok: true, status: i.status }); }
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
  <div>
    <AdminPageHeader title="Settle tips" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Settle' }]">
      <div class="seg-group grid-cols-3" role="radiogroup" aria-label="Which tips">
        <button type="button" role="radio" class="seg px-3" :aria-checked="scope === 'past'" @click="router.replace({ query: {} })">Past kickoff</button>
        <button type="button" role="radio" class="seg px-3" :aria-checked="scope === 'all'" @click="router.replace({ query: { scope: 'all' } })">All pending</button>
        <button type="button" role="radio" class="seg px-3" :aria-checked="scope === 'tipster'" @click="router.replace({ query: { scope: 'tipster' } })">Tipster tips</button>
      </div>
    </AdminPageHeader>
    <p class="mb-3 max-w-[75ch] text-muted"><span class="sm:hidden">Enter the final scores, check the suggested results, then settle them together. This scores predictions and cannot be undone here.</span><span class="hidden sm:inline">Enter each final score: the result is suggested from the pick for common full-time markets. Check it, change it if needed, then settle them together. Settling scores predictions and cannot be undone here.</span></p>

    <div class="card overflow-hidden">
      <div v-if="loading" class="space-y-px"><div v-for="i in 5" :key="i" class="skeleton h-16 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Pending tips did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!rows.length" title="Nothing waiting" :text="scope === 'past' ? 'Every house tip past kickoff is settled.' : scope === 'tipster' ? 'Every tipster tip past kickoff is settled.' : 'There are no pending tips.'" icon="listChecks" />
      <ul v-else class="divide-y divide-line">
        <!-- phones: match + note button on top, then score boxes and Won/Lost/Void on one row.
             sm and up: match | scores | result | note in one row. -->
        <li v-for="t in rows" :key="t.id" class="settle-row grid gap-x-3 px-4 py-2.5 sm:gap-x-4 sm:py-3" :class="drafts[t.id].done ? 'bg-surface2' : drafts[t.id].error ? 'bg-lost-soft/40' : ''">
          <div class="min-w-0 [grid-area:info] sm:self-center">
            <p class="font-semibold leading-snug">{{ t.match }} <UiVipBadge v-if="t.isVip" /><span v-if="t.tipster" class="ml-1 text-xs font-normal text-muted">by @{{ t.tipster.handle }}</span></p>
            <p class="flex flex-wrap gap-x-3 text-xs text-muted"><span>{{ t.league }}</span><span>{{ formatPick(t.pick) }} <span class="tabular-nums">@ {{ Number(t.odds).toFixed(2) }}</span></span><span v-if="t.category" class="hidden sm:inline">{{ formatMarket(t.category) }}</span></p>
            <p class="text-xs" :class="started(t) ? 'font-semibold text-lost' : 'text-muted'">{{ started(t) ? sinceKickoff(t) : `Kicks off ${formatShortDateTime(t.kickoffTime)} GMT, only Void allowed before kickoff` }}</p>
            <p v-if="t.tipster" class="text-xs text-muted">Tipster's kickoff {{ formatShortDateTime(t.kickoffTime) }} GMT · <span class="font-semibold text-fg">Posted {{ formatShortDateTime(t.createdAt) }} GMT</span></p>
            <ul v-if="t.tipster && checks[t.id]?.flagged" class="mt-1 space-y-0.5 text-xs font-semibold text-warning" :aria-label="`Warnings for ${t.match}`">
              <li v-for="(f, i) in checks[t.id].flags" :key="i" class="flex items-start gap-1"><UiIcon name="alert" :size="14" class="mt-px shrink-0" />{{ flagLine(f) }}</li>
            </ul>
          </div>
          <template v-if="drafts[t.id].done">
            <p class="mt-2 flex items-center gap-2 font-semibold [grid-area:ctrl] sm:mt-0 sm:self-center" role="status"><UiIcon name="circleCheck" :size="18" class="text-won" />Settled as {{ label(drafts[t.id].done!) }}<span v-if="score(drafts[t.id])" class="tabular-nums text-muted">{{ drafts[t.id].home }}–{{ drafts[t.id].away }}</span></p>
          </template>
          <template v-else>
            <button type="button" class="-mr-2 -mt-1 flex h-11 w-11 items-center justify-center self-start rounded-lg [grid-area:edit] hover:bg-surface2 hover:text-fg sm:m-0 sm:self-center" :class="drafts[t.id].open || drafts[t.id].notes ? 'text-primary' : 'text-muted'" :aria-expanded="drafts[t.id].open" :aria-controls="`nb-${t.id}`" :aria-label="`Result note for ${t.match}`" :title="drafts[t.id].notes ? 'Edit the result note' : 'Add a result note'" @click="drafts[t.id].open = !drafts[t.id].open"><UiIcon name="edit" :size="18" /></button>
            <div class="mt-2 flex items-end gap-3 [grid-area:ctrl] sm:mt-0 sm:self-center">
              <div class="flex shrink-0 items-end gap-1" role="group" :aria-label="`Final score, ${t.match}`">
                <label class="flex flex-col items-center">
                  <span class="mb-0.5 text-[11px] font-semibold uppercase leading-none tracking-wide text-muted" aria-hidden="true" :title="teams(t)[0]">{{ codes(t)[0] }}</span>
                  <input :value="drafts[t.id].home" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="next" autocomplete="off" class="score-input input h-11 w-12 px-1 text-center text-lg font-semibold tabular-nums sm:w-14" placeholder="0" :aria-label="goalsLabel(t, 0)" :aria-invalid="!!rowProblem(t) || undefined" @input="setScore(t, 'home', ($event.target as HTMLInputElement).value)" />
                </label>
                <span class="flex h-11 items-center text-muted" aria-hidden="true"><UiIcon name="minus" :size="12" /></span>
                <label class="flex flex-col items-center">
                  <span class="mb-0.5 text-[11px] font-semibold uppercase leading-none tracking-wide text-muted" aria-hidden="true" :title="teams(t)[1]">{{ codes(t)[1] }}</span>
                  <input :value="drafts[t.id].away" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="done" autocomplete="off" class="score-input input h-11 w-12 px-1 text-center text-lg font-semibold tabular-nums sm:w-14" placeholder="0" :aria-label="goalsLabel(t, 1)" :aria-invalid="!!rowProblem(t) || undefined" @input="setScore(t, 'away', ($event.target as HTMLInputElement).value)" />
                </label>
              </div>
              <div class="seg-group min-w-0 flex-1 grid-cols-3 p-0.5 sm:w-[15rem] sm:flex-none" role="radiogroup" :aria-label="`Result for ${t.match}`">
                <button v-for="r in RESULTS" :key="r.v" type="button" role="radio" class="seg min-h-[44px] px-1 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3" :class="effective(t) === r.v ? r.on : ''" :aria-checked="effective(t) === r.v" :disabled="!started(t) && r.v !== 'void'" @click="choose(t, r.v)">{{ r.label }}</button>
              </div>
            </div>
            <div class="[grid-area:hint] sm:min-h-[1.25rem]" aria-live="polite">
              <p v-if="hint(t)" class="mt-1 text-xs">
                <template v-if="hint(t)!.kind === 'suggested'"><span class="font-semibold">Suggested</span> from the score: {{ hint(t)!.text }}</template>
                <template v-else-if="hint(t)!.kind === 'changed'"><span class="font-semibold text-warning">Changed</span> from the suggested {{ hint(t)!.text }}</template>
                <span v-else class="text-muted">{{ hint(t)!.text }}</span>
              </p>
            </div>
          </template>
          <div class="[grid-area:more]">
            <fieldset v-if="isTipster(t) && !drafts[t.id].done" class="mt-2">
              <legend class="text-xs font-semibold">Kickoff check<span class="text-lost" aria-hidden="true"> *</span></legend>
              <div class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <label class="inline-flex min-h-tap items-center gap-2"><input v-model="drafts[t.id].kickoff" type="radio" value="ok" :name="`ko-${t.id}`" class="h-4 w-4 accent-primary" />Real kickoff was after posting</label>
                <label class="inline-flex min-h-tap items-center gap-2"><input v-model="drafts[t.id].kickoff" type="radio" value="late" :name="`ko-${t.id}`" class="h-4 w-4 accent-primary" />Posted after the match started</label>
              </div>
              <div v-if="drafts[t.id].kickoff === 'late'" class="mt-2 max-w-xl space-y-2">
                <label :for="`sr-${t.id}`" class="label">What was wrong<span class="text-lost" aria-hidden="true"> *</span></label>
                <textarea :id="`sr-${t.id}`" v-model="drafts[t.id].strikeReason" rows="2" :maxlength="REASON_MAX" class="input input-sm" :aria-describedby="`srh-${t.id}`" />
                <p :id="`srh-${t.id}`" class="text-xs text-muted">For example: real kickoff 15:00, posted 15:20. The tip becomes void and the tipster gets a strike.</p>
                <UiButton size="sm" variant="danger" :loading="busy" @click="voidWithStrike(t)">Void and add strike</UiButton>
              </div>
            </fieldset>
            <div v-if="isTipster(t) && !drafts[t.id].done" class="mt-1">
              <button v-if="!drafts[t.id].oddsOpen" type="button" class="inline-flex min-h-tap items-center gap-1 text-xs font-semibold text-primary underline-offset-2 hover:underline" @click="drafts[t.id].oddsOpen = true; drafts[t.id].odds = Number(t.odds).toFixed(2)"><UiIcon name="scale" :size="14" />Correct the odds</button>
              <div v-else class="mt-1 grid max-w-xl gap-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
                <div><label :for="`od-${t.id}`" class="label">Real odds</label><input :id="`od-${t.id}`" v-model="drafts[t.id].odds" inputmode="decimal" autocomplete="off" class="input input-sm tabular-nums" /></div>
                <div><label :for="`odr-${t.id}`" class="label">Reason</label><input :id="`odr-${t.id}`" v-model="drafts[t.id].oddsReason" :maxlength="REASON_MAX" autocomplete="off" class="input input-sm" placeholder="Best price at posting time" /></div>
                <p class="text-xs text-muted sm:col-span-2">The tip shows "Odds corrected by admin" and the record uses the new odds. The change and reason are logged.</p>
                <div class="flex gap-2 sm:col-span-2"><UiButton size="sm" :loading="busy" @click="correctOdds(t)">Save odds</UiButton><UiButton size="sm" variant="ghost" @click="drafts[t.id].oddsOpen = false">Cancel</UiButton></div>
              </div>
            </div>
            <p v-if="rowProblem(t)" class="mt-1.5 text-xs text-lost">{{ rowProblem(t) }}</p>
            <p v-if="drafts[t.id].error" class="mt-1.5 flex items-center gap-1.5 text-sm text-lost" role="alert"><UiIcon name="circleAlert" :size="16" />{{ drafts[t.id].error }}</p>
            <div v-if="drafts[t.id].open && !drafts[t.id].done" :id="`nb-${t.id}`" class="mt-2 max-w-xl pb-1">
              <label :for="`n-${t.id}`" class="label">Result note (optional)</label>
              <textarea :id="`n-${t.id}`" v-model="drafts[t.id].notes" rows="2" class="input input-sm" />
              <p v-if="t.reasoning" class="mt-2 text-xs text-muted">Reasoning: {{ t.reasoning }}</p>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <AdminActionBar>
      <p class="min-w-0 flex-1 text-sm text-muted" role="status" aria-live="polite">{{ batch.length }} ready<span class="hidden sm:inline"> to settle</span><template v-if="settledCount">, {{ settledCount }} settled <button type="button" class="inline-flex min-h-tap items-center font-semibold text-primary underline sm:min-h-0" @click="clearSettled">Hide settled</button></template></p>
      <UiButton :disabled="!batch.length" @click="confirmOpen = true">Settle {{ batch.length }} {{ batch.length === 1 ? "tip" : "tips" }}</UiButton>
    </AdminActionBar>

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

<style scoped>
/* phones: info + note button, then the score/result row across, then hints; sm+: one row */
.settle-row {
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: "info edit" "ctrl ctrl" "hint hint" "more more";
}
@media (min-width: 640px) {
  .settle-row {
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-areas: "info ctrl edit" "info hint edit" "more more more";
  }
}
.score-input::placeholder { font-weight: 400; color: rgb(var(--muted) / 0.75); }
</style>
