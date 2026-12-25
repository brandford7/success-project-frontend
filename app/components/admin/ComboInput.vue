<script setup lang="ts">
import type { Suggestion } from "~/composables/useAdminPosting";
// Combobox (WAI-ARIA 1.2, list autocomplete): suggestions from our own history as you type. ArrowDown/ArrowUp move,
// Enter picks the highlighted option (otherwise Enter is left to the form or grid), Escape closes, Tab keeps the text.
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{
  modelValue: string; type: "team" | "league" | "pick"; label: string; hideLabel?: boolean; placeholder?: string;
  invalid?: boolean; describedby?: string; compact?: boolean; inputId?: string;
}>(), { placeholder: "" });
const emit = defineEmits<{ "update:modelValue": [string]; select: [Suggestion] }>();
const { suggest } = useAdminPosting();
const autoId = useId();
const id = computed(() => props.inputId || `cb-${autoId}`);
const listId = computed(() => `${id.value}-list`);
const open = ref(false);
const options = ref<Suggestion[]>([]);
const active = ref(-1);
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

async function load(q: string) {
  const mine = ++seq;
  try {
    const r = await suggest(props.type, q);
    if (mine !== seq) return; // a newer keystroke won
    options.value = r.filter((o) => o.value.toLowerCase() !== q.trim().toLowerCase() || r.length > 1);
    active.value = -1;
    open.value = options.value.length > 0 && document.activeElement?.id === id.value;
  } catch { options.value = []; open.value = false; }
}
function onInput(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  emit("update:modelValue", v);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => load(v), 180);
}
function choose(o: Suggestion) {
  emit("update:modelValue", o.value);
  emit("select", o);
  open.value = false;
  active.value = -1;
}
function onKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (!open.value) { load(props.modelValue); return; }
    active.value = (active.value + 1) % options.value.length;
  } else if (e.key === "ArrowUp" && open.value) {
    e.preventDefault();
    active.value = (active.value - 1 + options.value.length) % options.value.length;
  } else if (e.key === "Enter" && open.value && active.value >= 0) {
    e.preventDefault();
    e.stopPropagation();
    choose(options.value[active.value]);
  } else if (e.key === "Escape" && open.value) {
    e.preventDefault();
    e.stopPropagation();
    open.value = false;
  } else if (e.key === "Tab") open.value = false;
}
function onBlur() { setTimeout(() => (open.value = false), 120); }
onBeforeUnmount(() => { if (timer) clearTimeout(timer); });
const optId = (i: number) => `${id.value}-o${i}`;
const meta = (o: Suggestion) => [o.league, o.category].filter(Boolean).join(" · ");
</script>

<template>
  <div class="relative">
    <label :for="id" :class="hideLabel ? 'sr-only' : 'label'">{{ label }}</label>
    <input
      :id="id" v-bind="$attrs" type="text" role="combobox" autocomplete="off" spellcheck="false" aria-autocomplete="list"
      :aria-expanded="open" :aria-controls="listId" :aria-activedescendant="open && active >= 0 ? optId(active) : undefined"
      :aria-invalid="invalid || undefined" :aria-describedby="describedby" :value="modelValue" :placeholder="placeholder"
      class="input" :class="[compact ? 'input-sm' : '', invalid ? 'input-error' : '']"
      @input="onInput" @keydown="onKey" @focus="modelValue && load(modelValue)" @blur="onBlur"
    />
    <ul v-show="open" :id="listId" role="listbox" :aria-label="`${label} suggestions`" class="card absolute left-0 z-40 mt-1 max-h-64 w-full min-w-[14rem] overflow-y-auto p-1 shadow-pop">
      <li
        v-for="(o, i) in options" :id="optId(i)" :key="o.value + i" role="option" :aria-selected="i === active"
        class="flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 text-sm" :class="i === active ? 'bg-primary-soft text-primary' : 'hover:bg-surface2'"
        @pointerdown.prevent="choose(o)"
      >
        <span class="min-w-0 truncate font-semibold">{{ o.value }}</span>
        <span v-if="meta(o)" class="shrink-0 text-xs text-muted">{{ meta(o) }}</span>
      </li>
    </ul>
  </div>
</template>
