<script setup lang="ts">
import { logoBox, type PromoItem } from "~/utils/promotions";
// The partner's uploaded logo (served by the API) followed by its name as text: a wordmark alone at 24 px is not
// readable enough. The logo is sized by height, width from its intrinsic ratio (capped at maxWidth, contained), with
// explicit width and height so the line never moves when the image arrives. The name carries the accessible text,
// so the image is decorative. No logo uploaded: the name alone, in the same line height.
// `decorative` hides the name from assistive tech too (the parent link already has an aria-label).
const props = withDefaults(defineProps<{ item: Pick<PromoItem, "name" | "logoUrl" | "logoWidth" | "logoHeight">; height?: number; maxWidth?: number; eager?: boolean; decorative?: boolean; nameClass?: string }>(), { height: 24, maxWidth: 120 });
const src = usePromoLogoSrc(() => props.item);
const box = computed(() => logoBox(props.item, props.height, props.maxWidth));
</script>
<template>
  <span class="inline-flex min-w-0 items-center gap-2" :style="{ minHeight: box.height + 'px' }">
    <img
      v-if="src" :src="src" :width="box.width" :height="box.height" alt=""
      :loading="eager ? 'eager' : 'lazy'" decoding="async" class="block max-w-none shrink-0 object-contain" :style="{ width: box.width + 'px', height: box.height + 'px' }"
    />
    <span class="min-w-0 break-words font-semibold text-fg" :class="nameClass" :aria-hidden="decorative || undefined">{{ item.name }}</span>
  </span>
</template>
