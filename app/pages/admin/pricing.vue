<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { AdminPricing, Gateway } from "~/types/billing";
import { minorToPriceInput, priceInputToMinor } from "~/utils/adminPricing";
definePageMeta({ layout: "admin", middleware: "admin" });
useSeoMeta({ title: "Admin: VIP prices", robots: "noindex" });

const api = useApiServices();
const data = ref<AdminPricing | null>(null);
const loading = ref(true);
const failed = ref(false);
const busy = ref("");
// draft input per "planId:currency", reset from the server after every save
const drafts = reactive<Record<string, string>>({});
const invalid = reactive<Record<string, boolean>>({});

function fillDrafts() {
  for (const p of data.value?.plans ?? []) for (const c of data.value?.currencies ?? []) {
    drafts[`${p.id}:${c}`] = minorToPriceInput(p.prices[c]?.priceMinor);
    invalid[`${p.id}:${c}`] = false;
  }
}
async function load() {
  loading.value = true; failed.value = false;
  try { data.value = await api.adminPricing.get(); fillDrafts(); } catch { failed.value = true; } finally { loading.value = false; }
}
onMounted(load);

const GATEWAY_NAME: Record<Gateway, string> = { paystack: "Paystack", kora: "Korapay", crypto: "Crypto" };
const enabled = (c: string, g: Gateway) => !!data.value?.matrix.find((m) => m.currency === c && m.gateway === g)?.enabled;
const offeredText = computed(() => (data.value?.available.length ? data.value.available.join(", ") : "none"));

async function setGateway(currency: string, gateway: Gateway, on: boolean) {
  busy.value = `${currency}:${gateway}`;
  try {
    await api.adminPricing.setGateway({ currency, gateway, enabled: on });
    toast.success(`${GATEWAY_NAME[gateway]} ${on ? "on" : "off"} for ${currency}`);
    await load();
  } catch (e) { toast.error(apiMessage(e, "Could not change the setting")); await load(); } finally { busy.value = ""; }
}

async function savePrice(planId: string, planName: string, currency: string) {
  const key = `${planId}:${currency}`;
  const current = data.value?.plans.find((p) => p.id === planId)?.prices[currency] ?? null;
  const raw = drafts[key] ?? "";
  if (!raw.trim() && !current) { invalid[key] = false; return; } // nothing typed, no price yet
  const minor = priceInputToMinor(raw);
  if (minor == null) { invalid[key] = true; toast.error(`${planName} ${currency}: enter a price above 0 with at most 2 decimals`); return; }
  invalid[key] = false;
  if (current && current.priceMinor === minor) return;
  busy.value = key;
  try {
    await api.adminPricing.setPrice({ planId, currency, amount: raw.trim().replace(/,/g, "") });
    toast.success(`${planName}: ${formatMoney(minor, currency)}`);
    await load();
  } catch (e) { toast.error(apiMessage(e, "Could not save the price")); } finally { busy.value = ""; }
}

async function setActive(planId: string, planName: string, currency: string, on: boolean) {
  const key = `${planId}:${currency}`;
  busy.value = key;
  try {
    await api.adminPricing.setPrice({ planId, currency, isActive: on });
    toast.success(`${planName} ${currency} price ${on ? "on" : "off"}`);
    await load();
  } catch (e) { toast.error(apiMessage(e, "Could not change the price")); await load(); } finally { busy.value = ""; }
}
</script>

