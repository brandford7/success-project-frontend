<script setup lang="ts">
import { detectIos } from "~/utils/pwaRules";
import { toast } from "@hoppscotch/vue-sonner";
import type { NotificationPreferences, PushDevice } from "~/types/notifications";

const api = useApiServices();
const push = usePush();
const prefs = ref<NotificationPreferences | null>(null);
const devices = ref<PushDevice[]>([]);
const saving = ref(false);
const testMsg = ref("");
const testing = ref(false);

const toggles: { key: keyof NotificationPreferences; label: string; hint: string }[] = [
  { key: "kickoffReminders", label: "Kickoff reminders", hint: "About an hour before a match you predicted" },
  { key: "predictionSettled", label: "Prediction results", hint: "XP and streak after a match is settled" },
  { key: "streakAtRisk", label: "Streak reminders", hint: "A reminder to check in on days you have not yet" },
  { key: "vipExpiry", label: "Membership expiry", hint: "When your VIP plan is about to end or has ended" },
  { key: "newFreeTips", label: "New free tips", hint: "When new free tips are posted. Grouped, at most 2 a day" },
  { key: "newVipTips", label: "New VIP tips", hint: "VIP members only. Match names only, never the pick. At most 2 a day" },
];
const hours = Array.from({ length: 24 }, (_, h) => h);
const fmtHour = (h: number) => `${String(h).padStart(2, "0")}:00`;

async function load() {
  try { prefs.value = await api.notifications.preferences(); } catch {}
  try { devices.value = await api.notifications.devices(); } catch {}
}
onMounted(async () => {
  await push.refresh();
  if (push.state.value !== "unsupported" && push.state.value !== "server-disabled") load();
});

