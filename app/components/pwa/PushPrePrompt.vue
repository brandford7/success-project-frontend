<script setup lang="ts">
// Contextual explainer shown only after a meaningful moment (first prediction). The browser permission
// prompt is triggered ONLY by the button below (a user gesture), never on load.
const emit = defineEmits<{ done: [] }>();
const push = usePush();
const pwa = usePwa();
const message = ref("");
async function turnOn() {
  const ok = await push.enable();
  message.value = ok ? "Notifications are on for this device. You can change them in your profile." : push.state.value === "denied" ? "" : push.error.value || "";
  if (ok) emit("done");
}
function later() {
  pwa.dismissPush();
  emit("done");
}
</script>

<template>
  <section class="rounded-lg border border-line bg-surface2 p-4" aria-labelledby="pp-h">
    <h3 id="pp-h" class="flex items-center gap-2 font-bold"><UiIcon name="bell" :size="18" class="text-primary" />Optional reminders</h3>
    <p class="mt-1 text-sm text-muted">Get a heads-up about kickoff times and when your predictions are settled. No picks or odds are ever sent in a notification, and you can turn them off any time.</p>
    <p class="mt-2 text-xs text-muted">Notifications are optional. Predictions are for entertainment; please play responsibly (18+). If gambling is a problem, help is available.</p>
    <p v-if="message" role="status" class="mt-2 text-sm">{{ message }}</p>
    <div class="mt-3 flex gap-2"><UiButton size="sm" :loading="push.busy.value" @click="turnOn">Turn on reminders</UiButton><UiButton size="sm" variant="ghost" @click="later">Not now</UiButton></div>
  </section>
</template>
