<script setup lang="ts">
const auth = useAuthStore();
const route = useRoute();
const mobileOpen = ref(false);
const menuOpen = ref(false);
watch(() => route.fullPath, () => { mobileOpen.value = false; menuOpen.value = false; });

// Client-rendered private pages load their data after mount, so their height changes and a footer already on
// screen would shift (measured CLS 0.65 on /achievements). Show the footer on those pages only after the content settled.
const CLIENT_ONLY = ["/dashboard", "/profile", "/predictions", "/achievements", "/tips/vip", "/vip/callback", "/vip/success", "/tipster", "/tipsters/apply"];
// exact path or a sub-path ("/tipster" must not match the public "/tipsters" pages)
const clientOnly = computed(() => CLIENT_ONLY.some((p) => route.path === p || route.path.startsWith(p + "/")));
const footerReady = ref(false);
let footerTimer: ReturnType<typeof setTimeout> | undefined;
watch(() => route.path, () => { if (!import.meta.client) return; footerReady.value = false; clearTimeout(footerTimer); footerTimer = setTimeout(() => (footerReady.value = true), 1500); }, { immediate: true });
const showFooter = computed(() => !clientOnly.value || footerReady.value);

const nowTick = ref(Date.now());
if (import.meta.client) setInterval(() => (nowTick.value = Date.now()), 1000);
const secondsLeft = computed(() => (auth.retryAt && !auth.retryBlocked ? Math.max(0, Math.ceil((auth.retryAt - nowTick.value) / 1000)) : 0));

// client-only render of auth-dependent UI avoids hydration mismatch (auth lives in localStorage)
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const signedIn = computed(() => mounted.value && auth.isAuthenticated);

