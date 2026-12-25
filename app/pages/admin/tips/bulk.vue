<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import {
  emptyDraft, validateDraft, hasErrors, isBlankDraft, applyPaste, parsePastedCells, 
  type TipDraft, type GridColumn, type DraftField,
} from "~/utils/tipDrafts";
import type { Suggestion } from "~/composables/useAdminPosting";
import { marketOptions } from "~/utils/picks";
// Bulk entry: one row per tip. Keyboard first: Tab / Shift+Tab move between cells, Enter adds a row below, pasting
// cells from a spreadsheet fills the grid from the focused cell. Rows are checked as you type; "Publish N tips" sends
// every valid row in one request with an idempotency key. On phones each row is a card.
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: bulk tips", robots: "noindex" });
const route = useRoute();
const posting = useAdminPosting();
const STORE = "ssb.admin.bulkgrid";

interface Row { id: number; d: TipDraft; error?: string }
let seq = 0;
const row = (d: Partial<TipDraft> = {}): Row => ({ id: ++seq, d: emptyDraft(d) });
const rows = ref<Row[]>([row(), row(), row()]);
const narrow = ref(false);
const busy = ref(false);
const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 30_000);
onBeforeUnmount(() => clearInterval(tick));

onMounted(async () => {
  const mq = window.matchMedia("(max-width: 767px)");
  narrow.value = mq.matches;
  // phones: one open card to start with, not three empty ones
  if (narrow.value) { const filled = rows.value.filter((r) => !isBlankDraft(r.d)); rows.value = [...filled, row()]; }
  mq.addEventListener?.("change", (e) => (narrow.value = e.matches));
  try { const saved = JSON.parse(sessionStorage.getItem(STORE) || "null"); if (Array.isArray(saved) && saved.length) rows.value = saved.map((d: TipDraft) => row(d)); } catch {}
  const from = typeof route.query.from === "string" ? route.query.from : "";
  if (from) {
    try {
      const { draft, match } = await posting.duplicateDraft(from);
      const blank = rows.value.findIndex((r) => isBlankDraft(r.d));
      const r = row(draft);
      if (blank >= 0) rows.value.splice(blank, 1, r); else rows.value.unshift(r);
      toast.success(`Copied ${match || "the tip"}. Set the kickoff.`);
    } catch { toast.error("That tip could not be loaded to duplicate"); }
  }
  posting.loadHistory();
});
watch(rows, (v) => { try { sessionStorage.setItem(STORE, JSON.stringify(v.filter((r) => !isBlankDraft(r.d)).map((r) => r.d))); } catch {} }, { deep: true });

const checked = computed(() => rows.value.map((r) => {
  const blank = isBlankDraft(r.d);
  const issues = blank ? [] : validateDraft(r.d, now.value);
  if (r.error) issues.unshift({ field: "line", message: r.error, level: "error" });
  return { r, blank, issues, ok: !blank && !hasErrors(issues) };
}));
const ready = computed(() => checked.value.filter((c) => c.ok));
const problems = computed(() => checked.value.filter((c) => !c.blank && !c.ok).length);
const cellError = (i: number, f: DraftField) => checked.value[i]?.issues.find((x) => x.field === f)?.message;

function patch(i: number, p: Partial<TipDraft>) { const r = rows.value[i]; r.d = { ...r.d, ...p }; r.error = undefined; }
function onTeam(i: number, side: "home" | "away", s: Suggestion) {
  patch(i, { [side]: s.value, ...(!rows.value[i].d.league && s.league ? { league: s.league, country: s.country ?? "" } : {}) } as Partial<TipDraft>);
}
const cellId = (i: number, c: GridColumn) => `g-${rows.value[i]?.id}-${c}`;
async function focusCell(i: number, c: GridColumn = "kickoff") {
  await nextTick();
  if (narrow.value) { document.querySelectorAll<HTMLElement>("article")[i]?.querySelector<HTMLElement>("input")?.focus(); return; }
  document.getElementById(cellId(i, c))?.focus();
}
function addRow(after = rows.value.length - 1) { rows.value.splice(after + 1, 0, row()); focusCell(after + 1); }
function removeRow(i: number) { rows.value.splice(i, 1); if (!rows.value.length) rows.value.push(row()); }
function clearEmpty() { const keep = rows.value.filter((r) => !isBlankDraft(r.d)); rows.value = keep.length ? keep : [row()]; }

// keyboard: Enter adds a row below (a combobox that is choosing an option keeps its Enter)
function onGridKey(e: KeyboardEvent, i: number) {
  const t = e.target as HTMLElement;
  if (e.key !== "Enter" || e.defaultPrevented || t.tagName !== "INPUT" || (t as HTMLInputElement).type === "checkbox") return;
  e.preventDefault();
  addRow(i);
}
// paste from a spreadsheet: tab or newline separated cells fill the grid from the focused cell
function onPaste(e: ClipboardEvent, i: number, col: GridColumn) {
  const text = e.clipboardData?.getData("text/plain") ?? "";
  if (!/[\t\n]/.test(text.trim())) return; // a single value pastes normally
  e.preventDefault();
  const cells = parsePastedCells(text);
  rows.value = applyPaste(rows.value.map((r) => r.d), cells, i, col, now.value).map((d, n) => ({ id: rows.value[n]?.id ?? ++seq, d }));
  toast.success(`Pasted ${cells.length} ${cells.length === 1 ? "row" : "rows"}`);
  focusCell(i + cells.length - 1, col);
}

