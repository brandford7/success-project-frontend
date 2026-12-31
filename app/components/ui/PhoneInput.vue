<script setup lang="ts">
// International phone field: country-code picker plus the number. A typed "+<code>..." number wins over the picker
// (utils/phone buildE164). Used by the sign-up form and the profile's "Add phone".
const props = withDefaults(defineProps<{ label?: string; error?: string | null; required?: boolean; preselect?: boolean }>(), { label: "Phone number", preselect: true });
const dial = defineModel<string>("dial", { default: "+233" });
const number = defineModel<string>({ default: "" });
const id = useId();
// pre-select the country from this device's time zone after mount (the visitor can change it)
onMounted(() => { if (props.preselect) dial.value = dialForTimeZone(browserTimeZone(), dial.value); });
const typedFull = computed(() => /^\s*(\+|00)/.test(number.value));
</script>

<template>
  <div>
    <label :for="id" class="label">{{ label }}<span v-if="required" class="text-lost" aria-hidden="true"> *</span></label>
    <div class="flex items-stretch overflow-hidden rounded-lg border border-line-strong bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40" :class="error ? 'border-lost' : ''">
      <label :for="`${id}-cc`" class="sr-only">Country code</label>
      <select :id="`${id}-cc`" v-model="dial" class="min-h-tap max-w-[7.5rem] border-r border-line bg-surface2 pl-2 pr-1 font-semibold tabular-nums text-fg focus:outline-none disabled:text-muted" autocomplete="tel-country-code" :disabled="typedFull" :title="typedFull ? 'Using the country code you typed' : undefined">
        <option v-for="c in DIAL_CODES" :key="c.iso" :value="c.dial">{{ c.dial }} {{ c.name }}</option>
      </select>
      <input :id="id" v-model="number" type="tel" inputmode="tel" autocomplete="tel-national" class="min-h-tap w-full min-w-0 bg-transparent px-3 text-base text-fg focus:outline-none" :aria-invalid="error ? 'true' : undefined" :aria-describedby="error ? `${id}-hint ${id}-err` : `${id}-hint`" :required="required" />
    </div>
    <p :id="`${id}-hint`" class="mt-1 text-xs text-muted">Choose your country code, then your number. You can also type the full number with its code, such as +91 98765 43210.</p>
    <p v-if="error" :id="`${id}-err`" class="error-message" role="alert">{{ error }}</p>
  </div>
</template>
