<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import { parseQuickText, validateDraft, hasErrors, lineReview, mergeCardIssues, type TipDraft, type DraftIssue, type Side } from "~/utils/tipDrafts";
import type { ServerDraft } from "~/composables/useAdminPosting";
// Quick post: one tip per line ("Arsenal v Chelsea, home win, 1.85, Sat 15:00"), or paste many lines. Each line gets a
// live preview card that can be corrected; problems are highlighted. Publish now or schedule, in one request.
const posting = useAdminPosting();
const STORE = "ssb.admin.quickpost";
const text = ref("");
const defaultVip = ref(false);
const when = ref<"now" | "schedule">("now");
const publishAt = ref("");
const edits = reactive<Record<string, Partial<TipDraft>>>({});
const failures = reactive<Record<string, string>>({});
const textEl = ref<HTMLTextAreaElement | null>(null);

onMounted(async () => {
  try { text.value = sessionStorage.getItem(STORE) ?? ""; } catch {}
  await posting.loadHistory();
});
watch(text, (v) => { try { v ? sessionStorage.setItem(STORE, v) : sessionStorage.removeItem(STORE); } catch {} });

const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 30_000);
onBeforeUnmount(() => clearInterval(tick));

// The server parse (POST /admin/tips/parse, never saves) is authoritative: it runs 600 ms after typing stops and
// replaces the instant local reading line by line. Only the newest answer is used.
const server = ref(new Map<string, ServerDraft>());
let parseTimer: ReturnType<typeof setTimeout> | null = null;
let parseSeq = 0;
watch([text, defaultVip], () => {
  if (parseTimer) clearTimeout(parseTimer);
  parseTimer = setTimeout(async () => {
    const mine = ++parseSeq;
    const lines = text.value.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#")).slice(0, 50).join("\n");
    const r = await posting.parse(lines, { defaultIsVip: defaultVip.value });
    if (mine !== parseSeq || !r) return;
    server.value = new Map(r.map((d) => [d.line, d]));
  }, 600);
});
onBeforeUnmount(() => { if (parseTimer) clearTimeout(parseTimer); });
// Cards are keyed by the line's text (and which copy of it), not its line number, so edits survive publishing or
// deleting other lines.
const confirmed = reactive<Record<string, Partial<Record<Side, string>>>>({});
const rows = computed(() => {
  const h = posting.history.value;
  const parsed = parseQuickText(text.value, { now: now.value, leagues: h?.leagues, picks: h?.picks, teamLeague: posting.teamLeague, defaults: { isVip: defaultVip.value } });
  const seen = new Map<string, number>();
  return parsed.map((p) => {
    const n = (seen.get(p.line) ?? 0) + 1;
    seen.set(p.line, n);
    const key = `${p.line}#${n}`;
    const srv = server.value.get(p.line);
    const edited = edits[key] ?? {};
    const base = srv ? { ...srv.draft, isVip: srv.draft.isVip || defaultVip.value } : p.draft;
    // names: typed names stay, server alternatives are offered (utils/tipDrafts lineReview, order independent)
    const typedNames = { home: p.draft.home || base.home, away: p.draft.away || base.away, league: p.draft.league || base.league };
    const confirmedNow: Partial<Record<Side, string>> = { ...confirmed[key] };
    for (const sd of ["home", "away", "league"] as Side[]) if (edited[sd] !== undefined) confirmedNow[sd] = edited[sd];
    const lr = lineReview({ typed: typedNames, server: srv ? { home: srv.draft.home, away: srv.draft.away, league: srv.draft.league } : null, review: srv?.review ?? {}, needsReview: !!srv?.needsReview, serverNotes: srv?.issues ?? [], confirmed: confirmedNow, acceptedAsTyped: !!accepted[key] });
    const check = lr.checks;
    const pendingNames = lr.pendingNames;
    const draft: TipDraft = { ...base, home: check.home.value, away: check.away.value, league: check.league.value || base.league, ...edited, publishAt: when.value === "schedule" ? publishAt.value : "" };
    const issues: DraftIssue[] = validateDraft(draft, now.value);
    if (when.value === "schedule" && !publishAt.value) issues.push({ field: "publishAt", message: "Choose when to publish", level: "error" });
    const label: Record<Side, string> = { home: "home team", away: "away team", league: "league" };
    for (const side of ["home", "away", "league"] as Side[]) {
      const c = check[side];
      if (c.needsReview && edited[side] === undefined) issues.push({ field: side, message: c.candidates.length ? `Check the ${label[side]}: did you mean ${c.candidates[0]}?` : `Confirm “${c.value}” as a new ${label[side]}`, level: "error" });
    }
    if (pendingNames) issues.push({ field: "line", message: "Some names are new: confirm them as typed", level: "error" });
    // server notes describe the line as typed: once the card is edited they are stale, so local checks take over
    // (the server checks again on publish). Notes for a field already reported locally are not repeated.
    const notes = srv ? lr.notes : p.issues.filter((i) => i.level === "warning" && (i.field === "line" || (i.field === "category" && !draft.category)));
    issues.splice(0, issues.length, ...mergeCardIssues(issues, notes, Object.keys(edited).length > 0));
    if (failures[key]) issues.unshift({ field: "line", message: failures[key], level: "error" });
    return { key, lineNo: p.lineNo, line: p.line, draft, issues, check, pendingNames };
  });
});
// names kept as typed are confirmed with the server: that line is parsed again with acceptNewNames
const accepted = reactive<Record<string, boolean>>({});
async function reparseAccepting(line: string) {
  const r = await posting.parse(line, { defaultIsVip: defaultVip.value, acceptNewNames: true });
  const d = r?.find((x) => x.line === line) ?? r?.[0];
  if (d) { const m = new Map(server.value); m.set(line, { ...d, line }); server.value = m; }
}
function confirmTeam(key: string, side: Side, value: string, line: string, typed: boolean) {
  confirmed[key] = { ...confirmed[key], [side]: value };
  delete failures[key];
  if (typed) reparseAccepting(line);
}
function confirmNames(key: string, line: string) { accepted[key] = true; reparseAccepting(line); }
// a line the server refused stays blocked until it is edited
const ready = computed(() => rows.value.filter((r) => !hasErrors(r.issues)));
const busy = ref(false);
const blocked = computed(() => rows.value.length - ready.value.length);

