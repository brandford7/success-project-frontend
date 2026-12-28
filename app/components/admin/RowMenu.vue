<script setup lang="ts">
// Compact "More actions" menu for a list row (phones). WAI-ARIA menu button: Enter/Space/ArrowDown open on the first
// item, ArrowUp on the last; arrows, Home and End move; Escape closes and returns focus to the button; Tab, a tap
// outside, scrolling or resizing close it. The menu is teleported to <body> with fixed position, so a list with
// overflow-hidden cannot clip it, and it opens upwards when there is no room below. Every target is at least 44 px.
import type { RowMenuItem } from "~/utils/adminTips";
const props = defineProps<{ items: RowMenuItem[]; label: string }>();
const emit = defineEmits<{ select: [key: string] }>();

const open = ref(false);
const btn = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const pos = ref<{ top?: number; bottom?: number; right: number }>({ right: 0 });
const uid = useId();
const menuId = `rm-${uid}`;

const ITEM_H = 44;
function place() {
  const r = btn.value?.getBoundingClientRect();
  if (!r) return;
  const need = props.items.length * ITEM_H + 12;
  const right = Math.max(8, window.innerWidth - r.right);
  pos.value = window.innerHeight - r.bottom < need && r.top > need ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right };
}
const itemEls = () => Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
async function show(focus: "first" | "last" = "first") {
  place();
  open.value = true;
  await nextTick();
  const els = itemEls();
  (focus === "last" ? els[els.length - 1] : els[0])?.focus();
}
function hide(returnFocus = true) {
  if (!open.value) return;
  open.value = false;
  if (returnFocus) btn.value?.focus();
}
function toggle() { open.value ? hide() : show(); }
function onButtonKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown") { e.preventDefault(); show("first"); }
  else if (e.key === "ArrowUp") { e.preventDefault(); show("last"); }
}
function onMenuKey(e: KeyboardEvent) {
  const els = itemEls();
  const i = els.indexOf(document.activeElement as HTMLElement);
  const go = (n: number) => { e.preventDefault(); els[(n + els.length) % els.length]?.focus(); };
  if (e.key === "ArrowDown") go(i + 1);
  else if (e.key === "ArrowUp") go(i - 1);
  else if (e.key === "Home") go(0);
  else if (e.key === "End") go(els.length - 1);
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
  else if (e.key === "Tab") hide(false);
}
function pick(it: RowMenuItem) {
  hide(!it.to); // a link navigates away; an action (Delete) opens a dialog that returns focus here when it closes
  emit("select", it.key);
}
function onOutside(e: Event) {
  const t = e.target as Node;
  if (menu.value?.contains(t) || btn.value?.contains(t)) return;
  hide(false);
}
const onViewport = () => hide(false);
watch(open, (o) => {
  if (!import.meta.client) return;
  const m = o ? "addEventListener" : "removeEventListener";
  document[m]("pointerdown", onOutside, true);
  window[m]("resize", onViewport);
  window[m]("scroll", onViewport, true);
});
onBeforeUnmount(() => { open.value = false; document.removeEventListener("pointerdown", onOutside, true); window.removeEventListener("resize", onViewport); window.removeEventListener("scroll", onViewport, true); });
defineExpose({ show, hide, open });
</script>

<template>
  <button
    ref="btn" type="button" class="flex min-h-tap min-w-tap items-center justify-center text-muted hover:bg-surface2 hover:text-fg focus-visible:outline-offset-[-3px]"
    :aria-label="label" aria-haspopup="menu" :aria-expanded="open" :aria-controls="open ? menuId : undefined"
    @click="toggle" @keydown="onButtonKey"
  >
    <UiIcon name="ellipsis" :size="20" />
  </button>
  <Teleport to="body">
    <div
      v-if="open" :id="menuId" ref="menu" role="menu" :aria-label="label"
      class="fixed z-50 min-w-[11rem] overflow-hidden rounded-lg border border-line bg-surface py-1 text-sm shadow-card"
      :style="{ top: pos.top != null ? pos.top + 'px' : undefined, bottom: pos.bottom != null ? pos.bottom + 'px' : undefined, right: pos.right + 'px' }"
      @keydown="onMenuKey"
    >
      <template v-for="it in items" :key="it.key">
        <NuxtLink
          v-if="it.to" :to="it.to" role="menuitem" tabindex="-1"
          class="flex min-h-tap items-center gap-3 px-4 font-semibold text-fg hover:bg-surface2 focus:bg-surface2 focus-visible:outline-offset-[-3px]"
          @click="pick(it)"
        ><UiIcon :name="it.icon" :size="16" class="text-muted" />{{ it.label }}</NuxtLink>
        <button
          v-else type="button" role="menuitem" tabindex="-1"
          class="flex min-h-tap w-full items-center gap-3 px-4 text-left font-semibold hover:bg-surface2 focus:bg-surface2 focus-visible:outline-offset-[-3px]"
          :class="it.danger ? 'text-lost' : 'text-fg'"
          @click="pick(it)"
        ><UiIcon :name="it.icon" :size="16" />{{ it.label }}</button>
      </template>
    </div>
  </Teleport>
</template>
