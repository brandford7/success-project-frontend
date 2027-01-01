<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminPartner, PromoSettings, PromoStats } from "~/types/promotions";
import { CLICK_PLACEMENT_LABEL, PLACEMENT_LABEL, apiUrl, isClickPlacement, countryName, formatCtr, isPlacement, logoBox, moveId, partnerStatus, statsRange } from "~/utils/promotions";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: promotions", robots: "noindex" });

const api = useApiServices();
const apiBase = String(useRuntimeConfig().public.apiBase || "");

/* ---------- partners ---------- */
const partners = ref<AdminPartner[]>([]);
const loading = ref(true);
const failed = ref(false);
const busyId = ref("");
async function load() {
  loading.value = true; failed.value = false;
  try { partners.value = await api.adminPromotions.list(); } catch { failed.value = true; } finally { loading.value = false; }
}

const editing = ref<AdminPartner | "new" | null>(null);
const openerId = ref("");
function openEdit(p: AdminPartner | "new") { openerId.value = p === "new" ? "new" : p.id; editing.value = p; }
function drawerReturn(): HTMLElement | null {
  return document.querySelector<HTMLElement>(openerId.value === "new" ? "#add-partner" : `[data-partner-id="${openerId.value}"] [data-edit]`);
}
function onSaved(p: AdminPartner) {
  const i = partners.value.findIndex((x) => x.id === p.id);
  if (i >= 0) partners.value.splice(i, 1, p); else partners.value.push(p);
  if (editing.value === "new") openerId.value = p.id;
}
function onDeleted(id: string) { partners.value = partners.value.filter((p) => p.id !== id); stats.value && loadStats(); }

async function setActive(p: AdminPartner, active: boolean) {
  busyId.value = p.id;
  try { onSaved(await api.adminPromotions.update(p.id, { active })); toast.success(active ? `${p.name} is on` : `${p.name} is off`); }
  catch (e) { toast.error(apiMessage(e, "Could not change the partner")); await load(); } finally { busyId.value = ""; }
}
async function move(p: AdminPartner, dir: -1 | 1) {
  const before = partners.value;
  const ids = moveId(before.map((x) => x.id), p.id, dir);
  if (ids.join() === before.map((x) => x.id).join()) return;
  partners.value = ids.map((id) => before.find((x) => x.id === id)!); // optimistic
  busyId.value = p.id;
  try {
    partners.value = await api.adminPromotions.reorder(ids);
    nextTick(() => document.querySelector<HTMLElement>(`[data-partner-id="${p.id}"] [data-move="${dir}"]:not([disabled])`)?.focus()
      ?? document.querySelector<HTMLElement>(`[data-partner-id="${p.id}"] [data-move]:not([disabled])`)?.focus());
    moved.value = `${p.name} moved to position ${ids.indexOf(p.id) + 1} of ${ids.length}`;
  } catch (e) { partners.value = before; toast.error(apiMessage(e, "Could not reorder")); } finally { busyId.value = ""; }
}
const moved = ref("");

const STATUS = {
  live: { label: "Live", cls: "bg-won-soft text-won" },
  scheduled: { label: "Scheduled", cls: "bg-info-soft text-info" },
  ended: { label: "Ended", cls: "bg-void-soft text-void" },
  off: { label: "Off", cls: "bg-void-soft text-void" },
} as const;
const now = ref(Date.now());
const statusOf = (p: AdminPartner) => STATUS[partnerStatus(p, now.value)];
const placementsText = (p: AdminPartner) => (p.placements.length ? p.placements.map((x) => PLACEMENT_LABEL[x] ?? x).join(", ") : "Nowhere (no placement ticked)");
const countriesText = (p: AdminPartner) => (p.countries.length ? (p.countries.length <= 4 ? p.countries.map(countryName).join(", ") : `${p.countries.length} countries`) : "All countries");
const logoSrc = (p: AdminPartner) => (p.logoUrl ? apiUrl(p.logoUrl, apiBase) : "");
const box = (p: AdminPartner) => logoBox(p, 24, 88);

/* ---------- settings ---------- */
const settings = ref<PromoSettings | null>(null);
const savingSettings = ref(false);
async function loadSettings() { try { settings.value = await api.adminPromotions.settings(); } catch { settings.value = null; } }
async function setListRow(on: boolean) {
  if (!settings.value) return;
  savingSettings.value = true;
  try { settings.value = await api.adminPromotions.saveSettings({ listRowEnabled: on }); toast.success(on ? "Sponsored list row on" : "Sponsored list row off"); }
  catch (e) { toast.error(apiMessage(e, "Could not save the setting")); await loadSettings(); } finally { savingSettings.value = false; }
}
const vipHiddenText = computed(() => (settings.value?.vipHidePlacements ?? []).filter(isPlacement).map((p) => PLACEMENT_LABEL[p].toLowerCase()).join(", "));