function change(key: string, patch: Partial<TipDraft>) { edits[key] = { ...edits[key], ...patch }; delete failures[key]; }
function removeLine(lineNo: number) {
  const lines = text.value.split(/\r?\n/);
  lines.splice(lineNo - 1, 1);
  text.value = lines.join("\n");
}

async function publish() {
  const list = ready.value;
  if (!list.length || busy.value) return;
  busy.value = true;
  try {
    const r = await posting.publish(list.map((x) => x.draft));
    const failedKeys = new Set(r.failed.map((f) => list[f.index]?.key));
    for (const f of r.failed) if (list[f.index]) failures[list[f.index].key] = f.message;
    // published lines leave the box; failed and blocked lines stay for fixing
    const keep = new Set(rows.value.filter((x) => failedKeys.has(x.key) || !list.includes(x)).map((x) => x.lineNo));
    text.value = text.value.split(/\r?\n/).filter((l, i) => !l.trim() || l.trim().startsWith("#") ? false : keep.has(i + 1)).join("\n");
    // only published lines drop their edits; lines that stay keep theirs (keys are the line text, not the line number)
    for (const x of list) if (!failedKeys.has(x.key)) { delete edits[x.key]; delete confirmed[x.key]; }
    const n = r.created;
    if (n) toast.success(`${n} ${n === 1 ? "tip" : "tips"} ${when.value === "schedule" ? "scheduled" : "published"}`);
    if (r.failed.length) toast.error(`${r.failed.length} could not be saved. See the cards below.`);
    if (!r.failed.length && !text.value) textEl.value?.focus();
  } catch (e: any) {
    if (e?.alreadySubmitting) toast.message(e.message);
    else if (e?.newBatch) toast.error(e.message);
    else toast.error(apiMessage(e, "Nothing was published. Try again: tips are never created twice."));
  } finally { busy.value = false; }
}
const label = computed(() => {
  const n = ready.value.length;
  return `${when.value === "schedule" ? "Schedule" : "Publish"} ${n} ${n === 1 ? "tip" : "tips"}`;
});
const placeholder = "Arsenal v Chelsea, home win, 1.85, Sat 15:00\nReal Madrid vs Barcelona, BTTS, @12.50, Sun 20:00, [La Liga], #vip";
</script>

