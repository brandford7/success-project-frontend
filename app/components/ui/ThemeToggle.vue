<script setup lang="ts">
// Theme menu: Light, Dark or System (follows the device; the default). Stored in localStorage "theme" ("light" /
// "dark"; no value = system). The inline script in nuxt.config applies it before first paint, so there is no flash.
type Mode = "light" | "dark" | "system";
const MODES: { v: Mode; label: string; icon: string }[] = [
  { v: "light", label: "Light", icon: "sun" },
  { v: "dark", label: "Dark", icon: "moon" },
  { v: "system", label: "System", icon: "monitorSmartphone" },
];
const mode = ref<Mode>("system");
const isDark = ref(false);
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const btn = ref<HTMLButtonElement | null>(null);
const items = ref<HTMLElement[]>([]);
const menuId = useId();
let mq: MediaQueryList | null = null;

function apply() {
  isDark.value = mode.value === "dark" || (mode.value === "system" && !!mq?.matches);
  document.documentElement.classList.toggle("dark", isDark.value);
}
function choose(m: Mode) {
  mode.value = m;
  try { m === "system" ? localStorage.removeItem("theme") : localStorage.setItem("theme", m); } catch {}
  apply();
  close();
}
function close(focus = true) { open.value = false; if (focus) btn.value?.focus(); }
async function toggle() {
  open.value = !open.value;
  if (open.value) { await nextTick(); items.value[MODES.findIndex((x) => x.v === mode.value)]?.focus(); }
}
function onMenuKey(e: KeyboardEvent) {
  const i = items.value.indexOf(document.activeElement as HTMLElement);
  const n = MODES.length;
  const j = e.key === "ArrowDown" ? (i + 1) % n : e.key === "ArrowUp" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
  if (j >= 0) { e.preventDefault(); items.value[j]?.focus(); }
  else if (e.key === "Escape") { e.preventDefault(); close(); }
  else if (e.key === "Tab") close(false);
}
function onDocDown(e: PointerEvent) { if (open.value && root.value && !root.value.contains(e.target as Node)) close(false); }
onMounted(() => {
  try { const t = localStorage.getItem("theme"); mode.value = t === "light" || t === "dark" ? t : "system"; } catch {}
  mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener?.("change", () => { if (mode.value === "system") apply(); });
  isDark.value = document.documentElement.classList.contains("dark");
  document.addEventListener("pointerdown", onDocDown);
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocDown));
const current = computed(() => MODES.find((m) => m.v === mode.value)!);
</script>
<template>
  <div ref="root" class="relative">
    <button ref="btn" type="button" class="btn btn-ghost min-w-tap px-2" aria-haspopup="menu" :aria-expanded="open" :aria-controls="menuId" :aria-label="`Theme: ${current.label}`" @click="toggle">
      <ClientOnly><UiIcon :name="isDark ? 'moon' : 'sun'" /><template #fallback><UiIcon name="sun" /></template></ClientOnly>
    </button>
    <ul v-if="open" :id="menuId" role="menu" aria-label="Theme" class="card absolute right-0 top-full z-50 mt-1 w-40 p-1 shadow-pop" @keydown="onMenuKey">
      <li v-for="m in MODES" :key="m.v" role="none">
        <button ref="items" type="button" role="menuitemradio" :aria-checked="mode === m.v" tabindex="-1" class="flex min-h-tap w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm font-semibold text-fg hover:bg-surface2 focus:bg-surface2 focus:outline-none" @click="choose(m.v)">
          <UiIcon :name="m.icon" :size="16" class="text-muted" /><span class="flex-1">{{ m.label }}</span><UiIcon v-if="mode === m.v" name="check" :size="16" class="text-primary" />
        </button>
      </li>
    </ul>
  </div>
</template>