async function save(patch: Partial<NotificationPreferences>) {
  if (!prefs.value) return;
  const before = { ...prefs.value };
  Object.assign(prefs.value, patch); // optimistic
  saving.value = true;
  try { prefs.value = await api.notifications.putPreferences(patch); }
  catch (e) { prefs.value = before; toast.error(apiMessage(e, "Could not save")); }
  finally { saving.value = false; }
}
async function toggleDevice() {
  if (push.state.value === "subscribed") { if (await push.disable()) { toast.success("Notifications turned off on this device"); load(); } }
  else if (await push.enable()) { toast.success("Notifications turned on"); load(); }
}
async function test() {
  testing.value = true;
  const r = await push.sendTest();
  testMsg.value = r.message;
  testing.value = false;
}
// switches show the saved choices only once this device can receive notifications; until then they are off and disabled
const on = computed(() => push.state.value === "subscribed");
const auth = useAuthStore();
const visibleToggles = computed(() => toggles.filter((t) => t.key !== "newVipTips" || auth.hasActiveVip || auth.isAdmin));
const pwa = usePwa();
const isIosDevice = computed(() => import.meta.client && detectIos(navigator.userAgent, navigator.maxTouchPoints, navigator.platform));
const tzLabel = computed(() => (prefs.value && ["UTC", "Etc/UTC", "GMT", "Africa/Accra"].includes(prefs.value.timezone) ? "GMT" : prefs.value?.timezone));
const detectTz = () => save({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
</script>

<template>
  <section v-if="push.state.value !== 'unsupported' && push.state.value !== 'server-disabled'" aria-labelledby="notif-h">
    <h2 id="notif-h" class="text-xl">Notifications</h2>
    <p class="mt-1 text-sm text-muted">Optional. Nothing is sent until you turn notifications on for this device. Once on, every type below is on by default and nothing arrives during your quiet hours. Predictions are for entertainment; please play responsibly (18+). If gambling is a problem, help is available.</p>

    <div v-if="push.state.value === 'ios-install'" class="mt-3 rounded-lg bg-info-soft p-3 text-sm text-info" role="note">
      <p class="font-semibold">On iPhone and iPad, notifications only work in the home-screen app (iOS 16.4 or later).</p>
      <ol class="mt-1 list-decimal space-y-0.5 pl-5">
        <li>In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li>
        <li>Open the app from the new icon on your home screen (not from Safari).</li>
        <li>Sign in there (the home-screen app keeps its own sign-in), then come back here and tap <strong>Turn on</strong>.</li>
      </ol>
    </div>
    <div v-else-if="push.state.value === 'ios-update'" class="mt-3 rounded-lg bg-info-soft p-3 text-sm text-info" role="note">
      Notifications need iOS or iPadOS 16.4 or later. Update in Settings, General, Software Update, then open the app from your home screen again.
    </div>
    <div v-else-if="push.state.value === 'denied'" class="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning" role="note">
      <template v-if="isIosDevice">Notifications are blocked for this app. Open the iPhone <strong>Settings</strong> app, tap <strong>Notifications</strong>, choose <strong>Success Secrets Bet</strong> and turn on Allow Notifications. Then reopen the app.</template>
      <template v-else-if="pwa.standalone.value">Notifications are blocked for this app. Long-press the app icon, tap <strong>App info</strong>, then <strong>Notifications</strong>, and allow them. Then reopen the app.</template>
      <template v-else>Notifications are blocked for this site. To turn them on, open your browser's site settings (the lock or tune icon next to the address), set Notifications to Allow, then reload this page.</template>
    </div>
    <template v-else>
      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3">
        <div><p class="font-semibold">This device</p><p class="text-sm text-muted">{{ push.state.value === "subscribed" ? "Notifications are on" : "Notifications are off" }}</p></div>
        <UiButton :variant="push.state.value === 'subscribed' ? 'secondary' : 'primary'" size="sm" :loading="push.busy.value" @click="toggleDevice">{{ push.state.value === "subscribed" ? "Turn off" : "Turn on" }}</UiButton>
      </div>
      <p v-if="push.error.value" role="alert" class="error-message">{{ push.error.value }}</p>

      <template v-if="prefs">
        <fieldset class="mt-5"><legend class="label">Notify me about</legend>
          <p v-if="!on" class="-mt-0.5 mb-1 text-xs text-muted">Turn on notifications for this device to change these.</p>
          <ul class="divide-y divide-line">
            <li v-for="t in visibleToggles" :key="t.key" class="flex items-center justify-between gap-3 py-2" :class="on ? '' : 'opacity-50'">
              <label :for="`n-${t.key}`" class="min-w-0 flex-1"><span class="block font-medium">{{ t.label }}</span><span class="text-xs text-muted">{{ t.hint }}</span></label>
              <input :id="`n-${t.key}`" type="checkbox" role="switch" class="switch" :checked="on && (prefs[t.key] as boolean)" :disabled="saving || !on" :aria-disabled="!on || undefined" @change="save({ [t.key]: ($event.target as HTMLInputElement).checked })" />
            </li>
          </ul>
        </fieldset>

        <fieldset class="mt-5"><legend class="label">Quiet hours</legend>
          <p class="mb-1 text-xs text-muted">Notifications that fall inside these hours are held until they end.</p>
          <label class="flex min-h-tap items-center gap-3 text-sm"><input type="checkbox" role="switch" class="switch" :checked="prefs.quietHoursEnabled" @change="save({ quietHoursEnabled: ($event.target as HTMLInputElement).checked })" />No notifications during quiet hours</label>
          <div v-if="prefs.quietHoursEnabled" class="mt-2 grid grid-cols-2 gap-3">
            <div><label for="qs" class="label">From</label><select id="qs" class="input" :value="prefs.quietHoursStart" @change="save({ quietHoursStart: Number(($event.target as HTMLSelectElement).value) })"><option v-for="h in hours" :key="h" :value="h">{{ fmtHour(h) }}</option></select></div>
            <div><label for="qe" class="label">Until</label><select id="qe" class="input" :value="prefs.quietHoursEnd" @change="save({ quietHoursEnd: Number(($event.target as HTMLSelectElement).value) })"><option v-for="h in hours" :key="h" :value="h">{{ fmtHour(h) }}</option></select></div>
          </div>
          <p class="mt-2 text-sm text-muted">Time zone: <strong class="text-fg">{{ tzLabel }}</strong> <button type="button" class="ml-1 font-semibold text-primary underline" @click="detectTz">Use this device’s time zone</button></p>
        </fieldset>
      </template>

      <div class="mt-5">
        <h3 class="label">Your devices</h3>
        <p v-if="!devices.length" class="text-sm text-muted">No devices registered.</p>
        <ul v-else class="divide-y divide-line text-sm">
          <li v-for="d in devices" :key="d.id" class="flex items-center gap-3 py-2">
            <UiIcon :name="/Android|iOS|iPhone|iPad/i.test(d.deviceLabel || '') ? 'smartphone' : 'monitor'" :size="18" class="text-muted" />
            <span class="min-w-0 flex-1">
              <span class="block font-medium">{{ d.deviceLabel || "Other app or browser" }}</span>
              <span class="block text-xs text-muted">Added {{ formatDate(d.createdAt) }}</span>
              <span v-if="d.lastSuccessAt" class="block text-xs text-muted">Last delivery {{ formatDate(d.lastSuccessAt) }}</span>
            </span>
          </li>
        </ul>
        <p class="mt-2 text-xs text-muted">Up to 5 devices are kept. To remove a device, sign in on it and use “Turn off”, or sign out there.</p>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-3">
        <UiButton variant="secondary" size="sm" :loading="testing" :disabled="push.state.value !== 'subscribed'" @click="test"><UiIcon name="send" :size="16" />Send test notification</UiButton>
        <span v-if="testMsg" role="status" class="text-sm text-muted">{{ testMsg }}</span>
      </div>
    </template>
  </section>
</template>
