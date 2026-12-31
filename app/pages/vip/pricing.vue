<script setup lang="ts">
import { toast } from "@hoppscotch/vue-sonner";
import type { Gateway, Plan } from "~/types/billing";

const auth = useAuthStore();
const api = useApiServices();
useSeoMeta({
  title: "VIP plans and pricing",
  description: "VIP plans for every premium football pick with its reasoning. Pay by card, mobile money or crypto through Paystack, Korapay or NOWPayments. Cancel any time.",
});

// Plans in the visitor's currency: the server render uses the visitor's country (the page cache varies on it,
// nuxt.config routeRules); the switcher choice lives in the browser (useCurrencyChoice) and is applied after mount.
const wanted = ref<string | null>(null);
const { data: pricing, error, refresh, pending } = await useAsyncData("pricing", () => api.billing.pricing(import.meta.client ? (wanted.value ?? readCurrencyChoice()) : null));
const plans = computed<Plan[]>(() => pricing.value?.plans ?? []);
const currency = computed(() => pricing.value?.currency ?? "GHS");
const currencies = computed(() => pricing.value?.currencies ?? []);
const sorted = computed<Plan[]>(() => [...plans.value].sort((a, b) => a.priceMinor - b.priceMinor));

const selected = ref<Plan | null>(null);
const gateway = ref<Gateway>("paystack");
const paying = ref(false);
const failure = ref("");
const ALL_GATEWAYS = [
  { id: "paystack", name: "Paystack", desc: "Card or mobile money" },
  { id: "kora", name: "Korapay", desc: "Card or bank transfer" },
  { id: "crypto", name: "Crypto", desc: "Paid in USD, works from any country" },
] as const;
// only the gateways switched on for this currency (any plan); a plan without one shows it disabled
const offered = computed(() => new Set(plans.value.flatMap((p) => p.gateways ?? ["paystack", "kora", "crypto"])));
const gateways = computed(() => ALL_GATEWAYS.filter((g) => offered.value.has(g.id)));
const planTakes = (p: Plan | null, g: Gateway) => !!p && (p.gateways ?? ["paystack", "kora", "crypto"]).includes(g);

// NOWPayments refuses payments under USD 5. Plans are priced in local currency and converted by the backend at checkout,
// so crypto is offered only from a safe local-currency floor (configurable: NUXT_PUBLIC_CRYPTO_MIN_MINOR_<CUR>).
const config = useRuntimeConfig();
const CRYPTO_MIN_MINOR: Record<string, number> = { GHS: Number(config.public.cryptoMinMinorGhs) || 7500, USD: 500 };
// charging currency for the note under the plans (every plan is charged in its own currency, GHS today)
const chargeCurrency = computed(() => sorted.value[0]?.currency ?? "GHS");
const showUsd = computed(() => sorted.value.some((p) => approxUsd(p.priceMinor, p.currency, config.public.usdPerGhs)));
// crypto charges USD: the plan's USD price outside GHS (cryptoUsdMinor, or the price itself in USD), GHS converted
const cryptoUsd = (p: Plan) => (p.currency === "USD" ? p.priceMinor : p.cryptoUsdMinor ?? null);
const cryptoOk = (p: Plan | null) => !!p && planTakes(p, "crypto") && (p.currency === "GHS" ? p.priceMinor >= (CRYPTO_MIN_MINOR.GHS ?? 0) : (cryptoUsd(p) ?? 0) >= CRYPTO_MIN_MINOR.USD!);
const usable = (p: Plan | null, g: Gateway) => (g === "crypto" ? cryptoOk(p) : planTakes(p, g));
const gatewayNote = (g: (typeof ALL_GATEWAYS)[number]) => {
  const p = selected.value;
  if (g.id === "crypto") {
    if (!cryptoOk(p)) return cryptoFrom.value ? `Crypto is available on plans from ${cryptoFrom.value}` : "Not available for this plan";
    const usd = p ? cryptoUsd(p) : null;
    return usd != null && p?.currency !== "USD" ? `Charged as ${formatMoney(usd, "USD")} in crypto, works from any country` : g.desc;
  }
  return usable(p, g.id) ? g.desc : "Not available for this plan";
};
const cryptoFrom = computed(() => sorted.value.find((p) => cryptoOk(p))?.name ?? null);
watch([selected, gateways], () => {
  if (!usable(selected.value, gateway.value)) gateway.value = gateways.value.find((g) => usable(selected.value, g.id))?.id ?? "paystack";
});

