<script setup lang="ts">
// Landing-page header: visible breadcrumb trail (the same items as the page's BreadcrumbList JSON-LD), one h1, a lead.
defineProps<{ title: string; lead?: string; crumbs: { name: string; to?: string }[] }>();
</script>
<template>
  <section class="pitch-bg" aria-label="Page header">
    <div class="container-page py-5">
      <nav aria-label="Breadcrumb">
        <ol class="hero-muted flex flex-wrap items-center gap-x-1 text-sm">
          <li v-for="(c, i) in crumbs" :key="c.name" class="flex items-center gap-1">
            <UiIcon v-if="i" name="chevronRight" :size="14" aria-hidden="true" />
            <NuxtLink v-if="c.to" :to="c.to" class="inline-flex min-h-[32px] items-center rounded underline-offset-2 hover:underline">{{ c.name }}</NuxtLink>
            <span v-else aria-current="page" class="inline-flex min-h-[32px] items-center">{{ c.name }}</span>
          </li>
        </ol>
      </nav>
      <h1 class="mt-1 text-3xl font-extrabold sm:text-4xl">{{ title }}</h1>
      <p v-if="lead" class="hero-muted mt-1 max-w-2xl">{{ lead }}</p>
    </div>
  </section>
</template>
