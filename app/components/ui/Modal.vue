<script setup lang="ts">
// Accessible modal / bottom sheet: role=dialog, aria-modal, focus moved in on open (also when mounted already open),
// Tab trapped, Escape closes, focus returns to the trigger on close or unmount (composables/useFocusTrap).
const props = defineProps<{ open: boolean; title: string }>();
const emit = defineEmits<{ close: [] }>();
const panel = ref<HTMLElement | null>(null);
const titleId = useId();
const trap = useFocusTrap(panel, { onEscape: () => emit("close") });
onMounted(() => { if (props.open) trap.activate(); });
watch(() => props.open, (o) => (o ? trap.activate() : trap.deactivate()));
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-50 flex items-end justify-center bg-scrim/60 p-0 sm:items-center sm:p-4" @click.self="emit('close')">
      <div ref="panel" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1" class="card max-h-[90dvh] w-full max-w-lg animate-pop overflow-y-auto rounded-b-none rounded-t-2xl p-5 focus:outline-none sm:rounded-card">
        <div class="mx-auto -mt-2 mb-3 h-1 w-9 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div class="mb-4 flex items-start justify-between gap-4">
          <h2 :id="titleId" class="text-xl font-extrabold">{{ title }}</h2>
          <button type="button" class="btn btn-ghost -mr-2 -mt-2 min-w-tap" aria-label="Close dialog" @click="emit('close')"><UiIcon name="x" /></button>
        </div>
        <slot />
      </div>
    </div>
  </Teleport>
</template>
