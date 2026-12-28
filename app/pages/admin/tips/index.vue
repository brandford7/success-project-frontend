<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { QueryTipsDto, Tip } from "~/types/tip";
import { scheduleProblem } from "~/utils/tipDrafts";
import { createSearchInput, createLatestGate, SEARCH_MAX } from "~/utils/searchInput";
import { adminTipsQuery, rejectsSearchIn, matchesTeamsOrLeague, tipRowActions } from "~/utils/adminTips";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: tips", robots: "noindex" });

const api = useApiServices();
const tipsStore = useTipsStore();
const route = useRoute();
const router = useRouter();

// filters live in the URL (bookmarkable, survive reload); they apply on change, no Apply button
const q = (k: string) => (typeof route.query[k] === "string" ? (route.query[k] as string) : "");
const status = computed(() => q("status"));
const type = computed(() => q("type"));
const when = computed(() => q("when")); // upcoming | past | ""
const search = computed(() => q("q"));
const page = computed(() => Number(q("page")) || 1);
const limit = computed(() => Number(q("limit")) || 20);
function setQuery(patch: Record<string, string | number | undefined>) {
  const next: Record<string, any> = { ...route.query, page: undefined, ...patch };
  for (const k of Object.keys(next)) if (next[k] === "" || next[k] === undefined) delete next[k];
  router.replace({ query: next });
}
// Search teams or league: same behaviour as the public team search (300 ms debounce, from 2 characters, clearing or
// Escape applies at once, Enter applies now, the newest request wins).
const searchDraft = ref(search.value);
const searcher = createSearchInput((v) => setQuery({ q: v || undefined }));
searcher.sync(search.value);
watch(search, (v) => { if (v !== searcher.applied) { searcher.sync(v); searchDraft.value = v; } }); // back/forward
onBeforeUnmount(() => searcher.cancel());
function onSearchKey(e: KeyboardEvent) {
  if (e.key === "Enter") { e.preventDefault(); searcher.submit(searchDraft.value); }
  else if (e.key === "Escape" && searchDraft.value) { e.preventDefault(); searchDraft.value = ""; searcher.clear(); }
}

const rows = ref<Tip[]>([]);
const meta = ref({ total: 0, totalPages: 1 });
const loading = ref(true);
const failed = ref(false);
const searching = ref(false); // a search request is running: the current rows stay, with a spinner in the box
let localSearch = false; // the API predates searchIn: search on the client (see utils/adminTips)
const gate = createLatestGate();
async function load() {
  const req = gate.start();
  const filters = { status: status.value, type: type.value, when: when.value, q: search.value, page: page.value, limit: limit.value };
  if (rows.value.length && search.value) searching.value = true; else loading.value = true;
  failed.value = false;
  const fetchList = (local: boolean) => api.tips.list(adminTipsQuery(filters, new Date(), { localSearch: local && !!search.value }), req.signal);
  try {
    let r;
    try { r = await fetchList(localSearch); }
    catch (e) { if (localSearch || !rejectsSearchIn(e)) throw e; localSearch = true; r = await fetchList(true); }
    if (!req.isCurrent()) return;
    if (localSearch && search.value) {
      const hits = r.data.filter((t) => matchesTeamsOrLeague(t, search.value));
      const size = limit.value;
      rows.value = hits.slice((page.value - 1) * size, page.value * size);
      meta.value = { total: hits.length, totalPages: Math.max(1, Math.ceil(hits.length / size)) };
    } else {
      rows.value = r.data;
      meta.value = { total: r.meta.total, totalPages: r.meta.totalPages };
    }
  } catch (e: any) {
    if (!req.isCurrent() || e?.code === "ERR_CANCELED" || e?.name === "CanceledError") return;
    failed.value = true;
  } finally { if (req.isCurrent()) { loading.value = false; searching.value = false; } }
}
onMounted(load);
watch(() => route.query, load);

// Sorting (current page): default = upcoming by kickoff (soonest first), then results (most recent first).
// Column heads toggle ascending/descending; the choice lives in the URL (?sort=kickoff:asc).
type SortKey = "default" | "match" | "odds" | "status" | "kickoff";
const sort = computed(() => { const [k, d] = (q("sort") || "default").split(":"); return { key: (k || "default") as SortKey, dir: d === "desc" ? -1 : 1 }; });
const sorted = computed(() => {
  const r = [...rows.value];
  const { key, dir } = sort.value;
  const k = (t: Tip) => +new Date(t.kickoffTime);
  if (key === "default") {
    const up = r.filter((t) => t.status === "pending").sort((a, b) => k(a) - k(b));
    const done = r.filter((t) => t.status !== "pending").sort((a, b) => k(b) - k(a));
    return [...up, ...done];
  }
  const val = (t: Tip): number | string => (key === "match" ? t.match.toLowerCase() : key === "odds" ? Number(t.odds) : key === "status" ? t.status : k(t));
  return r.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * dir);
});
function sortBy(key: SortKey) {
  const cur = sort.value;
  setQuery({ sort: cur.key === key ? (cur.dir === 1 ? `${key}:desc` : undefined) : `${key}:asc`, page: page.value > 1 ? page.value : undefined });
}
const ariaSort = (key: SortKey) => (sort.value.key === key ? (sort.value.dir === 1 ? "ascending" : "descending") : "none");