// the headline plans are chosen by DURATION (1 day, 1 week, 1 month, 3 months), never by price order, so any other
// plan the backend lists (longer plans, or a test plan) goes behind "Longer plans" instead of displacing them.
// The weekly plan is stored as 7 days (see utils/planPeriod.ts).
const HEADLINE = [["day", 1], ["week", 1], ["month", 1], ["month", 3]] as const;
const shown = computed(() => HEADLINE.map(([u, n]) => plans.value.filter((p) => { const per = planPeriod(p); return per.unit === u && per.count === n; }).sort((a, b) => a.priceMinor - b.priceMinor)[0]).filter(Boolean) as Plan[]);
const longer = computed(() => plans.value.filter((p) => !shown.value.includes(p)).sort((a, b) => periodMonths(a) - periodMonths(b) || a.priceMinor - b.priceMinor));
const showLonger = ref(false);

function pickDefault() {
  const monthly = shown.value.find((p) => { const per = planPeriod(p); return per.unit === "month" && per.count === 1; });
  selected.value = shown.value.find((p) => p.isPopular) ?? monthly ?? shown.value[0] ?? null;
}
// a new currency re-prices the same plan (by code), so the selection is kept
watch(plans, (list) => { const code = selected.value?.code; selected.value = list.find((p) => p.code === code) ?? null; if (!selected.value) pickDefault(); });

onMounted(() => {
  auth.hydrate();
  pickDefault();
  const choice = readCurrencyChoice();
  if (choice && choice !== currency.value && currencies.value.includes(choice)) { wanted.value = choice; refresh(); }
});

const switching = ref(false);
async function chooseCurrency(c: string) {
  if (c === currency.value) return;
  saveCurrencyChoice(c);
  wanted.value = c;
  checkout.value = null;
  switching.value = true;
  try { await refresh(); } finally { switching.value = false; }
}

const checkout = ref<{ url: string; reference: string; gateway: string } | null>(null);

async function pay() {
  failure.value = "";
  if (!selected.value) return;
  if (!auth.isAuthenticated) return navigateTo({ path: "/auth/login", query: { redirect: "/vip/pricing" } });
  // Popup blockers only allow tabs opened synchronously in the click, so open it before awaiting the API.
  let tab: Window | null = null;
  try {
    tab = window.open("", "_blank");
    if (tab) tab.document.title = "Opening secure checkout…";
  } catch {}
  paying.value = true;
  try {
        // the server prices plan + currency + gateway itself and refuses a pair that is switched off
    const r = await api.billing.initialize(selected.value.code, gateway.value, selected.value.currency);
    const record = JSON.stringify({ reference: r.reference, gateway: r.gateway });
    // localStorage too: the gateway returns the user to the new tab, which has its own sessionStorage
    try { sessionStorage.setItem("ssb.pay", record); localStorage.setItem("ssb.pay", record); } catch {}
    const dest = new URL(r.authorizationUrl, window.location.origin);
    // never navigate to javascript:/data: or plain-http gateways
    if (dest.protocol !== "https:" && !(dest.protocol === "http:" && dest.hostname === "localhost")) throw new Error("Unexpected checkout URL");
    if (tab && !tab.closed) {
      tab.opener = null;
      tab.location.replace(dest.toString());
      checkout.value = { url: dest.toString(), reference: r.reference, gateway: r.gateway };
      toast.message("Secure checkout opened in a new tab");
      paying.value = false;
    } else {
      toast.message("Redirecting to secure checkout…");
      window.location.assign(dest.toString());
    }
  } catch (e: any) {
    try { tab?.close(); } catch {}
    failure.value = apiMessage(e, "Could not start checkout. Please try again.");
    paying.value = false;
  }
}
</script>

