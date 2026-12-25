<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "danger" | "gold";
    size?: "sm" | "md" | "lg";
    loading?: boolean;
    disabled?: boolean;
    to?: string;
    type?: "button" | "submit";
    block?: boolean;
  }>(),
  { variant: "primary", size: "md", type: "button" },
);
// static maps (full class names) so Tailwind can see them: dynamic `btn-${x}` strings get purged
const VARIANT = { primary: "btn-primary", secondary: "btn-secondary", ghost: "btn-ghost", danger: "btn-danger", gold: "btn-gold" } as const;
const SIZE = { sm: "btn-sm", md: "", lg: "btn-lg" } as const;
const cls = computed(() => [
  "btn",
  VARIANT[props.variant],
  SIZE[props.size],
  props.block ? "w-full" : "",
]);
</script>

<template>
  <NuxtLink v-if="to && !disabled" :to="to" :class="cls"><slot /></NuxtLink>
  <button v-else :type="type" :class="cls" :disabled="disabled || loading" :aria-busy="loading || undefined">
    <UiIcon v-if="loading" name="loader" :size="16" class="animate-spin" />
    <slot />
  </button>
</template>
