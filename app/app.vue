<script setup lang="ts">
import { defineAsyncComponent } from "vue";
// Toaster is non-critical UI: client-only and code-split.
const Toaster = defineAsyncComponent(() => import("@hoppscotch/vue-sonner").then((m) => m.Toaster));
// the toast library is not needed for first paint/interaction: load it shortly after the app is ready
const toasterReady = ref(false);
onNuxtReady(() => setTimeout(() => (toasterReady.value = true), 1200));
const route = useRoute();
const config = useRuntimeConfig();

useHead({
  titleTemplate: (t) => (t && !t.startsWith("Success Secrets") ? `${t} | Success Secrets Bet` : t || "Success Secrets Bet"),
  link: [{ rel: "canonical", href: () => `${config.public.siteUrl}${route.path}` }],
  // Organization on every page (logo and brand name in results; the alternate names cover the domain spelling)
  script: [{ key: "ld-org", type: "application/ld+json", innerHTML: ldJson(organizationLd(String(config.public.siteUrl), SOCIAL_LINKS)) }],
});
useSeoMeta({
  ogSiteName: "Success Secrets Bet",
  ogType: "website",
  ogImage: () => `${config.public.siteUrl}/og-image.jpg`,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  ogImageAlt: "Success Secrets Bet logo and wordmark",
  twitterCard: "summary_large_image",
  twitterImage: () => `${config.public.siteUrl}/og-image.jpg`,
});
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <Toaster v-if="toasterReady" position="top-center" rich-colors close-button />
</template>