const toDelete = ref<Tip | null>(null);
function onRowAction(tip: Tip, key: string) { if (key === "delete") toDelete.value = tip; } // edit and duplicate are links
const busy = ref(false);
async function doDelete() {
  if (!toDelete.value) return;
  busy.value = true;
  try {
    await tipsStore.deleteTip(toDelete.value.id);
    toast.success("Tip deleted");
    toDelete.value = null;
    await load();
  } catch (e) { toast.error(apiMessage(e, "Could not delete the tip")); } finally { busy.value = false; }
}
// --- scheduled tips (not public yet) ---
const scheduled = ref<Tip[]>([]);
const scheduledSupported = ref(true);
// admins see publishAt on GET /tips: a future publishAt means scheduled (public within ~30 s of that time)
async function loadScheduled() {
  try {
    const r = await api.tips.list({ status: "pending" as any, page: 1, limit: 100 });
    scheduled.value = r.data.filter((t) => t.publishAt && +new Date(t.publishAt) > Date.now()).sort((a, b) => +new Date(a.publishAt!) - +new Date(b.publishAt!));
  } catch { /* the main list shows its own error */ }
}
onMounted(loadScheduled);
const isScheduled = (t: Tip) => !!t.publishAt && +new Date(t.publishAt) > Date.now();
const toGmtInput = (iso: string) => new Date(iso).toISOString().slice(0, 16);
const editing = ref<Tip | null>(null);
const newTime = ref("");
const scheduleError = computed(() => (editing.value ? scheduleProblem(newTime.value, editing.value.kickoffTime) : ""));
function openSchedule(t: Tip) { editing.value = t; newTime.value = t.publishAt ? toGmtInput(t.publishAt) : ""; }
async function saveSchedule(publishAt: string | null) {
  const t = editing.value ?? publishNowTip.value;
  if (!t) return;
  busy.value = true;
  try {
    await api.adminTips.setSchedule(t.id, publishAt);
    toast.success(publishAt ? "Schedule updated" : "Published now");
    editing.value = null; publishNowTip.value = null;
    await Promise.all([loadScheduled(), load()]);
  } catch (e) { toast.error(apiMessage(e, "Could not change the schedule")); } finally { busy.value = false; }
}
const publishNowTip = ref<Tip | null>(null);

const STATUSES = [["", "All statuses"], ["pending", "Pending"], ["won", "Won"], ["lost", "Lost"], ["void", "Void"]];
const TYPES = [["", "Free and VIP"], ["free", "Free"], ["vip", "VIP"]];
const WHENS = [["", "Any kickoff"], ["upcoming", "Upcoming"], ["past", "Past kickoff"]];
</script>

