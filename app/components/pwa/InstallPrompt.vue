<script setup lang="ts">
// Custom install prompt. Never shown on first visits; shown after a second visit day or the first prediction,
// dismissible and remembered for 30 days. iOS Safari gets "Add to Home Screen" instructions instead.
const pwa = usePwa();
const sheet = ref(false);
async function install() {
  if (pwa.canPrompt.value) await pwa.promptInstall();
  else sheet.value = true;
}
</script>

<template>
  <section v-if="pwa.showInstall.value" aria-label="Install the app" class="fixed inset-x-3 bottom-[4.5rem] z-40 mx-auto flex max-w-xl items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-pop md:bottom-4">
    <UiBrandMark :size="40" />
    <p class="min-w-0 flex-1 text-sm"><strong class="block">Add Success Secrets Bet to your home screen</strong><span class="text-muted">Opens faster and works like an app.</span></p>
    <UiButton size="sm" @click="install">{{ pwa.canPrompt.value ? "Install" : "How" }}</UiButton>
    <button type="button" class="btn btn-ghost btn-sm min-w-tap px-2" aria-label="Not now" @click="pwa.dismissInstall()"><UiIcon name="x" :size="18" /></button>
  </section>

  <UiModal :open="sheet" title="Add to Home Screen" @close="sheet = false">
    <ol class="list-decimal space-y-2 pl-5 text-sm">
      <li>Tap the <strong>Share</strong> button in Safari’s toolbar.</li>
      <li>Scroll and choose <strong>Add to Home Screen</strong>.</li>
      <li>Tap <strong>Add</strong>, then open the app from your home screen.</li>
    </ol>
    <p class="mt-3 text-xs text-muted">Notifications on iPhone and iPad only work from the home-screen app (iOS 16.4 or later).</p>
    <div class="mt-4 flex justify-end gap-2"><UiButton variant="secondary" @click="(sheet = false, pwa.dismissInstall())">Got it</UiButton></div>
  </UiModal>
</template>
