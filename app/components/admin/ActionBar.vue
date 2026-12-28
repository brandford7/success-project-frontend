<script setup lang="ts">
// Fixed bottom action bar for admin pages (save, publish, settle). It also renders an in-flow spacer as tall as the
// bar (measured, so it stays right when the bar wraps to two lines on a phone or grows with the safe area), so the
// last thing on the page (a preview, the last row) can always be scrolled clear of the bar.
const bar = ref<HTMLElement | null>(null);
const height = ref(0);
let ro: ResizeObserver | null = null;
onMounted(() => {
  const measure = () => { if (bar.value) height.value = Math.ceil(bar.value.getBoundingClientRect().height); };
  measure();
  if (typeof ResizeObserver !== "undefined" && bar.value) { ro = new ResizeObserver(measure); ro.observe(bar.value); }
});
onBeforeUnmount(() => ro?.disconnect());
// before the first measure (SSR, first paint) reserve a typical two-line phone bar
const GAP = 24; // breathing room between the end of the content and the top of the bar
const spacer = computed(() => (height.value ? `${height.value + GAP}px` : "8.5rem"));
</script>
<template>
  <div aria-hidden="true" data-action-bar-spacer class="shrink-0" :style="{ height: spacer }" />
  <div ref="bar" class="action-bar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:left-52">
    <div class="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
      <slot />
    </div>
  </div>
</template>