<template>
  <div>
    <AdminPageHeader title="Tips" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Tips' }]">
      <UiButton size="sm" variant="secondary" to="/admin/tips/bulk"><UiIcon name="list" :size="16" />Bulk grid</UiButton>
      <UiButton size="sm" to="/admin/tips/create"><UiIcon name="zap" :size="16" />Quick post</UiButton>
    </AdminPageHeader>

    <section v-if="scheduledSupported && scheduled.length" class="card mb-4 overflow-hidden" aria-labelledby="sch-h">
      <h2 id="sch-h" class="flex items-center gap-2 border-b border-line px-4 py-2.5 font-sans text-sm font-semibold"><UiIcon name="clock" :size="16" class="text-info" />Scheduled, not public yet <span class="font-normal text-muted">({{ scheduled.length }})</span></h2>
      <ul class="divide-y divide-line">
        <li v-for="tip in scheduled" :key="tip.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div class="min-w-[14rem] flex-1">
            <p class="font-semibold">{{ tip.match }} <UiVipBadge v-if="tip.isVip" /></p>
            <p class="text-xs text-muted">{{ formatPick(tip.pick) }} @ {{ Number(tip.odds).toFixed(2) }} · kickoff {{ formatShortDateTime(tip.kickoffTime) }} GMT</p>
          </div>
          <span class="pill bg-info-soft text-info"><UiIcon name="clock" :size="12" />Publishes {{ formatShortDateTime(tip.publishAt!) }} GMT</span>
          <div class="flex flex-wrap gap-1">
            <UiButton size="sm" variant="secondary" @click="openSchedule(tip)">Change time</UiButton>
            <UiButton size="sm" variant="ghost" @click="publishNowTip = tip">Publish now</UiButton>
            <NuxtLink :to="`/admin/tips/${tip.id}/edit`" class="btn btn-ghost btn-sm" :aria-label="`Edit ${tip.match}`"><UiIcon name="edit" :size="16" /></NuxtLink>
          </div>
        </li>
      </ul>
    </section>

    <div class="mb-3 flex flex-wrap items-end gap-2" role="search">
      <div class="relative w-full sm:w-auto sm:min-w-[200px] sm:max-w-xs sm:flex-1">
        <label for="tq" class="sr-only">Search teams or league</label>
        <UiIcon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input id="tq" v-model="searchDraft" type="search" class="input input-sm pl-9 pr-9" placeholder="Search teams or league" :maxlength="SEARCH_MAX" autocomplete="off" enterkeyhint="search" :aria-busy="searching || undefined" @input="searcher.input(searchDraft)" @keydown="onSearchKey" />
        <span v-if="searching" class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true"><UiIcon name="loader" :size="16" class="animate-spin" /></span>
      </div>
      <label class="sr-only" for="fs">Status</label>
      <select id="fs" class="input input-sm w-auto" :value="status" @change="setQuery({ status: ($event.target as HTMLSelectElement).value })"><option v-for="o in STATUSES" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select>
      <label class="sr-only" for="ft">Type</label>
      <select id="ft" class="input input-sm w-auto" :value="type" @change="setQuery({ type: ($event.target as HTMLSelectElement).value })"><option v-for="o in TYPES" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select>
      <label class="sr-only" for="fw">Kickoff</label>
      <select id="fw" class="input input-sm w-auto" :value="when" @change="setQuery({ when: ($event.target as HTMLSelectElement).value })"><option v-for="o in WHENS" :key="o[0]" :value="o[0]">{{ o[1] }}</option></select>
      <span class="ml-auto text-muted" aria-live="polite">{{ meta.total }} {{ meta.total === 1 ? "tip" : "tips" }}</span>
    </div>

    <div class="card overflow-hidden">
      <div v-if="loading" class="space-y-px"><div v-for="i in 8" :key="i" class="skeleton h-11 rounded-none" /></div>
      <UiEmptyState v-else-if="failed" title="Tips did not load" text="The API did not answer." icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
      <UiEmptyState v-else-if="!rows.length" :title="search ? `No tips match &quot;${search}&quot;` : 'No tips match these filters'" icon="list"><UiButton size="sm" variant="secondary" @click="searchDraft = ''; searcher.sync(''); router.replace({ query: {} })">Clear filters</UiButton></UiEmptyState>
      <template v-else>
        <!-- phones: two-line list items; a tap opens edit, the "More actions" menu has Edit, Duplicate and Delete -->
        <ul class="divide-y divide-line md:hidden">
          <li v-for="tip in sorted" :key="tip.id" class="flex items-stretch">
            <NuxtLink :to="`/admin/tips/${tip.id}/edit`" class="block min-w-0 flex-1 px-4 py-3 hover:bg-surface2">
              <span class="flex items-center gap-2"><span class="min-w-0 flex-1 truncate font-semibold">{{ tip.match }}</span><UiVipBadge v-if="tip.isVip" /><span v-if="isScheduled(tip)" class="pill bg-info-soft text-info">Scheduled</span><UiStatusPill v-else :status="tip.status" /></span>
              <span class="mt-1 flex flex-wrap gap-x-3 text-xs text-muted"><span>{{ formatPick(tip.pick) }}</span><span class="tabular-nums">@ {{ Number(tip.odds).toFixed(2) }}</span><span>{{ formatShortDateTime(tip.kickoffTime) }}</span></span>
            </NuxtLink>
            <div class="flex items-center border-l border-line"><AdminRowMenu :items="tipRowActions(tip.id)" :label="`More actions for ${tip.match}`" @select="(k: string) => onRowAction(tip, k)" /></div>
          </li>
        </ul>
        <div class="hidden overflow-x-auto md:block">
          <table class="admin-table">
            <caption class="sr-only">Tips</caption>
            <thead><tr>
              <th scope="col" :aria-sort="ariaSort('match')"><button type="button" class="inline-flex items-center gap-1 hover:text-fg" @click="sortBy('match')">Match<UiIcon name="arrowUpDown" :size="12" /></button></th>
              <th scope="col">Pick</th>
              <th scope="col" class="text-right" :aria-sort="ariaSort('odds')"><button type="button" class="inline-flex items-center gap-1 hover:text-fg" @click="sortBy('odds')">Odds<UiIcon name="arrowUpDown" :size="12" /></button></th>
              <th scope="col" :aria-sort="ariaSort('status')"><button type="button" class="inline-flex items-center gap-1 hover:text-fg" @click="sortBy('status')">Status<UiIcon name="arrowUpDown" :size="12" /></button></th>
              <th scope="col">Type</th>
              <th scope="col" :aria-sort="ariaSort('kickoff')"><button type="button" class="inline-flex items-center gap-1 hover:text-fg" @click="sortBy('kickoff')">Kickoff (GMT)<UiIcon name="arrowUpDown" :size="12" /></button></th>
              <th scope="col" class="text-right"><span class="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>
              <tr v-for="tip in sorted" :key="tip.id">
                <td><span class="block font-semibold">{{ tip.match }}</span><span class="block text-xs text-muted">{{ tip.league }}</span></td>
                <td>{{ formatPick(tip.pick) }}</td>
                <td class="text-right tabular-nums">{{ Number(tip.odds).toFixed(2) }}</td>
                <td><span v-if="isScheduled(tip)" class="pill bg-info-soft text-info"><UiIcon name="clock" :size="12" />Scheduled</span><UiStatusPill v-else :status="tip.status" /></td>
                <td><UiVipBadge v-if="tip.isVip" /><span v-else class="text-muted">Free</span></td>
                <td class="whitespace-nowrap">{{ formatShortDateTime(tip.kickoffTime) }}</td>
                <td class="whitespace-nowrap text-right">
                  <NuxtLink :to="`/admin/tips/${tip.id}/edit`" class="btn btn-ghost btn-sm" :aria-label="`Edit ${tip.match}`"><UiIcon name="edit" :size="16" /></NuxtLink>
                  <NuxtLink :to="`/admin/tips/create?from=${tip.id}`" class="btn btn-ghost btn-sm" :aria-label="`Duplicate ${tip.match}`" title="Duplicate"><UiIcon name="copy" :size="16" /></NuxtLink>
                  <button type="button" class="btn btn-ghost btn-sm text-lost" :aria-label="`Delete ${tip.match}`" @click="toDelete = tip"><UiIcon name="trash" :size="16" /></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <div v-if="meta.totalPages > 1" class="flex items-center justify-between border-t border-line px-3 py-2">
        <UiButton size="sm" variant="secondary" :disabled="page <= 1" @click="setQuery({ page: page - 1 })">Previous</UiButton>
        <span class="text-muted">Page {{ page }} of {{ meta.totalPages }}</span>
        <UiButton size="sm" variant="secondary" :disabled="page >= meta.totalPages" @click="setQuery({ page: page + 1 })">Next</UiButton>
      </div>
    </div>

    <UiModal :open="!!editing" title="Change publish time" @close="editing = null">
      <p v-if="editing" class="text-sm text-muted">{{ editing.match }}, kickoff {{ formatShortDateTime(editing.kickoffTime) }} GMT.</p>
      <label for="sch-at" class="label mt-3">Publish at (GMT)</label>
      <input id="sch-at" v-model="newTime" type="datetime-local" class="input" :aria-invalid="!!scheduleError || undefined" aria-describedby="sch-err" />
      <p id="sch-err" class="error-message" :class="scheduleError ? '' : 'sr-only'">{{ scheduleError }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <UiButton variant="secondary" @click="editing = null">Cancel</UiButton>
        <UiButton :disabled="!!scheduleError" :loading="busy" @click="saveSchedule(new Date(newTime + ':00Z').toISOString())">Save time</UiButton>
      </div>
    </UiModal>
    <AdminConfirmDialog :open="!!publishNowTip" :danger="false" title="Publish now?" :body="publishNowTip ? `${publishNowTip.match} becomes public straight away and the schedule is cancelled.` : ''" confirm-label="Publish now" :busy="busy" @close="publishNowTip = null" @confirm="saveSchedule(null)" />
    <AdminConfirmDialog :open="!!toDelete" title="Delete this tip?" :body="toDelete ? `${toDelete.match} will be removed permanently, with any predictions on it.` : ''" typed="DELETE" confirm-label="Delete tip" :busy="busy" @close="toDelete = null" @confirm="doDelete" />
  </div>
</template>
