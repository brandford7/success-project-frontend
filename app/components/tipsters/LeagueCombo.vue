<script setup lang="ts">
// League combobox (WAI-ARIA 1.2 list autocomplete, same keys as AdminComboInput): suggestions from the public league
// list as you type. Enter on a highlighted option picks it; otherwise Enter emits `enter` (the parent may add the text).
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{ modelValue: string; label: string; hint?: string; error?: string; required?: boolean; maxlength?: number }>(), { maxlength: 100 });
const emit = defineEmits<{ "update:modelValue": [string]; select: [string]; enter: [] }>();
const api = useApiServices();
const id = `lg-${useId()}`;
const listId = `${id}-list`;
const open = ref(false);
const options = ref<{ name: string; country: string }[]>([]);
const active = ref(-1);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;
async function load(q: string) {
  const mine = ++seq;
  if (q.trim().length < 2) { options.value = []; open.value = false; return; }
  try {
    const r = await api.leagues.search(q.trim());
    if (mine !== seq) return;
    const seen = new Set<string>();
    options.value = r.filter((l) => { const k = l.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
    active.value = -1;
    open.value = options.value.length > 0 && document.activeElement?.id === id;
  } catch { options.value = []; open.value = false; }
}
function onInput(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  emit("update:modelValue", v);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => load(v), 180);
}
function choose(o: { name: string }) { emit("update:modelValue", o.name); emit("select", o.name); open.value = false; active.value = -1; }
function onKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown") { e.preventDefault(); if (!open.value) { load(props.modelValue); return; } active.value = (active.value + 1) % options.value.length; }
  else if (e.key === "ArrowUp" && open.value) { e.preventDefault(); active.value = (active.value - 1 + options.value.length) % options.value.length; }
  else if (e.key === "Enter") {
    if (open.value && active.value >= 0) { e.preventDefault(); choose(options.value[active.value]); }
    else { emit("enter"); }
  } else if (e.key === "Escape" && open.value) { e.preventDefault(); e.stopPropagation(); open.value = false; }
  else if (e.key === "Tab") open.value = false;
}
function onBlur() { setTimeout(() => (open.value = false), 120); }
onBeforeUnmount(() => { if (timer) clearTimeout(timer); });
const describedBy = computed(() => [props.error ? `${id}-err` : null, props.hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined);
</script>
<template>
  <div class="relative">
    <label :for="id" class="label">{{ label }}<span v-if="required" class="text-lost" aria-hidden="true"> *</span></label>
    <input :id="id" v-bind="$attrs" type="text" role="combobox" autocomplete="off" spellcheck="false" aria-autocomplete="list" :maxlength="maxlength"
      :aria-expanded="open" :aria-controls="listId" :aria-activedescendant="open && active >= 0 ? `${id}-o${active}` : undefined"
      :aria-invalid="error ? 'true' : undefined" :aria-describedby="describedBy" :value="modelValue" class="input" :class="error ? 'input-error' : ''"
      @input="onInput" @keydown="onKey" @blur="onBlur" />
    <ul v-show="open" :id="listId" role="listbox" :aria-label="`${label} suggestions`" class="card absolute left-0 z-40 mt-1 max-h-64 w-full overflow-y-auto p-1 shadow-pop">
      <li v-for="(o, i) in options" :id="`${id}-o${i}`" :key="o.name" role="option" :aria-selected="i === active"
        class="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 text-sm" :class="i === active ? 'bg-primary-soft text-primary' : 'hover:bg-surface2'" @pointerdown.prevent="choose(o)">
        <span class="min-w-0 truncate font-semibold">{{ o.name }}</span><span v-if="o.country" class="shrink-0 text-xs text-muted">{{ o.country }}</span>
      </li>
    </ul>
    <p v-if="hint && !error" :id="`${id}-hint`" class="mt-1 text-sm text-muted">{{ hint }}</p>
    <p v-if="error" :id="`${id}-err`" class="error-message" role="alert">{{ error }}</p>
  </div>
</template>
