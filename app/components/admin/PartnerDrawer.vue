<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminPartner } from "~/types/promotions";
import {
  PLACEMENTS, PLACEMENT_LABEL, VIP_HIDDEN, LOGO_TYPES, apiUrl, isoToLocalInput, logoBox, logoProblem, partnerBody, partnerFormProblems,
  type PartnerForm, type Placement,
} from "~/utils/promotions";
// Right-hand drawer (full-screen sheet on phones) to add or edit a partner: logo (checked here and again by the API),
// offer, link, countries, placements, dates and weight. `partner === null` = closed, `"new"` = add.
const props = defineProps<{ partner: AdminPartner | "new" | null; returnTo?: () => HTMLElement | null }>();
const emit = defineEmits<{ close: []; saved: [AdminPartner]; deleted: [string] }>();
const api = useApiServices();
const apiBase = String(useRuntimeConfig().public.apiBase || "");
const panel = ref<HTMLElement | null>(null);
const confirmDelete = ref(false);
const trap = useFocusTrap(panel, { onEscape: () => { if (!confirmDelete.value) emit("close"); }, returnTo: () => props.returnTo?.() ?? null });
const open = computed(() => props.partner !== null);
watch(open, (o) => (o ? nextTick(() => trap.activate()) : trap.deactivate()));
onMounted(() => { if (open.value) trap.activate(); });

const current = ref<AdminPartner | null>(null); // the saved partner (set after a create, so a failed logo upload can be retried)
const blank = (): PartnerForm => ({ name: "", slug: "", affiliateUrl: "", promoCode: "", bonusHeadline: "", bonusTerms: "", paymentMethods: "", countries: [], placements: ["tip_line", "bookmakers", "footer"], weight: 10, active: true, startsAt: "", endsAt: "" });
const form = reactive<PartnerForm>(blank());
const touched = ref(false);
const busy = ref(false);
const serverError = ref("");

// logo: a chosen file waits here (checked + previewed) until Save
const file = ref<File | null>(null);
const preview = ref("");
const fileInfo = ref<{ width: number; height: number } | null>(null);
const logoError = ref("");
const removeLogo = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

function clearFile() {
  if (preview.value) URL.revokeObjectURL(preview.value);
  file.value = null; preview.value = ""; fileInfo.value = null; logoError.value = "";
  if (fileInput.value) fileInput.value.value = "";
}
watch(() => props.partner, (p) => {
  clearFile(); touched.value = false; serverError.value = ""; removeLogo.value = false; confirmDelete.value = false;
  current.value = p && p !== "new" ? p : null;
  const c = current.value;
  Object.assign(form, c ? {
    name: c.name, slug: c.slug, affiliateUrl: c.affiliateUrl, promoCode: c.promoCode ?? "", bonusHeadline: c.bonusHeadline ?? "", bonusTerms: c.bonusTerms ?? "",
    paymentMethods: (c.paymentMethods ?? []).join(", "), countries: [...(c.countries ?? [])], placements: [...(c.placements ?? [])], weight: c.weight, active: c.active,
    startsAt: isoToLocalInput(c.startsAt), endsAt: isoToLocalInput(c.endsAt),
  } : blank());
}, { immediate: true });
onBeforeUnmount(clearFile);

async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  clearFile();
  if (!f) return;
  const head = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  let dims: { width: number; height: number } | undefined;
  const url = URL.createObjectURL(f);
  if ((LOGO_TYPES as readonly string[]).includes(f.type)) {
    dims = await new Promise((res) => { const img = new Image(); img.onload = () => res({ width: img.naturalWidth, height: img.naturalHeight }); img.onerror = () => res(undefined); img.src = url; });
  }
  const problem = logoProblem({ type: f.type, size: f.size, head, ...(dims ?? {}) }) ?? (dims ? null : "This image could not be read.");
  if (problem) { URL.revokeObjectURL(url); logoError.value = problem; if (fileInput.value) fileInput.value.value = ""; return; }
  file.value = f; preview.value = url; fileInfo.value = dims ?? null; removeLogo.value = false;
}

const problems = computed(() => partnerFormProblems(form));
const shown = (k: keyof PartnerForm) => (touched.value ? problems.value[k] : undefined);
const savedLogo = computed(() => (current.value?.logoUrl && !removeLogo.value ? apiUrl(current.value.logoUrl, apiBase) : ""));
const logoSrc = computed(() => preview.value || savedLogo.value);
const previewBox = computed(() => logoBox(file.value ? { logoWidth: fileInfo.value?.width ?? null, logoHeight: fileInfo.value?.height ?? null } : { logoWidth: current.value?.logoWidth ?? null, logoHeight: current.value?.logoHeight ?? null }, 32, 128));
const togglePlacement = (p: Placement, on: boolean) => { form.placements = on ? [...new Set([...form.placements, p])] : form.placements.filter((x) => x !== p); };