<template>
  <div class="pb-28">
    <section class="card card-pad" aria-labelledby="qp-h">
      <h2 id="qp-h" class="font-sans text-base font-semibold">Quick post</h2>
      <p id="qp-hint" class="mt-1 text-muted">One tip per line: teams, pick, odds and kickoff in GMT, then the league and VIP if you want them. Separate the fields with commas, semicolons, a bar (|) or a spaced dash ( - ). Up to 50 lines at once.</p>
      <details class="mt-2 text-sm">
        <summary class="inline-flex min-h-tap cursor-pointer items-center font-semibold text-primary">Formats it understands</summary>
        <dl class="mt-1 grid gap-x-4 gap-y-1.5 sm:grid-cols-[8rem_1fr]">
          <dt class="font-semibold">Teams</dt><dd><code>Arsenal v Chelsea</code>, <code>Arsenal vs Chelsea</code>, <code>Arsenal x Chelsea</code></dd>
          <dt class="font-semibold">Separators</dt><dd><code>Arsenal v Chelsea, home win, 1.85, Sat 15:00</code> · <code>…; home win; 1.85; Sat 15:00</code> · <code>… | home win | 1.85 | Sat 15:00</code> · <code>… - home win - 1.85 - Sat 15:00</code></dd>
          <dt class="font-semibold">Kickoff (GMT)</dt><dd><code>today 19:45</code>, <code>tomorrow 3pm</code>, <code>Sat 15:00</code>, <code>27 Dec 15:00</code>, <code>Dec 28 17:30</code>, <code>27/12 15:00</code>, <code>2026-12-27 15:00</code></dd>
          <dt class="font-semibold">Odds</dt><dd><code>1.85</code> or <code>2.10</code> (a number with a dot is always odds); big odds with @: <code>@12.50</code>. A time needs a colon, am/pm or a day: <code>15:00</code>, <code>3pm</code>, <code>Sat 15:00</code>.</dd>
          <dt class="font-semibold">League</dt><dd><code>[Premier League]</code> or <code>(La Liga)</code></dd>
          <dt class="font-semibold">VIP</dt><dd><code>VIP</code> or <code>#vip</code> (otherwise the default below)</dd>
          <dt class="font-semibold">Example</dt><dd><code>Arsenal v Chelsea, home win, 1.85, Sat 15:00, [Premier League], VIP</code></dd>
        </dl>
      </details>
      <label for="qp-text" class="sr-only">Tips, one per line</label>
      <textarea id="qp-text" ref="textEl" v-model="text" rows="4" class="input mt-3 min-h-[7.5rem] font-medium leading-relaxed" :placeholder="placeholder" aria-describedby="qp-hint" autocapitalize="off" autocomplete="off" spellcheck="false" />
      <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div class="flex items-center gap-2">
          <span id="qp-acc" class="text-sm font-semibold">Default</span>
          <div class="seg-group grid-cols-2 p-0.5" role="radiogroup" aria-labelledby="qp-acc">
            <button type="button" role="radio" class="seg px-3" :aria-checked="!defaultVip" @click="defaultVip = false">Free</button>
            <button type="button" role="radio" class="seg px-3" :aria-checked="defaultVip" @click="defaultVip = true">VIP</button>
          </div>
        </div>
        <NuxtLink to="/admin/tips/bulk" class="inline-flex min-h-tap items-center gap-1 text-sm font-semibold text-primary hover:underline"><UiIcon name="list" :size="16" />Open the bulk grid</NuxtLink>
      </div>
    </section>

    <section v-if="rows.length" class="mt-5" aria-labelledby="qp-prev">
      <h2 id="qp-prev" class="mb-2 font-sans text-sm font-semibold text-muted">Preview, {{ rows.length }} {{ rows.length === 1 ? "line" : "lines" }}</h2>
      <div class="grid gap-3 xl:grid-cols-2">
        <AdminDraftCard v-for="r in rows" :key="r.key" :draft="r.draft" :issues="r.issues" :title="`Line ${r.lineNo}`" :source="r.line" :teams="r.check" removable @change="(p) => change(r.key, p)" :needs-confirm="r.pendingNames" @confirm-team="(side, v) => confirmTeam(r.key, side, v, r.line, v === r.check[side].value)" @confirm-names="confirmNames(r.key, r.line)" @remove="removeLine(r.lineNo)" />
      </div>
    </section>

    <div class="action-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:left-52">
      <div class="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <div class="seg-group grid-cols-2 p-0.5" role="radiogroup" aria-label="When to publish">
          <button type="button" role="radio" class="seg px-3" :aria-checked="when === 'now'" @click="when = 'now'">Now</button>
          <button type="button" role="radio" class="seg px-3" :aria-checked="when === 'schedule'" @click="when = 'schedule'">Schedule</button>
        </div>
        <div v-if="when === 'schedule'" class="flex items-center gap-2">
          <label for="qp-at" class="text-sm font-semibold">At (GMT)</label>
          <input id="qp-at" v-model="publishAt" type="datetime-local" class="input input-sm w-auto" />
        </div>
        <p class="flex-1 text-sm text-muted" role="status" aria-live="polite">
          <template v-if="!rows.length">Type or paste tips above.</template>
          <template v-else>{{ ready.length }} ready<template v-if="blocked">, <span class="font-semibold text-lost">{{ blocked }} with problems</span> (they stay here)</template></template>
        </p>
        <UiButton :disabled="!ready.length" :loading="busy" class="w-full sm:w-auto" @click="publish">{{ label }}</UiButton>
      </div>
    </div>
  </div>
</template>
