<script setup lang="ts">
// The user's brand logo, unaltered, resized only. AVIF/WebP at 1x/2x/3x, explicit dimensions (no layout shift).
withDefaults(defineProps<{ size?: number }>(), { size: 32 });
</script>
<template>
  <picture>
    <source type="image/avif" srcset="/brand/logo-40.avif 1x, /brand/logo-80.avif 2x, /brand/logo-120.avif 3x" />
    <img src="/brand/logo-40.webp" srcset="/brand/logo-40.webp 1x, /brand/logo-80.webp 2x, /brand/logo-120.webp 3x" :width="size" :height="size" alt="" decoding="async" class="shrink-0 rounded-lg bg-surface2 object-cover" :style="{ width: size + 'px', height: size + 'px' }" />
  </picture>
</template>
