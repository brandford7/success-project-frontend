<script setup lang="ts">
// Accessible field: label bound to input, error + hint linked with aria-describedby.
const props = withDefaults(
  defineProps<{
    modelValue?: string | number;
    label: string;
    type?: string;
    error?: string | null;
    hint?: string;
    autocomplete?: string;
    inputmode?: "text" | "email" | "tel" | "numeric" | "decimal" | "search" | "url";
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    name?: string;
  }>(),
  { type: "text" },
);
const emit = defineEmits<{ "update:modelValue": [string]; blur: [] }>();
const id = useId();
const describedBy = computed(() => [props.error ? `${id}-err` : null, props.hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined);
</script>

<template>
  <div>
    <label :for="id" class="label">{{ label }}<span v-if="required" class="text-lost" aria-hidden="true"> *</span></label>
    <input
      :id="id" :name="name" :type="type" :value="modelValue" :autocomplete="autocomplete" :inputmode="inputmode"
      :placeholder="placeholder" :required="required" :disabled="disabled" :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy" class="input" :class="{ 'input-error': error }"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" @blur="emit('blur')"
    />
    <p v-if="hint && !error" :id="`${id}-hint`" class="mt-1 text-sm text-muted">{{ hint }}</p>
    <p v-if="error" :id="`${id}-err`" class="error-message" role="alert">{{ error }}</p>
  </div>
</template>
