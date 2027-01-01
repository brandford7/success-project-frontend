<script setup lang="ts">
// Admin -> Promotions -> Booking codes. Daily routine: pick the bookmaker, paste its booking code, tick the tips it
// loads (total odds computed from them), add; repeat for the next bookmaker with the same tips ticked. Each slip has
// a "Copy Telegram post" button. Codes show on the site until the first kickoff in the slip.
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminPartner } from "~/types/promotions";
import { BOOKING_LABEL_MAX, bookingFormProblems, groupAdminCodes, oddsText, slipOdds, telegramPost, type AdminBookingCode, type AdminBookingTip } from "~/utils/booking";
const props = defineProps<{ partners: AdminPartner[] }>();
const api = useApiServices();
const siteUrl = String(useRuntimeConfig().public.siteUrl || "");

const codes = ref<AdminBookingCode[]>([]);
const tips = ref<AdminBookingTip[]>([]);
const loading = ref(true);
const failed = ref(false);
async function load() {
  loading.value = true; failed.value = false;
  try { [codes.value, tips.value] = await Promise.all([api.adminBooking.list(), api.adminBooking.tips()]); }
  catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);

const livePartners = computed(() => props.partners.filter((p) => p.active));
const form = reactive({ partnerId: "", code: "", label: "Today's free tips", isVip: false, tipIds: [] as string[] });
const touched = ref(false);
const busy = ref(false);
const problems = computed(() => bookingFormProblems(form));
const shown = (k: keyof typeof problems.value) => (touched.value ? problems.value[k] ?? "" : "");
// a free slip lists free tips only (a code would reveal a VIP pick); a VIP slip may mix both
const pickable = computed(() => tips.value.filter((t) => form.isVip || !t.isVip));
watch(() => form.isVip, (vip) => {
  if (!vip) form.tipIds = form.tipIds.filter((id) => !tips.value.find((t) => t.id === id)?.isVip);
  if (vip && form.label === "Today's free tips") form.label = "Today's VIP slip";
  if (!vip && form.label === "Today's VIP slip") form.label = "Today's free tips";
});
const ticked = computed(() => tips.value.filter((t) => form.tipIds.includes(t.id)));
const total = computed(() => slipOdds(ticked.value.map((t) => t.odds)));
const firstKickoff = computed(() => ticked.value.map((t) => t.kickoffTime).sort()[0] ?? null);
const usedPartners = computed(() => {
  const key = [...form.tipIds].sort().join(",");
  return new Set(codes.value.filter((c) => c.live && c.isVip === form.isVip && c.tips.map((t) => t.id).sort().join(",") === key).map((c) => c.partner.id));
});

async function add() {
  touched.value = true;
  if (Object.keys(problems.value).length) {
    nextTick(() => document.querySelector<HTMLElement>('#booking-form [aria-invalid="true"]')?.focus());
    return;
  }
  busy.value = true;
  try {
    const c = await api.adminBooking.create({ partnerId: form.partnerId, code: form.code.replace(/\s+/g, ""), label: form.label.trim(), tipIds: form.tipIds, totalOdds: total.value, isVip: form.isVip });
    codes.value = [c, ...codes.value];
    toast.success(`${c.partner.name} code ${c.code} added`);
    // next bookmaker for the same slip: keep the tips and the name
    form.code = ""; form.partnerId = livePartners.value.find((p) => !usedPartners.value.has(p.id))?.id ?? "";
    touched.value = false;
  } catch (e) { toast.error(apiMessage(e, "Could not add the code")); } finally { busy.value = false; }
}

const toDelete = ref<AdminBookingCode | null>(null);
const deleting = ref(false);
async function doDelete() {
  const c = toDelete.value; if (!c) return;
  deleting.value = true;
  try { await api.adminBooking.remove(c.id); codes.value = codes.value.filter((x) => x.id !== c.id); toast.success(`${c.partner.name} code ${c.code} deleted`); toDelete.value = null; }
  catch (e) { toast.error(apiMessage(e, "Could not delete the code")); } finally { deleting.value = false; }
}

const slips = computed(() => groupAdminCodes(codes.value));
async function copyPost(s: (typeof slips.value)[number]) {
  const live = s.codes.filter((c) => c.live);
  const text = telegramPost({ ...s, codes: live.length ? live : s.codes }, siteUrl);
  try { await navigator.clipboard.writeText(text); toast.success("Telegram post copied"); }
  catch { toast.error("Copy failed. Select the text in the preview instead."); preview.value = text; }
}
const preview = ref("");
const uid = useId();
</script>