async function save() {
  touched.value = true;
  serverError.value = "";
  if (Object.keys(problems.value).length) {
    nextTick(() => panel.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    return;
  }
  busy.value = true;
  try {
    const body = partnerBody(form);
    let saved = current.value ? await api.adminPromotions.update(current.value.id, body) : await api.adminPromotions.create(body);
    current.value = saved;
    if (removeLogo.value && saved.logoUrl && !file.value) saved = await api.adminPromotions.removeLogo(saved.id);
    if (file.value) {
      try {
        saved = await api.adminPromotions.uploadLogo(saved.id, file.value);
        clearFile();
      } catch (e: any) {
        current.value = saved;
        emit("saved", saved);
        logoError.value = e?.response?.status === 413 ? "The logo is over 200 KB." : apiMessage(e, "The partner was saved, but the logo upload failed. Try again.");
        toast.error("Partner saved, logo not uploaded");
        return;
      }
    }
    current.value = saved;
    removeLogo.value = false;
    toast.success(props.partner === "new" ? "Partner added" : "Partner saved");
    emit("saved", saved);
    emit("close");
  } catch (e: any) {
    serverError.value = e?.response?.status === 409 ? "That slug is already used by another partner." : apiMessage(e, "Could not save the partner");
  } finally { busy.value = false; }
}

async function doDelete() {
  if (!current.value) return;
  busy.value = true;
  try {
    await api.adminPromotions.remove(current.value.id);
    toast.success("Partner deleted");
    emit("deleted", current.value.id);
    confirmDelete.value = false;
    emit("close");
  } catch (e) { toast.error(apiMessage(e, "Could not delete the partner")); } finally { busy.value = false; }
}
const title = computed(() => (current.value ? `Edit ${current.value.name}` : "Add partner"));
const fieldId = useId();
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex justify-end bg-scrim/50" @click.self="emit('close')">
      <aside ref="panel" role="dialog" aria-modal="true" :aria-labelledby="`${fieldId}-t`" tabindex="-1" class="flex h-full w-full max-w-[520px] flex-col border-l border-line bg-surface text-sm shadow-pop focus:outline-none">
        <header class="flex items-center gap-3 border-b border-line p-4">
          <h2 :id="`${fieldId}-t`" class="min-w-0 flex-1 truncate font-sans text-base font-semibold tracking-normal">{{ title }}</h2>
          <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" @click="emit('close')"><UiIcon name="x" /></button>
        </header>

        <form class="flex-1 space-y-6 overflow-y-auto p-4" novalidate @submit.prevent="save">
          <p v-if="serverError" class="rounded-lg bg-lost-soft px-3 py-2 text-lost" role="alert">{{ serverError }}</p>

          <!-- logo -->
          <section aria-labelledby="lg-h">
            <h3 id="lg-h" class="label">Logo</h3>
            <p :id="`${fieldId}-lh`" class="-mt-0.5 mb-2 text-xs text-muted">The official logo from the partner's affiliate dashboard. PNG, JPEG or WebP, 200 KB at most, 16 to 2000 px. A wide logo on a transparent background works best.</p>
            <div v-if="logoSrc" class="mb-2 grid grid-cols-2 overflow-hidden rounded-lg border border-line">
              <div class="flex h-16 items-center justify-center bg-surface px-3"><img :src="logoSrc" :width="previewBox.width" :height="previewBox.height" :alt="`${form.name || 'Partner'} logo preview`" class="object-contain" :style="{ width: previewBox.width + 'px', height: previewBox.height + 'px' }" /></div>
              <div class="flex h-16 items-center justify-center bg-fg px-3" title="On the opposite background"><img :src="logoSrc" :width="previewBox.width" :height="previewBox.height" alt="" class="object-contain" :style="{ width: previewBox.width + 'px', height: previewBox.height + 'px' }" /></div>
            </div>
            <p v-if="file && fileInfo" class="mb-2 text-xs text-muted">{{ file.name }}, {{ Math.ceil(file.size / 1024) }} KB, {{ fileInfo.width }} × {{ fileInfo.height }} px. Uploaded when you save.</p>
            <p v-else-if="savedLogo && current?.logoBytes" class="mb-2 text-xs text-muted">Current logo: {{ Math.ceil(current.logoBytes / 1024) }} KB<template v-if="current.logoWidth">, {{ current.logoWidth }} × {{ current.logoHeight }} px</template>.</p>
            <div class="flex flex-wrap items-center gap-2">
              <label class="btn btn-secondary btn-sm cursor-pointer focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[rgb(var(--ring))]">
                <UiIcon name="upload" :size="16" />{{ logoSrc ? "Replace logo" : "Choose logo" }}
                <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" :aria-describedby="`${fieldId}-lh${logoError ? ` ${fieldId}-le` : ''}`" @change="onFile" />
              </label>
              <button v-if="file" type="button" class="btn btn-ghost btn-sm" @click="clearFile">Cancel new logo</button>
              <button v-else-if="current?.logoUrl && !removeLogo" type="button" class="btn btn-danger-quiet btn-sm" @click="removeLogo = true">Remove logo</button>
              <span v-if="removeLogo" class="text-xs text-muted">The logo is removed when you save. <button type="button" class="font-semibold text-primary underline" @click="removeLogo = false">Keep it</button></span>
            </div>
            <p v-if="logoError" :id="`${fieldId}-le`" class="error-message" role="alert">{{ logoError }}</p>
          </section>

          <!-- partner and offer -->
          <section class="space-y-3" aria-label="Partner and offer">
            <UiFormField v-model="form.name" label="Name" required autocomplete="off" :error="shown('name')" />
            <UiFormField v-model="form.slug" label="Link name (slug)" hint="Used in the click link, /go/<slug>. Left empty, it is made from the name." autocomplete="off" :error="shown('slug')" />
            <UiFormField v-model="form.affiliateUrl" label="Affiliate link" type="url" inputmode="url" required autocomplete="off" hint="Never shown to visitors: clicks go through our redirect, which counts them." :error="shown('affiliateUrl')" />
            <UiFormField v-model="form.promoCode" label="Promo code" autocomplete="off" :error="shown('promoCode')" />
            <UiFormField v-model="form.bonusHeadline" label="Welcome offer" hint="As the partner words it today, up to 80 characters, e.g. 100% first deposit bonus. Write the offer in the currency of the countries you target." autocomplete="off" :error="shown('bonusHeadline')" />
            <div>
              <label :for="`${fieldId}-terms`" class="label">Key terms</label>
              <textarea :id="`${fieldId}-terms`" v-model="form.bonusTerms" rows="2" maxlength="200" class="input" :aria-invalid="shown('bonusTerms') ? 'true' : undefined" :aria-describedby="`${fieldId}-th`" />
              <p :id="`${fieldId}-th`" class="mt-1 text-xs" :class="shown('bonusTerms') ? 'text-lost' : 'text-muted'">{{ shown("bonusTerms") || `New customers, minimum deposit (in the local currency), wagering. ${form.bonusTerms.length}/200` }}</p>
            </div>
            <UiFormField v-model="form.paymentMethods" label="Payment methods" hint="Separated by commas, as offered in the countries you target, e.g. Visa, Mastercard, mobile money, bank transfer." autocomplete="off" :error="shown('paymentMethods')" />
          </section>

          <AdminCountryPicker v-model="form.countries" :error="shown('countries')" />

          <fieldset>
            <legend class="label">Where it shows</legend>
            <div class="grid gap-1 sm:grid-cols-2">
              <label v-for="p in PLACEMENTS" :key="p" class="flex min-h-tap cursor-pointer items-center gap-2.5 rounded-lg px-2 hover:bg-surface2">
                <input type="checkbox" class="h-5 w-5" :checked="form.placements.includes(p)" @change="togglePlacement(p, ($event.target as HTMLInputElement).checked)" />
                <span>{{ PLACEMENT_LABEL[p] }}<span v-if="VIP_HIDDEN.includes(p)" class="block text-xs text-muted">Not shown to VIP members</span></span>
              </label>
            </div>
            <p v-if="!form.placements.length" class="mt-1 text-xs text-muted">With no placement ticked, the partner shows nowhere.</p>
          </fieldset>

          <section class="grid gap-3 sm:grid-cols-2" aria-label="Schedule and rotation">
            <UiFormField v-model="form.startsAt" label="Starts (GMT)" type="datetime-local" hint="Empty = now" :error="shown('startsAt')" />
            <UiFormField v-model="form.endsAt" label="Ends (GMT)" type="datetime-local" hint="Empty = no end" :error="shown('endsAt')" />
            <UiFormField :model-value="String(form.weight)" label="Weight" type="number" inputmode="numeric" hint="1 to 100. Higher shows more often when partners share a spot." :error="shown('weight')" @update:model-value="form.weight = $event" />
            <label class="flex min-h-tap items-center justify-between gap-3 self-start sm:mt-6">
              <span><span class="block font-semibold">Active</span><span class="block text-xs text-muted">Off hides it everywhere</span></span>
              <input v-model="form.active" type="checkbox" role="switch" class="switch" />
            </label>
          </section>
          <button type="submit" class="sr-only" tabindex="-1">Save</button>
        </form>

        <footer class="flex flex-wrap items-center gap-2 border-t border-line p-4">
          <UiButton :loading="busy" @click="save">{{ current ? "Save partner" : "Add partner" }}</UiButton>
          <UiButton variant="secondary" @click="emit('close')">Cancel</UiButton>
          <span class="flex-1" />
          <button v-if="current" type="button" class="btn btn-danger-quiet btn-sm" @click="confirmDelete = true"><UiIcon name="trash" :size="16" />Delete</button>
        </footer>
      </aside>
    </div>
    <AdminConfirmDialog :open="confirmDelete" :title="`Delete ${current?.name ?? 'this partner'}?`" body="The partner, its logo and all of its click and view statistics are removed permanently." typed="DELETE" confirm-label="Delete partner" :busy="busy" @close="confirmDelete = false" @confirm="doDelete" />
  </Teleport>
</template>