/* ---------- stats ---------- */
const days = ref<7 | 30>(7);
const stats = ref<PromoStats | null>(null);
const statsLoading = ref(false);
const statsFailed = ref(false);
async function loadStats() {
  statsLoading.value = true; statsFailed.value = false;
  const r = statsRange(days.value);
  try { stats.value = await api.adminPromotions.stats(r.from, r.to); } catch { statsFailed.value = true; } finally { statsLoading.value = false; }
}
watch(days, loadStats);
const statCells = computed(() => {
  const t = stats.value?.totals;
  return [
    { label: "Views", value: (t?.views ?? 0).toLocaleString("en-GB") },
    { label: "Clicks", value: (t?.clicks ?? 0).toLocaleString("en-GB") },
    { label: "Unique clicks", value: (t?.uniqueClicks ?? 0).toLocaleString("en-GB") },
    { label: "Click rate", value: formatCtr(t?.ctr ?? 0), hint: "Unique clicks per view" },
  ];
});
const placementName = (p: string) => (isClickPlacement(p) ? CLICK_PLACEMENT_LABEL[p] : "Unknown");

onMounted(() => { load(); loadSettings(); loadStats(); });
</script>

<template>
  <div>
    <AdminPageHeader title="Promotions" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'Promotions' }]">
      <UiButton id="add-partner" size="sm" @click="openEdit('new')"><UiIcon name="plus" :size="16" />Add partner</UiButton>
    </AdminPageHeader>

    <!-- partners -->
    <section aria-labelledby="partners-h">
      <div class="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="partners-h" class="font-sans text-base font-semibold tracking-normal">Partners</h2>
        <span class="text-xs text-muted">Order here is the order on the bookmakers page and in the footer.</span>
      </div>
      <div class="card overflow-hidden">
        <div v-if="loading" class="space-y-px"><div v-for="i in 3" :key="i" class="skeleton h-16 rounded-none" /></div>
        <UiEmptyState v-else-if="failed" title="Partners did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
        <UiEmptyState v-else-if="!partners.length" title="No partners yet" text="Add each bookmaker with its official logo, affiliate link and current offer. Nothing shows on the site until a partner is added." icon="megaphone">
          <UiButton size="sm" @click="openEdit('new')">Add partner</UiButton>
        </UiEmptyState>
        <ol v-else class="divide-y divide-line">
          <li v-for="(p, i) in partners" :key="p.id" :data-partner-id="p.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
            <div class="flex shrink-0" role="group" :aria-label="`Order of ${p.name}`">
              <button type="button" data-move="-1" class="inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface2 disabled:opacity-30" :disabled="i === 0 || !!busyId" :aria-label="`Move ${p.name} up`" @click="move(p, -1)"><UiIcon name="arrowUp" :size="16" /></button>
              <button type="button" data-move="1" class="inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface2 disabled:opacity-30" :disabled="i === partners.length - 1 || !!busyId" :aria-label="`Move ${p.name} down`" @click="move(p, 1)"><UiIcon name="arrowDown" :size="16" /></button>
            </div>
            <div class="flex w-[88px] shrink-0 items-center">
              <img v-if="logoSrc(p)" :src="logoSrc(p)" :width="box(p).width" :height="box(p).height" alt="" class="object-contain" :style="{ width: box(p).width + 'px', height: box(p).height + 'px' }" />
              <span v-else class="text-xs text-muted">No logo</span>
            </div>
            <div class="min-w-0 flex-1 basis-48">
              <p class="flex flex-wrap items-center gap-2"><span class="font-semibold">{{ p.name }}</span><span class="pill" :class="statusOf(p).cls">{{ statusOf(p).label }}</span><span v-if="p.promoCode" class="text-xs text-muted">Code {{ p.promoCode }}</span></p>
              <p class="mt-0.5 truncate text-xs text-muted">{{ placementsText(p) }} · {{ countriesText(p) }} · weight {{ p.weight }}</p>
              <p v-if="p.bonusHeadline" class="mt-0.5 truncate text-xs">{{ p.bonusHeadline }}</p>
            </div>
            <label class="flex min-h-tap items-center gap-2">
              <span class="text-xs text-muted">Active</span>
              <input type="checkbox" role="switch" class="switch" :checked="p.active" :disabled="busyId === p.id" :aria-label="`${p.name} active`" @change="setActive(p, ($event.target as HTMLInputElement).checked)" />
            </label>
            <button type="button" data-edit class="btn btn-secondary btn-sm" :aria-label="`Edit ${p.name}`" @click="openEdit(p)"><UiIcon name="edit" :size="16" />Edit</button>
          </li>
        </ol>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ moved }}</p>
    </section>

    <!-- booking codes (daily) and the 7-day VIP sign-up reward claims -->
    <AdminBookingCodes :partners="partners" />
    <AdminRewardClaims />

    <!-- settings -->
    <section class="mt-8" aria-labelledby="settings-h">
      <h2 id="settings-h" class="mb-2 font-sans text-base font-semibold tracking-normal">Settings</h2>
      <div class="card divide-y divide-line">
        <label class="flex min-h-tap items-center justify-between gap-4 px-3 py-3 sm:px-4">
          <span>
            <span class="block font-semibold">Sponsored row in tip lists</span>
            <span class="block text-xs text-muted">At most one per list, after the 8th tip. Partners need the "Sponsored list row" placement.</span>
          </span>
          <input type="checkbox" role="switch" class="switch" :checked="!!settings?.listRowEnabled" :disabled="!settings || savingSettings" @change="setListRow(($event.target as HTMLInputElement).checked)" />
        </label>
        <p v-if="settings && vipHiddenText" class="px-3 py-3 text-xs text-muted sm:px-4">VIP members never see: {{ vipHiddenText }}, or the AdSense slot. They still see the bet-this-tip line, the bookmakers page and the footer logos.</p>
        <p v-else-if="!settings" class="px-3 py-3 text-xs text-muted sm:px-4">Settings did not load. <button type="button" class="font-semibold text-primary underline" @click="loadSettings">Retry</button></p>
      </div>
    </section>

    <!-- stats -->
    <section class="mt-8" aria-labelledby="stats-h">
      <div class="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2 id="stats-h" class="font-sans text-base font-semibold tracking-normal">Views and clicks<span v-if="stats" class="ml-2 text-xs font-normal text-muted">{{ formatDate(stats.from) }} to {{ formatDate(stats.to) }}, GMT</span></h2>
        <div class="seg-group grid-cols-2" role="radiogroup" aria-label="Period">
          <button v-for="d in [7, 30] as const" :key="d" type="button" role="radio" class="seg px-4" :aria-checked="days === d" @click="days = d">{{ d }} days</button>
        </div>
      </div>
      <div v-if="statsLoading && !stats" class="skeleton h-24" />
      <UiEmptyState v-else-if="statsFailed" title="Statistics did not load" icon="alert"><UiButton size="sm" @click="loadStats">Retry</UiButton></UiEmptyState>
      <template v-else-if="stats">
        <AdminStatCells :cells="statCells" />
        <div class="card mt-3 overflow-x-auto" :aria-busy="statsLoading || undefined">
          <table v-if="stats.rows.length" class="admin-table">
            <caption class="sr-only">Views, clicks, unique clicks and click rate (unique clicks per view) by partner and placement</caption>
            <thead><tr><th scope="col">Partner</th><th scope="col">Placement</th><th scope="col" class="text-right">Views</th><th scope="col" class="text-right">Clicks</th><th scope="col" class="text-right">Unique clicks</th><th scope="col" class="text-right"><abbr title="Unique clicks per view" class="no-underline">Click rate</abbr></th></tr></thead>
            <tbody>
              <tr v-for="r in stats.rows" :key="r.partnerId + r.placement">
                <td class="font-semibold">{{ r.partnerName }}</td>
                <td class="whitespace-nowrap">{{ placementName(r.placement) }}</td>
                <td class="text-right tabular-nums">{{ r.views.toLocaleString("en-GB") }}</td>
                <td class="text-right tabular-nums">{{ r.clicks.toLocaleString("en-GB") }}</td>
                <td class="text-right tabular-nums">{{ (r.uniqueClicks ?? 0).toLocaleString("en-GB") }}</td>
                <td class="text-right tabular-nums">{{ formatCtr(r.ctr) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="px-4 py-4 text-muted">No views or clicks in this period.</p>
        </div>
      </template>
    </section>

    <AdminPartnerDrawer :partner="editing" :return-to="drawerReturn" @close="editing = null" @saved="onSaved" @deleted="onDeleted" />
  </div>
</template>
