<script setup lang="ts">
// Password input with show/hide toggle and optional strength meter. Rules mirror backend (8-72, upper+lower+digit/symbol).
const props = defineProps<{ modelValue: string; label: string; error?: string | null; autocomplete?: string; strength?: boolean; hint?: string; required?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [string]; blur: [] }>();
const id = useId();
const show = ref(false);
const score = computed(() => {
  const v = props.modelValue || "";
  let s = 0;
  if (v.length >= 8) s++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) s++;
  if (/\d|[^A-Za-z0-9]/.test(v)) s++;
  if (v.length >= 12) s++;
  return s;
});
const labels = ["Too weak", "Weak", "Fair", "Good", "Strong"];
const colors = ["bg-lost", "bg-lost", "bg-gold", "bg-primary", "bg-primary"];
const describedBy = computed(() => [props.error ? `${id}-err` : null, props.strength ? `${id}-str` : null].filter(Boolean).join(" ") || undefined);
</script>

<template>
  <div>
    <label :for="id" class="label">{{ label }}<span v-if="required" class="text-lost" aria-hidden="true"> *</span></label>
    <div class="relative">
      <input :id="id" :type="show ? 'text' : 'password'" :value="modelValue" :autocomplete="autocomplete" class="input pr-12" :class="{ 'input-error': error }" :aria-invalid="error ? 'true' : undefined" :aria-describedby="describedBy" @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)" @blur="emit('blur')" />
      <button type="button" class="absolute right-0 top-0 grid h-full min-w-tap place-items-center text-muted" :aria-label="show ? 'Hide password' : 'Show password'" :aria-pressed="show" @click="show = !show"><UiIcon :name="show ? 'x' : 'eye'" :size="18" /></button>
    </div>
    <div v-if="strength && modelValue" :id="`${id}-str`" class="mt-2" aria-live="polite">
      <div class="flex gap-1" aria-hidden="true"><span v-for="i in 4" :key="i" class="h-1.5 flex-1 rounded-full" :class="i <= score ? colors[score] : 'bg-surface2'" /></div>
      <p class="mt-1 text-xs text-muted">Strength: {{ labels[score] }}</p>
    </div>
    <p v-if="hint && !error" class="mt-1 text-sm text-muted">{{ hint }}</p>
    <p v-if="error" :id="`${id}-err`" class="error-message" role="alert">{{ error }}</p>
  </div>
</template>