const links = computed(() => [
  { to: "/tips", label: "Tips" },
  // landing pages: shown as the header widens, so the bar never crowds (all three are in the mobile menu and footer)
  { to: "/tips/today", label: "Today", cls: "flex" },
  { to: "/results", label: "Results", cls: "hidden lg:flex" },
  { to: "/tips/leagues", label: "Leagues", cls: "hidden xl:flex" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/tipsters", label: "Tipsters", cls: "hidden lg:flex" },
  { to: "/vip/pricing", label: "VIP" },
  { to: "/bookmakers", label: "Bookmakers", cls: "hidden lg:flex" },
  ...(signedIn.value ? [{ to: "/dashboard", label: "Dashboard" }] : []),
  ...(mounted.value && auth.isAdmin ? [{ to: "/admin", label: "Admin" }] : []),
]);
// /tips stays active on tip pages, not on the landing pages that have their own nav item (/tips/today, leagues)
const HUB_PATHS = /^\/tips\/(today|leagues|league\/.+)$/;
const isTipster = computed(() => mounted.value && !!auth.user?.roles?.includes("tipster"));
const isActive = (to: string) => {
  if (to === "/tips") return route.path === "/tips" || (route.path.startsWith("/tips/") && !HUB_PATHS.test(route.path));
  if (to === "/tips/leagues") return route.path === to || route.path.startsWith("/tips/league/");
  return route.path === to || (to !== "/" && route.path.startsWith(to + "/"));
};
const bottom = computed(() =>
  signedIn.value
    ? [
        { to: "/tips/today", match: "=/tips/today", label: "Today", icon: "calendarDays" },
        { to: "/predictions", match: "/predictions", label: "My calls", icon: "target" },
        { to: "/leaderboard", match: "/leaderboard", label: "Ranks", icon: "trophy" },
        { to: auth.hasActiveVip ? "/tips/vip" : "/vip/pricing", match: "|/tips/vip|/vip", label: "VIP", icon: "crown" },
        { to: "/dashboard", match: "/dashboard", label: "Me", icon: "user" },
      ]
    : [
        { to: "/", match: "/", label: "Home", icon: "home" },
        { to: "/tips", match: "/tips", label: "Tips", icon: "ball" },
        { to: "/leaderboard", match: "/leaderboard", label: "Ranks", icon: "trophy" },
        { to: "/vip/pricing", match: "/vip", label: "VIP", icon: "crown" },
      ],
);
// "=/x": exact path only; "|/a|/b": any of several prefixes
const bottomActive = (m: string) => {
  if (m === "/") return route.path === "/";
  if (m.startsWith("=")) return route.path === m.slice(1);
  if (m.startsWith("|")) return m.split("|").filter(Boolean).some((x) => route.path === x || route.path.startsWith(x + "/"));
  return route.path === m || route.path.startsWith(m + "/");
};

const menuRoot = ref<HTMLElement | null>(null);
function onDocClick(e: MouseEvent) {
  if (menuOpen.value && menuRoot.value && !menuRoot.value.contains(e.target as Node)) menuOpen.value = false;
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") menuOpen.value = false;
}
onMounted(() => { document.addEventListener("click", onDocClick); document.addEventListener("keydown", onKey); });
onBeforeUnmount(() => { document.removeEventListener("click", onDocClick); document.removeEventListener("keydown", onKey); });
async function logout() {
  await auth.logout();
}
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-on">Skip to content</a>

    <header class="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div class="container-page flex h-14 items-center justify-between gap-3">
        <NuxtLink to="/" class="flex items-center gap-2 rounded-md font-display text-lg font-extrabold" aria-label="Success Secrets Bet home">
          <UiBrandMark :size="36" />
          <span class="hidden whitespace-nowrap min-[360px]:inline">Success Secrets Bet</span>
        </NuxtLink>

        <nav aria-label="Main" class="hidden h-full items-stretch gap-1 md:flex">
          <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="relative items-center px-2.5 text-sm font-semibold transition-colors hover:text-primary lg:px-3" :class="[l.cls ?? 'flex', isActive(l.to) ? 'text-primary' : 'text-fg']" :aria-current="isActive(l.to) ? 'page' : undefined">
            {{ l.label }}<span v-if="isActive(l.to)" class="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" aria-hidden="true" />
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-1">
          <UiThemeToggle />
          <div v-if="signedIn" ref="menuRoot" class="relative hidden md:block">
            <button type="button" class="btn btn-ghost min-w-tap px-2" aria-haspopup="menu" :aria-expanded="menuOpen" aria-label="Account menu" @click="menuOpen = !menuOpen"><UiIcon name="circleUser" /></button>
            <div v-if="menuOpen" role="menu" class="card absolute right-0 top-12 w-60 p-1 shadow-pop">
              <p class="truncate px-3 py-2 text-xs text-muted">{{ auth.user?.email || auth.user?.phoneNumber }}</p>
              <NuxtLink role="menuitem" to="/profile" class="btn btn-ghost w-full justify-start">Profile and billing</NuxtLink>
              <NuxtLink role="menuitem" to="/predictions" class="btn btn-ghost w-full justify-start">My predictions</NuxtLink>
              <NuxtLink role="menuitem" to="/achievements" class="btn btn-ghost w-full justify-start">Achievements</NuxtLink>
              <NuxtLink v-if="isTipster" role="menuitem" to="/tipster" class="btn btn-ghost w-full justify-start">Tipster dashboard</NuxtLink>
              <NuxtLink v-else role="menuitem" to="/tipsters/apply" class="btn btn-ghost w-full justify-start">Become a tipster</NuxtLink>
              <NuxtLink role="menuitem" to="/bookmakers" class="btn btn-ghost w-full justify-start">Bookmakers</NuxtLink>
              <button role="menuitem" type="button" class="btn btn-ghost w-full justify-start border-t border-line" @click="logout"><UiIcon name="logout" :size="18" />Sign out</button>
            </div>
          </div>
          <template v-else-if="mounted">
            <span class="badge-18 hidden text-muted lg:inline-flex" title="18+ only">18+</span>
            <UiButton class="hidden sm:inline-flex" variant="ghost" to="/auth/login">Sign in</UiButton>
            <UiButton to="/auth/register" class="whitespace-nowrap"><span class="sm:hidden">Join</span><span class="hidden sm:inline">Join free</span></UiButton>
          </template>
          <button type="button" class="btn btn-ghost min-w-tap px-2 md:hidden" :aria-expanded="mobileOpen" aria-controls="mobile-menu" aria-label="Menu" @click="mobileOpen = !mobileOpen"><UiIcon :name="mobileOpen ? 'x' : 'menu'" /></button>
        </div>
      </div>
      <nav v-if="mobileOpen" id="mobile-menu" aria-label="Mobile" class="border-t border-line bg-surface md:hidden">
        <ul class="container-page space-y-1 py-2">
          <li><NuxtLink to="/tips" class="btn btn-ghost w-full justify-start">Tips</NuxtLink></li>
          <li><NuxtLink to="/tips/today" class="btn btn-ghost w-full justify-start">Today's tips</NuxtLink></li>
          <li><NuxtLink to="/results" class="btn btn-ghost w-full justify-start">Results</NuxtLink></li>
          <li><NuxtLink to="/tips/leagues" class="btn btn-ghost w-full justify-start">Leagues</NuxtLink></li>
          <li><NuxtLink to="/tipsters" class="btn btn-ghost w-full justify-start">Tipsters</NuxtLink></li>
          <li><NuxtLink to="/vip/pricing" class="btn btn-ghost w-full justify-start">VIP plans</NuxtLink></li>
          <li><NuxtLink to="/bookmakers" class="btn btn-ghost w-full justify-start">Bookmakers</NuxtLink></li>
          <li><a :href="TELEGRAM_URL" target="_blank" rel="noopener" class="btn btn-ghost w-full justify-start"><UiTelegramIcon :size="18" />Telegram channel</a></li>
          <li v-if="signedIn"><NuxtLink to="/profile" class="btn btn-ghost w-full justify-start">Profile and billing</NuxtLink></li>
          <li v-if="signedIn"><NuxtLink to="/achievements" class="btn btn-ghost w-full justify-start">Achievements</NuxtLink></li>
          <li v-if="isTipster"><NuxtLink to="/tipster" class="btn btn-ghost w-full justify-start">Tipster dashboard</NuxtLink></li>
          <li v-else-if="signedIn"><NuxtLink to="/tipsters/apply" class="btn btn-ghost w-full justify-start">Become a tipster</NuxtLink></li>
          <li v-if="mounted && auth.isAdmin"><NuxtLink to="/admin" class="btn btn-ghost w-full justify-start">Admin</NuxtLink></li>
          <li v-if="signedIn"><button type="button" class="btn btn-ghost w-full justify-start" @click="logout">Sign out</button></li>
          <li v-else><NuxtLink to="/auth/login" class="btn btn-ghost w-full justify-start">Sign in</NuxtLink></li>
        </ul>
      </nav>
    </header>

    <div v-if="mounted && auth.sessionTransient" role="alert" class="border-b border-line bg-warning-soft text-fg">
      <div class="container-page flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span>We could not reach the server to refresh your session. You are still signed in. <template v-if="secondsLeft > 0">Next automatic try in {{ secondsLeft }}s.</template><template v-else-if="auth.retryBlocked">Automatic retries paused: use Retry.</template></span>
        <button type="button" class="btn btn-secondary btn-sm" @click="auth.ensureSession(true)">Retry</button>
      </div>
    </div>

    <main id="main" tabindex="-1" class="flex-1 pb-24 md:pb-8">
      <slot />
    </main>

    <LazyUiFooter v-if="showFooter" hydrate-on-visible />

    <nav aria-label="Primary" class="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul class="grid" :class="bottom.length === 5 ? 'grid-cols-5' : 'grid-cols-4'">
        <li v-for="b in bottom" :key="b.label">
          <NuxtLink :to="b.to" class="relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs font-semibold" :class="bottomActive(b.match) ? 'text-primary' : 'text-muted'" :aria-current="bottomActive(b.match) ? 'page' : undefined">
            <span v-if="bottomActive(b.match)" class="absolute inset-x-6 top-0 h-0.5 rounded-full bg-primary" aria-hidden="true" />
            <span class="grid h-6 w-8 place-items-center rounded-full" :class="bottomActive(b.match) ? 'bg-primary-soft' : ''"><UiIcon :name="b.icon" :size="20" /></span>{{ b.label }}
          </NuxtLink>
        </li>
      </ul>
    </nav>
    <LazyUiConsentBanner hydrate-on-idle />
    <ClientOnly>
      <LazyPwaInstallPrompt />
      <LazyPwaPushNudge />
      <LazyPwaUpdateBanner />
    </ClientOnly>
  </div>
</template>