<template>
  <!-- page root is not a div: sections below are measured as sections (Hallmark render tier) -->
  <article>
    <section class="pitch-bg" aria-label="Page header">
      <div class="container-page py-6">
        <h1 class="text-3xl font-extrabold sm:text-4xl">VIP plans</h1>
        <p class="hero-muted mt-1 max-w-xl">Every VIP pick, with odds and reasoning.</p>
      </div>
    </section>

    <section class="container-page py-6">

      <div v-if="auth.hasActiveVip" class="vip-scope mt-6 rounded-card border p-4">
        <p class="font-semibold">You are a VIP member. Manage or renew from <NuxtLink to="/profile#membership" class="underline">your profile</NuxtLink>.</p>
      </div>

      <div v-if="currencies.length > 1" class="mt-6 flex flex-wrap items-center gap-3">
        <span id="cur-label" class="text-sm font-semibold">Currency</span>
        <div class="seg-group" :style="{ gridTemplateColumns: `repeat(${currencies.length}, minmax(0, 1fr))` }" role="radiogroup" aria-labelledby="cur-label">
          <button v-for="c in currencies" :key="c" type="button" role="radio" class="seg px-4" :aria-checked="currency === c" :title="CURRENCY_NAME[c]" :disabled="switching" @click="chooseCurrency(c)">{{ c }}</button>
        </div>
      </div>

      <UiSkeleton v-if="pending && !pricing" class="mt-8" :lines="4" height="3rem" />
      <UiEmptyState v-else-if="error" class="mt-8" title="Plans did not load" text="Try again in a moment." icon="alert"><UiButton @click="refresh()">Retry</UiButton></UiEmptyState>
      <template v-else>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" :class="switching ? 'opacity-60' : ''" :aria-busy="switching || undefined">
          <BillingPlanCard v-for="p in shown" :key="p.id" :plan="p" :badge="p.isPopular ? 'Recommended' : null" :selected="selected?.id === p.id" @select="selected = $event" />
        </div>
        <div v-if="longer.length" class="mt-4">
          <button type="button" class="btn btn-ghost min-h-tap" :aria-expanded="showLonger" aria-controls="longer-plans" @click="showLonger = !showLonger"><UiIcon :name="showLonger ? 'chevronDown' : 'chevronRight'" :size="16" />Longer plans</button>
          <div v-if="showLonger" id="longer-plans" class="mt-3 grid gap-4 md:grid-cols-3">
            <BillingPlanCard v-for="p in longer" :key="p.id" :plan="p" :badge="p.isPopular ? 'Recommended' : null" :selected="selected?.id === p.id" @select="selected = $event" />
          </div>
        </div>
        <p v-if="sorted.length" class="mt-4 max-w-2xl text-sm text-muted">
          <template v-if="chargeCurrency === 'GHS'">Prices are charged in Ghana cedis (GHS). Paying from another country? Your bank or card converts the amount automatically and may add a small fee.</template>
          <template v-else>Prices are charged in {{ CURRENCY_NAME[chargeCurrency] ?? chargeCurrency }} ({{ chargeCurrency }}). Your bank or card converts the amount automatically if your account uses another currency.</template>
          <template v-if="showUsd"> USD amounts are estimates; the final amount depends on your bank's rate.</template>
        </p>
      </template>

      <section v-if="selected" class="vip-scope mx-auto mt-8 max-w-2xl rounded-card border p-5 sm:p-6" aria-labelledby="checkout-h">
        <h2 id="checkout-h" class="text-xl font-extrabold">Pay for {{ selected.name }}</h2>
        <fieldset class="mt-4">
          <legend class="label">Payment method</legend>
          <div class="space-y-2" role="radiogroup">
            <label v-for="g in gateways" :key="g.id" class="flex min-h-tap cursor-pointer items-center gap-3 rounded-lg border px-3 py-2" :class="[gateway === g.id ? 'border-gold' : 'border-line', !usable(selected, g.id) ? 'cursor-not-allowed opacity-60' : '']">
              <input v-model="gateway" type="radio" name="gateway" :value="g.id" class="h-5 w-5" :disabled="!usable(selected, g.id)" />
              <span><span class="block font-semibold">{{ g.name }}</span><span class="block text-sm text-muted">{{ gatewayNote(g) }}</span></span>
            </label>
          </div>
        </fieldset>
        <p v-if="currency === 'GHS'" class="mt-2 text-sm text-muted">Outside Ghana? Pay by Visa or Mastercard (your bank must allow international online payments) or by crypto, which works from any country.</p>
        <p v-if="failure" role="alert" class="mt-3 rounded-lg border border-lost bg-surface p-2 text-sm">{{ failure }}</p>
        <div v-if="checkout" class="mt-4 rounded-lg border border-line p-4" role="status" aria-live="polite">
          <p class="flex items-center gap-2 font-semibold"><UiIcon name="externalLink" :size="18" class="text-gold" />Complete your payment in the new tab</p>
          <p class="mt-1 text-sm text-muted">VIP starts as soon as the gateway confirms the payment. Crypto can take a few minutes to confirm.</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <a :href="checkout.url" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Reopen checkout</a>
            <UiButton variant="gold" @click="navigateTo({ path: '/vip/callback', query: { gateway: checkout.gateway, reference: checkout.reference } })">I’ve paid, check status</UiButton>
            <button type="button" class="btn btn-ghost" @click="checkout = null">Change plan or method</button>
          </div>
        </div>
        <UiButton v-else class="mt-5" block size="lg" variant="gold" :loading="paying" @click="pay">{{ auth.isAuthenticated ? "Continue to payment" : "Sign in to subscribe" }}</UiButton>
        <p class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span class="inline-flex items-center gap-1.5"><UiIcon name="shieldCheck" :size="16" class="text-gold" />Secure checkout in a new tab</span>
          <span class="inline-flex items-center gap-1.5"><UiIcon name="rotateCcw" :size="16" class="text-gold" />Cancel any time</span>
          <span class="badge-18">18+</span>
        </p>
      </section>
      <div class="mt-12 border-t border-line pt-6"><TipsRecordPanel data-key="pricing-record" /></div>
    </section>
  </article>
</template>