async function publish() {
  const list = ready.value.map((c) => c.r);
  if (!list.length || busy.value) return;
  busy.value = true;
  try {
    const res = await posting.publish(list.map((r) => r.d));
    const failed = new Map(res.failed.map((f) => [list[f.index]?.id, f.message]));
    rows.value = rows.value.filter((r) => !list.includes(r) || failed.has(r.id)).map((r) => (failed.has(r.id) ? { ...r, error: failed.get(r.id) } : r));
    if (!rows.value.length) rows.value = [row(), row(), row()];
    const scheduled = list.filter((r) => r.d.publishAt && !failed.has(r.id)).length;
    if (res.created) toast.success(`${res.created} ${res.created === 1 ? "tip" : "tips"} saved${scheduled ? `, ${scheduled} scheduled` : ""}`);
    if (res.failed.length) toast.error(`${res.failed.length} could not be saved. They are marked in the grid.`);
  } catch (e: any) {
    if (e?.alreadySubmitting) { toast.message(e.message); return; }
    if (e?.newBatch) { toast.error(e.message); return; }
    toast.error(apiMessage(e, "Nothing was published. Try again: tips are never created twice."));
  } finally { busy.value = false; }
}
const COLS: { c: GridColumn; label: string; w: string }[] = [
  { c: "kickoff", label: "Kickoff (GMT)", w: "w-[11.5rem]" }, { c: "home", label: "Home", w: "w-40" }, { c: "away", label: "Away", w: "w-40" },
  { c: "league", label: "League", w: "w-40" }, { c: "pick", label: "Pick", w: "w-40" }, { c: "category", label: "Market", w: "w-40" },
  { c: "odds", label: "Odds", w: "w-20" }, { c: "isVip", label: "VIP", w: "w-12" }, { c: "publishAt", label: "Publish at (GMT)", w: "w-[11.5rem]" },
];
const publishLabel = computed(() => `Publish ${ready.value.length} ${ready.value.length === 1 ? "tip" : "tips"}`);
</script>

