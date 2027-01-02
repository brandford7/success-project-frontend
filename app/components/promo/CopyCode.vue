<script setup lang="ts">
// Promo code with a copy button. The confirmation is announced politely (live region) and shown for 2 s.
// `bare`: the button only (the caller shows the code itself, e.g. the big code on a booking slip).
// `kind`: a partner promo code (default) or a booking code, for the button label and the announcement.
const props = withDefaults(defineProps<{ code: string; partner: string; kind?: "promo" | "booking"; bare?: boolean }>(), { kind: "promo" });
const what = computed(() => (props.kind === "booking" ? "Booking code" : "Promo code"));
const copied = ref(false);
const msg = ref("");
let t: ReturnType<typeof setTimeout> | undefined;
async function copy() {
  let ok = false;
  try { await navigator.clipboard.writeText(props.code); ok = true; } catch {
    // older browsers / insecure origins: select-and-copy fallback
    try {
      const ta = Object.assign(document.createElement("textarea"), { value: props.code });
      ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove();
    } catch { ok = false; }
  }
  copied.value = ok;
  msg.value = ok ? `${what.value} ${props.code} copied` : `Copy failed. The code is ${props.code}`;
  clearTimeout(t);
  t = setTimeout(() => { copied.value = false; msg.value = ""; }, 2000);
}
onBeforeUnmount(() => clearTimeout(t));
</script>
<template>
  <span class="inline-flex items-center gap-1">
    <code v-if="!bare" class="rounded border border-dashed border-line-strong px-1.5 py-0.5 font-sans text-sm font-semibold tracking-wide text-fg">{{ code }}</code>
    <button type="button" class="inline-flex min-h-tap min-w-tap items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary-soft" :aria-label="`Copy ${partner} ${what.toLowerCase()} ${code}`" @click="copy">
      <UiIcon :name="copied ? 'check' : 'copy'" :size="16" /><span aria-hidden="true">{{ copied ? "Copied" : "Copy" }}</span>
    </button>
    <span class="sr-only" role="status" aria-live="polite">{{ msg }}</span>
  </span>
</template>
