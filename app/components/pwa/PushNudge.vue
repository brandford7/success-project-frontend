<script setup lang="ts">
// Signed in, this device has not turned notifications on: in the installed app, and in browser tabs with Web Push
// from the second visit day (rules: shouldShowPushNudge).
// Never prompts by itself: the browser permission prompt appears only after a tap on "Turn on" (same user gesture,
// which iOS requires). "Not now" hides it for 14 days.
import { toast } from "@hoppscotch/vue-sonner";

const push = usePush();
const pwa = usePwa();
const consent = useConsent();
// never stacked on top of the cookie banner (same spot on screen): wait until that choice is made
const visible = computed(() => push.showNudge.value && consent.decided.value && consent.state.value !== null);
onMounted(() => push.refresh());

async function turnOn() {
  const ok = await push.enable(); // first statement of the tap handler: no await before the permission request
  if (ok) toast.success("Notifications are on. You can choose what you get in your profile.");
  else if (push.state.value === "denied") pwa.dismissPush();
}
</script>

<template>
  <section v-if="visible" aria-labelledby="pn-h" class="fixed inset-x-3 bottom-[4.5rem] z-40 mx-auto max-w-xl rounded-card border border-line bg-surface p-3 shadow-pop md:bottom-4">
    <div class="flex items-start gap-3">
      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><UiIcon name="bell" :size="20" /></span>
      <div class="min-w-0 flex-1">
        <h2 id="pn-h" class="text-sm font-bold">Get told when new tips are up</h2>
        <p class="text-sm text-muted">Notifications are off on this device. New-tip alerts are grouped, capped at 2 a day and held during your quiet hours. <NuxtLink to="/profile#notifications" class="font-semibold text-primary underline">Choose what you get</NuxtLink></p>
        <p v-if="push.error.value" role="alert" class="error-message">{{ push.error.value }}</p>
        <div class="mt-2 flex gap-2">
          <UiButton size="sm" :loading="push.busy.value" @click="turnOn">Turn on notifications</UiButton>
          <UiButton size="sm" variant="ghost" @click="pwa.dismissPush()">Not now</UiButton>
        </div>
      </div>
    </div>
  </section>
</template>