<template>
  <section class="mt-8" aria-labelledby="booking-h">
    <div class="mb-2 flex flex-wrap items-baseline justify-between gap-3">
      <h2 id="booking-h" class="font-sans text-base font-semibold tracking-normal">Booking codes</h2>
      <span class="text-xs text-muted">Shown on the home page, today's tips, the tip pages and (VIP slips) the VIP page until the first kickoff.</span>
    </div>

    <div class="card divide-y divide-line">
      <form id="booking-form" class="space-y-4 px-3 py-4 sm:px-4" novalidate @submit.prevent="add">
        <div class="grid gap-4 sm:grid-cols-3">
          <div>
            <label :for="`${uid}-p`" class="label">Bookmaker</label>
            <select :id="`${uid}-p`" v-model="form.partnerId" class="input" :class="shown('partnerId') ? 'input-error' : ''" :aria-invalid="shown('partnerId') ? 'true' : undefined">
              <option value="" disabled>Choose</option>
              <option v-for="p in livePartners" :key="p.id" :value="p.id">{{ p.name }}{{ usedPartners.has(p.id) ? " (added)" : "" }}</option>
            </select>
            <p v-if="shown('partnerId')" class="error-message" role="alert">{{ shown("partnerId") }}</p>
          </div>
          <UiFormField v-model="form.code" label="Booking code" autocomplete="off" placeholder="e.g. 7HG2K" :error="shown('code')" />
          <div>
            <label :for="`${uid}-l`" class="label">Slip name</label>
            <input :id="`${uid}-l`" v-model="form.label" class="input" :maxlength="BOOKING_LABEL_MAX" :class="shown('label') ? 'input-error' : ''" :aria-invalid="shown('label') ? 'true' : undefined" />
            <p v-if="shown('label')" class="error-message" role="alert">{{ shown("label") }}</p>
          </div>
        </div>
        <label class="flex min-h-tap items-center gap-2">
          <input v-model="form.isVip" type="checkbox" class="h-5 w-5" />
          <span><span class="font-semibold">VIP slip</span> <span class="text-xs text-muted">Only live VIP members see it (VIP page and VIP tip pages). Needed when a VIP tip is ticked.</span></span>
        </label>

        <fieldset>
          <legend class="label">Tips in this slip <span class="font-normal text-muted">(to play, next 48 hours)</span></legend>
          <div v-if="loading" class="space-y-px"><div v-for="i in 3" :key="i" class="skeleton h-10 rounded-none" /></div>
          <p v-else-if="failed" class="text-sm text-muted">Tips did not load. <button type="button" class="font-semibold text-primary underline" @click="load">Retry</button></p>
          <p v-else-if="!pickable.length" class="text-sm text-muted">No tips to play in the next 48 hours{{ form.isVip ? "" : " (free tips)" }}. Post the day's tips first.</p>
          <ul v-else class="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line" :aria-invalid="shown('tipIds') ? 'true' : undefined">
            <li v-for="t in pickable" :key="t.id">
              <label class="flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface2">
                <input v-model="form.tipIds" type="checkbox" :value="t.id" class="h-5 w-5 shrink-0" />
                <span class="min-w-0 flex-1"><span class="font-semibold">{{ t.match }}</span><span class="text-muted"> · {{ formatPick(t.pick) }}</span><UiLocalTime :value="t.kickoffTime" format="kickoff" class="block text-xs text-muted" /></span>
                <span v-if="t.isVip" class="pill bg-gold-soft text-gold">VIP</span>
                <span v-if="t.scheduled" class="pill bg-info-soft text-info">Scheduled</span>
                <span class="tabular-nums">{{ oddsText(t.odds) }}</span>
              </label>
            </li>
          </ul>
          <p v-if="shown('tipIds')" class="error-message" role="alert">{{ shown("tipIds") }}</p>
        </fieldset>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm">
            <template v-if="ticked.length">{{ ticked.length }} {{ ticked.length === 1 ? "tip" : "tips" }} · total odds <span class="font-semibold tabular-nums">{{ oddsText(total) || "–" }}</span> · shown until <UiLocalTime v-if="firstKickoff" :value="firstKickoff" format="kickoff" /></template>
            <span v-else class="text-muted">Tick the tips the code loads.</span>
          </p>
          <UiButton type="submit" :loading="busy"><UiIcon name="plus" :size="16" />Add code</UiButton>
        </div>
      </form>

      <div class="px-3 py-3 sm:px-4">
        <h3 class="font-sans text-sm font-semibold tracking-normal">Today's codes</h3>
        <p v-if="!loading && !slips.length" class="mt-1 text-sm text-muted">No booking codes yet today.</p>
        <ul class="mt-1 divide-y divide-line">
          <li v-for="s in slips" :key="s.key" class="py-3">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p class="min-w-0 flex-1 basis-full font-semibold sm:basis-auto">{{ s.label }} <span v-if="s.isVip" class="pill bg-gold-soft text-gold">VIP</span></p>
              <span v-if="s.totalOdds" class="text-sm text-muted">Total odds {{ oddsText(s.totalOdds) }}</span>
              <button type="button" class="btn btn-secondary btn-sm" @click="copyPost(s)"><UiIcon name="send" :size="16" />Copy Telegram post</button>
            </div>
            <p class="mt-1 text-xs text-muted">{{ s.tips.map((t) => `${t.match}: ${formatPick(t.pick)} ${oddsText(t.odds)}`).join(" · ") }}</p>
            <ul class="mt-1">
              <li v-for="c in s.codes" :key="c.id" class="flex flex-wrap items-center gap-x-3 text-sm">
                <span class="min-w-[5.5rem] font-semibold">{{ c.partner.name }}</span>
                <code class="font-sans font-semibold tracking-wide">{{ c.code }}</code>
                <span class="pill" :class="c.live ? 'bg-won-soft text-won' : 'bg-void-soft text-void'">{{ c.live ? "Live" : "Expired" }}</span>
                <span class="text-xs text-muted">until <UiLocalTime :value="c.validUntil" format="kickoff" /></span>
                <button type="button" class="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-surface2 hover:text-lost" :aria-label="`Delete ${c.partner.name} code ${c.code}`" @click="toDelete = c"><UiIcon name="trash" :size="16" /></button>
              </li>
            </ul>
          </li>
        </ul>
        <div v-if="preview" class="mt-2">
          <label :for="`${uid}-pv`" class="label">Telegram post</label>
          <textarea :id="`${uid}-pv`" :value="preview" rows="10" readonly class="input font-mono text-xs" />
        </div>
      </div>
    </div>
    <AdminConfirmDialog :open="!!toDelete" title="Delete this booking code?" :body="toDelete ? `${toDelete.partner.name} code ${toDelete.code} stops showing on the site straight away.` : ''" confirm-label="Delete code" :busy="deleting" @close="toDelete = null" @confirm="doDelete" />
  </section>
</template>
