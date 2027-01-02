<script setup lang="ts">
// Admin shell: its own top bar, a left sidebar on large screens and a scrolling tab strip on small ones.
// Same tokens as the app (light and dark), no public footer or bottom nav.
const route = useRoute();
const auth = useAuthStore();
const nav = [
  { to: "/admin", label: "Overview", icon: "layout", exact: true },
  { to: "/admin/tips", label: "Tips", icon: "list", exact: false, not: "/admin/tips/pending" },
  { to: "/admin/tips/pending", label: "Settle", icon: "listChecks", exact: true },
  { to: "/admin/approvals", label: "VIP approvals", icon: "shieldCheck", exact: true },
  { to: "/admin/users", label: "Users", icon: "users", exact: false },
  { to: "/admin/subscriptions", label: "Subscriptions", icon: "crown", exact: false },
  { to: "/admin/tipsters", label: "Tipsters", icon: "userCheck", exact: false },
  { to: "/admin/pricing", label: "VIP prices", icon: "banknote", exact: false },
  { to: "/admin/promotions", label: "Promotions", icon: "megaphone", exact: false },
  { to: "/admin/vip-management", label: "VIP (legacy)", icon: "history", exact: false },
];
// whole path segments only: /admin/tipsters must not light up "Tips" (/admin/tips)
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
const active = (n: (typeof nav)[number]) => (n.exact ? route.path === n.to : under(route.path, n.to) && (!n.not || !under(route.path, n.not)));
const env = import.meta.dev ? "Development" : null;
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-on">Skip to content</a>
    <header class="sticky top-0 z-40 border-b border-line bg-surface">
      <div class="flex h-12 items-center gap-3 px-4 sm:px-6">
        <NuxtLink to="/admin" class="flex items-center gap-2 rounded-md text-sm font-semibold"><UiBrandMark :size="28" />Success Secrets Bet <span class="text-muted">Admin</span></NuxtLink>
        <span v-if="env" class="pill bg-warning-soft text-warning">{{ env }}</span>
        <span class="flex-1" />
        <UiThemeToggle />
        <NuxtLink to="/" class="btn btn-ghost btn-sm"><UiIcon name="externalLink" :size="16" /><span class="hidden sm:inline">View site</span></NuxtLink>
        <ClientOnly><span class="hidden max-w-[180px] truncate text-sm text-muted md:inline">{{ auth.user?.email }}</span></ClientOnly>
      </div>
      <nav aria-label="Admin" class="chip-scroll flex gap-1 overflow-x-auto border-t border-line px-3 py-1.5 lg:hidden">
        <NuxtLink v-for="n in nav" :key="n.to" :to="n.to" class="inline-flex min-h-tap shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold" :class="active(n) ? 'bg-primary-soft text-primary' : 'text-fg hover:bg-surface2'" :aria-current="active(n) ? 'page' : undefined"><UiIcon :name="n.icon" :size="16" />{{ n.label }}</NuxtLink>
      </nav>
    </header>
    <div class="flex flex-1">
      <aside class="hidden w-52 shrink-0 border-r border-line bg-surface lg:block">
        <nav aria-label="Admin" class="sticky top-12 space-y-0.5 p-2">
          <NuxtLink v-for="n in nav" :key="n.to" :to="n.to" class="relative flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold" :class="active(n) ? 'bg-primary-soft text-primary' : 'text-fg hover:bg-surface2'" :aria-current="active(n) ? 'page' : undefined">
            <UiIcon :name="n.icon" :size="16" />{{ n.label }}
          </NuxtLink>
        </nav>
      </aside>
      <main id="main" tabindex="-1" class="min-w-0 flex-1">
        <div class="mx-auto max-w-[1400px] px-4 py-5 text-sm sm:px-6"><slot /></div>
      </main>
    </div>
  </div>
</template>