<template>
  <div class="pb-28">
    <AdminPageHeader title="Bulk tips" :crumbs="[{ to: '/admin', label: 'Admin' }, { to: '/admin/tips', label: 'Tips' }, { label: 'Bulk' }]">
      <UiButton size="sm" variant="secondary" to="/admin/tips/create"><UiIcon name="zap" :size="16" />Quick post</UiButton>
    </AdminPageHeader>
    <p id="grid-help" class="mb-3 text-muted">One row per tip, times in GMT. <span class="hidden md:inline">Tab moves between cells, Enter adds a row, and you can paste cells copied from a spreadsheet (columns in this order).</span> Empty “Publish at” means publish now.</p>

    <!-- desktop: grid -->
    <div v-if="!narrow" class="card overflow-x-auto">
      <table class="w-full min-w-[1100px] border-collapse text-sm" aria-describedby="grid-help">
        <caption class="sr-only">New tips, one row per tip</caption>
        <thead class="bg-surface2 text-left text-xs font-semibold text-muted">
          <tr><th scope="col" class="w-10 px-2 py-2">#</th><th v-for="h in COLS" :key="h.c" scope="col" class="px-1.5 py-2" :class="h.w">{{ h.label }}</th><th scope="col" class="w-10 px-2"><span class="sr-only">Row actions</span></th></tr>
        </thead>
        <tbody>
          <template v-for="(c, i) in checked" :key="c.r.id">
            <tr class="border-t border-line align-top" :class="c.ok ? '' : c.blank ? '' : 'bg-lost-soft/30'" @keydown="onGridKey($event, i)">
              <th scope="row" class="px-2 py-2 text-left text-xs font-semibold tabular-nums text-muted">
                <span class="sr-only">Row </span>{{ i + 1 }}
                <UiIcon v-if="c.ok" name="circleCheck" :size="14" class="ml-0.5 text-won" label="Ready" />
              </th>
              <td class="px-1 py-1.5"><input :id="cellId(i, 'kickoff')" type="datetime-local" class="input input-sm" :class="cellError(i, 'kickoff') ? 'input-error' : ''" :value="c.r.d.kickoff" :aria-label="`Kickoff, row ${i + 1}`" :aria-invalid="!!cellError(i, 'kickoff') || undefined" @input="patch(i, { kickoff: ($event.target as HTMLInputElement).value })" @paste="onPaste($event, i, 'kickoff')" /></td>
              <td class="px-1 py-1.5"><AdminComboInput :model-value="c.r.d.home" type="team" :label="`Home, row ${i + 1}`" hide-label compact :input-id="cellId(i, 'home')" :invalid="!!cellError(i, 'home')" @update:model-value="(v: string) => patch(i, { home: v })" @select="(s: Suggestion) => onTeam(i, 'home', s)" @paste="onPaste($event, i, 'home')" /></td>
              <td class="px-1 py-1.5"><AdminComboInput :model-value="c.r.d.away" type="team" :label="`Away, row ${i + 1}`" hide-label compact :input-id="cellId(i, 'away')" :invalid="!!cellError(i, 'away')" @update:model-value="(v: string) => patch(i, { away: v })" @select="(s: Suggestion) => onTeam(i, 'away', s)" @paste="onPaste($event, i, 'away')" /></td>
              <td class="px-1 py-1.5"><AdminComboInput :model-value="c.r.d.league" type="league" :label="`League, row ${i + 1}`" hide-label compact :input-id="cellId(i, 'league')" :invalid="!!cellError(i, 'league')" @update:model-value="(v: string) => patch(i, { league: v })" @select="(s: Suggestion) => patch(i, { league: s.value, ...(s.country ? { country: s.country } : {}) })" @paste="onPaste($event, i, 'league')" /></td>
              <td class="px-1 py-1.5"><AdminComboInput :model-value="c.r.d.pick" type="pick" :label="`Pick, row ${i + 1}`" hide-label compact :input-id="cellId(i, 'pick')" :invalid="!!cellError(i, 'pick')" @update:model-value="(v: string) => patch(i, { pick: v })" @select="(s: Suggestion) => patch(i, { pick: s.value, ...(s.category ? { category: s.category } : {}) })" @paste="onPaste($event, i, 'pick')" /></td>
              <td class="px-1 py-1.5"><select :id="cellId(i, 'category')" class="input input-sm" :value="c.r.d.category" :aria-label="`Market, row ${i + 1}`" @change="patch(i, { category: ($event.target as HTMLSelectElement).value })" @paste="onPaste($event, i, 'category')"><option value="">Market</option><option v-for="m in marketOptions(c.r.d.category)" :key="m" :value="m">{{ m }}</option></select></td>
              <td class="px-1 py-1.5"><input :id="cellId(i, 'odds')" type="text" inputmode="decimal" class="input input-sm tabular-nums" :class="cellError(i, 'odds') ? 'input-error' : ''" :value="c.r.d.odds" placeholder="1.85" :aria-label="`Odds, row ${i + 1}`" :aria-invalid="!!cellError(i, 'odds') || undefined" @input="patch(i, { odds: ($event.target as HTMLInputElement).value })" @paste="onPaste($event, i, 'odds')" /></td>
              <td class="px-1 py-1.5 text-center"><input :id="cellId(i, 'isVip')" type="checkbox" class="mt-2.5 h-5 w-5" :checked="c.r.d.isVip" :aria-label="`VIP, row ${i + 1}`" @change="patch(i, { isVip: ($event.target as HTMLInputElement).checked })" /></td>
              <td class="px-1 py-1.5"><input :id="cellId(i, 'publishAt')" type="datetime-local" class="input input-sm" :class="cellError(i, 'publishAt') ? 'input-error' : ''" :value="c.r.d.publishAt" :aria-label="`Publish at, row ${i + 1}`" :aria-invalid="!!cellError(i, 'publishAt') || undefined" @input="patch(i, { publishAt: ($event.target as HTMLInputElement).value })" @paste="onPaste($event, i, 'publishAt')" /></td>
              <td class="px-1 py-1.5"><button type="button" class="btn btn-ghost btn-sm text-muted" :aria-label="`Remove row ${i + 1}`" @click="removeRow(i)"><UiIcon name="trash" :size="16" /></button></td>
            </tr>
            <tr v-if="!c.blank && c.issues.length">
              <td />
              <td :colspan="COLS.length + 1" class="px-1.5 pb-2 text-xs">
                <span v-for="(x, n) in c.issues" :key="n" class="mr-3 inline-flex items-center gap-1" :class="x.level === 'error' ? 'text-lost' : 'text-warning'"><UiIcon :name="x.level === 'error' ? 'circleAlert' : 'alert'" :size="12" />{{ x.message }}</span>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- phone: one card per row -->
    <div v-else class="space-y-3">
      <AdminDraftCard v-for="(c, i) in checked" :key="c.r.id" :draft="c.r.d" :issues="c.issues" :title="`Tip ${i + 1}`" :start-open="c.blank" removable show-schedule @change="(p) => patch(i, p)" @remove="removeRow(i)" />
    </div>

    <div class="mt-3 flex flex-wrap gap-2">
      <UiButton size="sm" variant="secondary" @click="addRow()"><UiIcon name="plus" :size="16" />Add row</UiButton>
      <UiButton size="sm" variant="ghost" @click="clearEmpty">Remove empty rows</UiButton>
    </div>

    <div class="action-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:left-52">
      <div class="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <p class="flex-1 text-sm text-muted" role="status" aria-live="polite">{{ ready.length }} ready<template v-if="problems">, <span class="font-semibold text-lost">{{ problems }} with problems</span></template></p>
        <UiButton :disabled="!ready.length" :loading="busy" class="w-full sm:w-auto" @click="publish">{{ publishLabel }}</UiButton>
      </div>
    </div>
  </div>
</template>
