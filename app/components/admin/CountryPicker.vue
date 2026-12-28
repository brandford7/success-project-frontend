<script setup lang="ts">
import { COUNTRIES, countryName, parseCountries } from "~/utils/promotions";
// Countries a partner may be shown in (ISO codes). Empty = every country. Type a name or a code and press Enter
// (or a comma); suggestions come from a datalist; each chosen country is a removable chip.
const props = defineProps<{ modelValue: string[]; error?: string }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const id = useId();
const text = ref("");
const unknown = ref<string[]>([]);
function add() {
  const v = text.value.replace(/\s*\(([A-Z]{2})\)\s*$/i, ", $1").replace(/^[^,]*, ([A-Z]{2})$/i, "$1"); // "Ghana (GH)" -> GH
  const { codes, unknown: bad } = parseCountries(v);
  unknown.value = bad;
  if (codes.length) emit("update:modelValue", [...new Set([...props.modelValue, ...codes])]);
  if (!bad.length) text.value = "";
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
  else if (e.key === "Backspace" && !text.value && props.modelValue.length) emit("update:modelValue", props.modelValue.slice(0, -1));
}
const remove = (c: string) => emit("update:modelValue", props.modelValue.filter((x) => x !== c));
</script>
<template>
  <fieldset>
    <legend class="label">Countries</legend>
    <p :id="`${id}-hint`" class="-mt-0.5 mb-2 text-xs text-muted">{{ modelValue.length ? "Shown only to visitors from these countries." : "All countries. Add countries to show this partner only where it may be promoted." }}</p>
    <ul v-if="modelValue.length" class="mb-2 flex flex-wrap gap-1.5" aria-label="Chosen countries">
      <li v-for="c in modelValue" :key="c" class="inline-flex items-center gap-1 rounded-md border border-line-strong/50 pl-2 text-sm">
        <span class="font-semibold">{{ c }}</span><span class="text-muted">{{ countryName(c) !== c ? countryName(c) : "" }}</span>
        <button type="button" class="inline-flex min-h-tap min-w-tap items-center justify-center rounded-md hover:bg-surface2" :aria-label="`Remove ${countryName(c)}`" @click="remove(c)"><UiIcon name="x" :size="14" /></button>
      </li>
    </ul>
    <div class="flex gap-2">
      <label :for="id" class="sr-only">Add a country</label>
      <input :id="id" v-model="text" :list="`${id}-list`" class="input input-sm flex-1" placeholder="Ghana or GH" autocomplete="off" :aria-describedby="`${id}-hint${unknown.length || error ? ` ${id}-err` : ''}`" :aria-invalid="unknown.length || error ? 'true' : undefined" @keydown="onKey" @change="text && add()" />
      <button type="button" class="btn btn-secondary btn-sm" @click="add">Add</button>
    </div>
    <datalist :id="`${id}-list`"><option v-for="c in COUNTRIES" :key="c[0]" :value="`${c[1]} (${c[0]})`" /></datalist>
    <p v-if="unknown.length || error" :id="`${id}-err`" class="error-message">{{ unknown.length ? `Not a country code or name: ${unknown.join(", ")}` : error }}</p>
  </fieldset>
</template>
