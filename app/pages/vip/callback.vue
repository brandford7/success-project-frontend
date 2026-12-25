<script setup lang="ts">
definePageMeta({ middleware: "auth" });
useSeoMeta({ title: "Verifying payment", robots: "noindex" });

const route = useRoute();
const auth = useAuthStore();
const api = useApiServices();
const state = ref<"verifying" | "ok" | "pending" | "error">("verifying");
const message = ref("");
const sub = ref<any>(null);
const ctx = reactive({ reference: "", gateway: "" });

const q = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? "") : typeof v === "string" ? v : "");

async function verify() {
  state.value = "verifying";
  let stored: any = {};
  try { stored = JSON.parse(sessionStorage.getItem("ssb.pay") || localStorage.getItem("ssb.pay") || "{}"); } catch {}
  ctx.gateway = q(route.query.gateway) || stored.gateway || "";
  ctx.reference = q(route.query.reference) || q(route.query.trxref) || stored.reference || "";
  if (!ctx.gateway || !ctx.reference) {
    state.value = "error";
    message.value = "We could not find your payment reference. If you were charged, contact support with your receipt.";
    return;
  }
  try {
    const r = await api.billing.verify(ctx.reference.trim(), ctx.gateway.trim());
    message.value = r.message;
    if (r.verified) {
      sub.value = r.subscription ?? null;
      state.value = "ok";
      try { sessionStorage.removeItem("ssb.pay"); localStorage.removeItem("ssb.pay"); } catch {}
      await auth.fetchUser();
      setTimeout(() => navigateTo("/vip/success"), 1200);
    } else {
      // gateway may not have confirmed yet (webhook lag): let the user retry
      state.value = "pending";
    }
  } catch (e: any) {
    state.value = "error";
    message.value = apiMessage(e, "We could not verify this payment. If you were charged, contact support.");
  }
}
onMounted(verify);
</script>

<template>
  <div class="container-page max-w-lg py-16 text-center" aria-live="polite">
    <h1 class="text-2xl font-extrabold">Payment status</h1>
    <div v-if="state === 'verifying'" class="mt-6"><UiSkeleton :lines="2" height="1.25rem" /><p class="mt-3 text-muted">Checking your payment with the gateway…</p></div>
    <div v-else-if="state === 'ok'" class="vip-scope mt-6 rounded-card border p-6"><UiIcon name="circleCheck" :size="36" class="mx-auto text-gold" /><p class="mt-2 text-lg font-extrabold">{{ message || "Payment confirmed" }}</p><p v-if="sub?.status" class="mt-1 flex justify-center"><UiStatusPill kind="membership" :status="sub.status" /></p></div>
    <div v-else class="card card-pad mt-6">
      <UiIcon :name="state === 'pending' ? 'clock' : 'alert'" :size="36" class="mx-auto" :class="state === 'pending' ? 'text-pending' : 'text-lost'" />
      <p class="mt-2 text-lg font-extrabold">{{ state === "pending" ? "Payment not confirmed yet" : "We could not confirm this payment" }}</p>
      <p class="mt-1 text-sm text-muted">{{ message }}</p>
      <div class="mt-4 flex flex-wrap justify-center gap-2"><UiButton @click="verify">Check again</UiButton><UiButton variant="secondary" to="/vip/pricing">Back to plans</UiButton></div>
    </div>
  </div>
</template>