<template>
  <div>
    <AdminPageHeader title="VIP prices" :crumbs="[{ to: '/admin', label: 'Admin' }, { label: 'VIP prices' }]" />

    <p class="mt-2 flex max-w-3xl items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-warning" role="note"><UiIcon name="alert" :size="16" class="mt-0.5" />Only switch on a currency after confirming in your Paystack/Kora dashboard that it is enabled.</p>
    <p class="mt-2 max-w-3xl text-muted">Visitors see the currency of their country (Nigeria NGN, Kenya KES, Ghana GHS, everyone else USD) when it has a price and at least one payment method switched on, otherwise GHS. Crypto always charges US dollars: the GHS price is converted, any other currency pays the USD price.</p>

    <div v-if="loading && !data" class="skeleton mt-6 h-40" />
    <UiEmptyState v-else-if="failed" class="mt-6" title="Prices did not load" icon="alert"><UiButton size="sm" @click="load">Retry</UiButton></UiEmptyState>
    <template v-else-if="data">
      <p class="mt-4 font-semibold">Currencies visitors can pay in now: {{ offeredText }}</p>

      <section class="mt-6" aria-labelledby="gw-h">
        <h2 id="gw-h" class="mb-2 font-sans text-base font-semibold tracking-normal">Payment methods per currency</h2>
        <div class="card relative overflow-x-auto">
          <table class="admin-table">
            <caption class="sr-only">Which payment method may charge which currency</caption>
            <thead><tr><th scope="col">Currency</th><th v-for="g in data.gateways" :key="g" scope="col" class="text-center">{{ GATEWAY_NAME[g] }}</th></tr></thead>
            <tbody>
              <tr v-for="c in data.currencies" :key="c">
                <th scope="row" class="px-3 text-left font-semibold">{{ c }} <span class="font-normal text-muted">{{ CURRENCY_NAME[c] }}</span></th>
                <td v-for="g in data.gateways" :key="g" class="text-center">
                  <input type="checkbox" role="switch" class="switch" :checked="enabled(c, g)" :disabled="busy === `${c}:${g}`" :aria-label="`${GATEWAY_NAME[g]} for ${c}`" @change="setGateway(c, g, ($event.target as HTMLInputElement).checked)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-8" aria-labelledby="prices-h">
        <h2 id="prices-h" class="mb-1 font-sans text-base font-semibold tracking-normal">Prices</h2>
        <p class="mb-2 text-xs text-muted">Whole units (12000 for ₦12,000), up to 2 decimals. A price saves when you leave the field or press Enter. The switch under a price takes it off sale in that currency only. A GHS change also changes the base price.</p>
        <div class="card relative overflow-x-auto">
          <table class="admin-table">
            <caption class="sr-only">Price of each plan in each currency</caption>
            <thead><tr><th scope="col">Plan</th><th v-for="c in data.currencies" :key="c" scope="col" class="text-right">{{ c }}</th></tr></thead>
            <tbody>
              <tr v-for="p in data.plans" :key="p.id">
                <th scope="row" class="whitespace-nowrap px-3 text-left font-semibold">{{ p.name }}<span v-if="!p.isActive" class="pill ml-2 bg-void-soft text-void">Plan off</span></th>
                <td v-for="c in data.currencies" :key="c" class="py-2 text-right align-top">
                  <label class="sr-only" :for="`price-${p.id}-${c}`">{{ p.name }} price in {{ c }}</label>
                  <input :id="`price-${p.id}-${c}`" v-model="drafts[`${p.id}:${c}`]" class="input input-sm w-28 text-right tabular-nums" inputmode="decimal" autocomplete="off" :aria-invalid="invalid[`${p.id}:${c}`] || undefined" :class="invalid[`${p.id}:${c}`] ? 'border-lost' : ''" :disabled="busy === `${p.id}:${c}`" @blur="savePrice(p.id, p.name, c)" @keydown.enter.prevent="savePrice(p.id, p.name, c)" />
                  <div v-if="p.prices[c]" class="mt-1 flex items-center justify-end gap-1.5 text-xs text-muted">
                    <span>{{ p.prices[c]!.isActive ? "On sale" : "Off" }}</span>
                    <input type="checkbox" role="switch" class="switch" :checked="p.prices[c]!.isActive" :disabled="busy === `${p.id}:${c}`" :aria-label="`${p.name} ${c} price on sale`" @change="setActive(p.id, p.name, c, ($event.target as HTMLInputElement).checked)" />
                  </div>
                  <p v-else class="mt-1 text-xs text-muted">No price</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
