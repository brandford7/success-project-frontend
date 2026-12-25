<template>
  <div class="flex min-h-dvh flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-on">Skip to content</a>
    <div class="pitch-bg">
      <div class="mx-auto flex max-w-md items-center justify-between px-4 py-4">
        <NuxtLink to="/" class="flex items-center gap-2 rounded-md font-display text-lg font-extrabold">
          <UiBrandMark :size="36" />
          Success Secrets Bet
        </NuxtLink>
        <span class="badge-18" title="18+ only">18+</span>
      </div>
    </div>
    <div class="mx-auto w-full max-w-md flex-1 px-4 py-8">
      <main id="main" tabindex="-1" class="card card-pad sm:p-8"><slot /></main>
      <p class="mt-6 text-center text-sm text-muted">18+ only. Tips are opinions and can lose. Play responsibly. <NuxtLink to="/terms" class="underline">Terms</NuxtLink>, <NuxtLink to="/privacy" class="underline">Privacy</NuxtLink></p>
    </div>
  </div>
</template>
