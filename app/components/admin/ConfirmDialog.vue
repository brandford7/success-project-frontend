<script setup lang="ts">
// Confirms a destructive action. `typed` makes the admin type a word (used for delete). `noteLabel` adds a required note.
const props = defineProps<{ open: boolean; title: string; body?: string; confirmLabel?: string; typed?: string; noteLabel?: string; busy?: boolean; danger?: boolean }>();
const emit = defineEmits<{ close: []; confirm: [note: string] }>();
const typedValue = ref("");
const note = ref("");
watch(() => props.open, (o) => { if (o) { typedValue.value = ""; note.value = ""; } });
const ok = computed(() => (!props.typed || typedValue.value.trim() === props.typed) && (!props.noteLabel || note.value.trim().length > 0));
</script>
<template>
  <UiModal :open="open" :title="title" @close="emit('close')">
    <p v-if="body" class="text-sm text-muted">{{ body }}</p>
    <div v-if="noteLabel" class="mt-3"><UiFormField v-model="note" :label="noteLabel" required /></div>
    <div v-if="typed" class="mt-3"><UiFormField v-model="typedValue" :label="`Type ${typed} to confirm`" autocomplete="off" /></div>
    <div class="mt-5 flex justify-end gap-2">
      <UiButton variant="secondary" @click="emit('close')">Cancel</UiButton>
      <UiButton :variant="danger === false ? 'primary' : 'danger'" :disabled="!ok" :loading="busy" @click="emit('confirm', note.trim())">{{ confirmLabel || "Confirm" }}</UiButton>
    </div>
  </UiModal>
</template>
