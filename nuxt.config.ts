import { fileURLToPath } from "node:url";

// Cloudflare Pages (CF_PAGES=1 in its build, or an explicit cloudflare preset): the Workers runtime has no Node http
// stack, and Vite resolves axios to its Node build for SSR (http adapter, follow-redirects, agent-base) which crashes
// there ("nh.default is not a function"). Point axios at its browser ESM bundle (xhr/fetch adapters) for that target.
const isCloudflare = !!process.env.CF_PAGES || /cloudflare/.test(process.env.NITRO_PRESET || "");
const axiosBrowser = fileURLToPath(new URL("./node_modules/axios/dist/esm/axios.js", import.meta.url));

const apiBase = process.env.NUXT_PUBLIC_API_BASE || "";
let apiOrigin = "";
try {
  apiOrigin = apiBase ? new URL(apiBase).origin : "";
} catch {
  apiOrigin = "";
}

// Inline, tiny, runs before first paint: applies stored/system theme so there is no flash.
const themeInit =
  "(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');var c=localStorage.getItem('ssb.consent.v1');if(c)document.documentElement.setAttribute('data-consent',c)}catch(e){}})()";

// personalised pages: never stored by a CDN/edge or shared cache
const PRIVATE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
// pages and redirects that must never be indexed but have their own caching (auth forms, affiliate redirects, promo assets)
const NOINDEX = { "X-Robots-Tag": "noindex, nofollow" };

export default defineNuxtConfig({
  compatibilityDate: "2024-11-01",
  experimental: {
    appManifest: false,
  },

  srcDir: "app/",
  alias: isCloudflare ? { axios: axiosBrowser } : {},
  devtools: { enabled: false },

  // Analytics (gtag) and AdSense are NOT modules any more: they are injected by
  // composables/useConsent.ts only after consent, async, and AdSense only on pages with ad slots.
  // Payment gateways are redirect based (backend returns authorizationUrl), so no gateway scripts are needed.
  modules: ["@pinia/nuxt", "@nuxtjs/tailwindcss", "@nuxt/icon"],

  // Lucide only, bundled locally (client + server): no requests to the Iconify API at runtime.
  icon: {
    mode: "svg", // inline SVG from the locally bundled collection: CSS-mask icons cost ~370 ms of style recalculation under 4x throttling (measured), inline SVG does not
    fallbackToApi: false,
    serverBundle: { collections: ["lucide"] },
    clientBundle: {
      icons: [
        "lucide:house",
        "lucide:goal",
        "lucide:trophy",
        "lucide:user",
        "lucide:users",
        "lucide:crown",
        "lucide:lock",
        "lucide:check",
        "lucide:x",
        "lucide:clock",
        "lucide:flame",
        "lucide:star",
        "lucide:menu",
        "lucide:sun",
        "lucide:moon",
        "lucide:chevron-right",
        "lucide:chevron-down", "lucide:chevron-up",
        "lucide:shield",
        "lucide:target",
        "lucide:log-out",
        "lucide:settings",
        "lucide:calendar",
        "lucide:trending-up",
        "lucide:arrow-up",
        "lucide:arrow-down",
        "lucide:minus",
        "lucide:info",
        "lucide:triangle-alert",
        "lucide:credit-card",
        "lucide:award",
        "lucide:zap",
        "lucide:list",
        "lucide:mail",
        "lucide:refresh-cw",
        "lucide:plus",
        "lucide:pencil",
        "lucide:trash-2",
        "lucide:eye",
        "lucide:eye-off",
        "lucide:search",
        "lucide:loader-circle",
        "lucide:clock-3",
        "lucide:radio",
        "lucide:circle-check",
        "lucide:circle-x",
        "lucide:calendar-days",
        "lucide:circle-user",
        "lucide:external-link",
        "lucide:sliders-horizontal",
        "lucide:shield-check",
        "lucide:scale",
        "lucide:life-buoy",
        "lucide:mail-warning",
        "lucide:rotate-ccw",
        "lucide:medal",
        "lucide:crosshair",
        "lucide:calendar-check",
        "lucide:ellipsis",
        "lucide:arrow-up-down",
        "lucide:layout-dashboard",
        "lucide:list-checks",
        "lucide:chevron-left",
        "lucide:gavel",
        "lucide:circle-alert",
        "lucide:credit-card",
        "lucide:monitor-smartphone",
        "lucide:bell",
        "lucide:smartphone",
        "lucide:send",
        "lucide:wifi-off",
        "lucide:chevrons-right",
        "lucide:copy",
        "lucide:history",
        "lucide:monitor",
        "lucide:megaphone",
        "lucide:upload",
        "lucide:image",
        "lucide:user-check",
        "lucide:user-plus",
        "lucide:ticket",
        "lucide:gift",
      ],
      scan: true,
    },
  },

  // single Tailwind entry: the module compiles main.css itself (listing it in `css` too emitted the whole Tailwind build TWICE)
  tailwindcss: { cssPath: "~/assets/css/main.css", configPath: "tailwind.config.js" },


  runtimeConfig: {
    // PRIVATE (server only, never sent to the browser): shared secret for the API's SSR proxy check, sent as
    // X-SSR-Auth on server-side calls only. Set at runtime with NUXT_SSR_PROXY_SECRET (same value as the API's
    // SSR_PROXY_SECRET, at least 32 characters). See .env.example and DEPLOY (Cloudflare: encrypted variable).
    ssrProxySecret: "",
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE,
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || "http://localhost:3000",
      gaMeasurementId: process.env.NUXT_PUBLIC_GA_MEASUREMENT_ID || "",
      adsenseClient: process.env.NUXT_PUBLIC_ADSENSE_CLIENT || "",
      adsenseTipsSlot: process.env.NUXT_PUBLIC_ADSENSE_TIPS_SLOT || "",
      // smallest plan price (minor units, GHS) for which crypto is offered: NOWPayments needs >= USD 5 after conversion
      cryptoMinMinorGhs: process.env.NUXT_PUBLIC_CRYPTO_MIN_MINOR_GHS || "7500",
      // compliance details: lines that use these are hidden until they are set
      helpline: process.env.NUXT_PUBLIC_HELPLINE || "",
      licence: process.env.NUXT_PUBLIC_LICENCE || "",
      // optional USD per 1 GHS (e.g. "0.065") for an approximate USD price next to GHS on /vip/pricing; unset = none
      usdPerGhs: process.env.NUXT_PUBLIC_USD_PER_GHS || "",
    },
  },

  // Public/SEO pages: prerender or SWR. Personalised pages: client-rendered (tokens live in the browser).
  routeRules: {
    // home shows live tips and the track record, so it must not be frozen at build time
    "/": { swr: 60 },
    "/offline": { prerender: true },
    "/terms": { prerender: true },
    "/privacy": { prerender: true },
    "/responsible-gambling": { prerender: true },
    "/tips": { swr: 60 },
    // landing pages for real searches (utils/hubs.ts): server-rendered from the free tier, cached like /tips
    "/tips/today": { swr: 60 },
    "/tips/leagues": { swr: 60 },
    "/tips/league/**": { swr: 60 },
    "/tips/market/**": { swr: 60 },
    "/results": { swr: 60 },
    "/leaderboard": { swr: 30 },
    // tipster table: SSR'd, cached like /tips. Profiles (/tipsters/<handle>) are SSR'd uncached (no wildcard rule, so
    // /tipsters/apply never inherits a cache rule).
    "/tipsters": { swr: 60 },
    // prices are shown in the visitor's currency (NG -> NGN, KE -> KES, ...), so the cache is kept PER COUNTRY like
    // /bookmakers, for 60 s so an admin price or currency change shows within about a minute. The switcher choice is
    // applied in the browser after mount and never changes the cached render.
    "/vip/pricing": { cache: { swr: true, maxAge: 60, varies: ["cf-ipcountry"] } },
    // partner comparison: SSR'd for search, cached 60 s PER VISITOR COUNTRY (offers are country-targeted). `varies`
    // keys the cache on cf-ipcountry and keeps that header on the cached render, which forwards it to the API as
    // X-SSR-Client-Country (utils/ssr.ts).
    "/bookmakers": { cache: { swr: true, maxAge: 60, varies: ["cf-ipcountry"] } },
    // Cached pages hydrate from a separate _payload.json (Nuxt extracts payloads for cached routes). It gets the same
    // cache rule as its page, so the HTML and its data refresh together; an uncached payload newer than the cached
    // HTML caused a hydration mismatch whenever a tip was posted within the cache window.
    "/_payload.json": { swr: 60 },
    "/tips/_payload.json": { swr: 60 },
    "/tips/today/_payload.json": { swr: 60 },
    "/tips/leagues/_payload.json": { swr: 60 },
    "/results/_payload.json": { swr: 60 },
    "/leaderboard/_payload.json": { swr: 30 },
    "/tipsters/_payload.json": { swr: 60 },
    "/vip/pricing/_payload.json": { cache: { swr: true, maxAge: 60, varies: ["cf-ipcountry"] } },
    "/bookmakers/_payload.json": { cache: { swr: true, maxAge: 60, varies: ["cf-ipcountry"] } },
    "/dashboard": { ssr: false, headers: PRIVATE },
    "/profile": { ssr: false, headers: PRIVATE },
    "/predictions": { ssr: false, headers: PRIVATE },
    "/achievements": { ssr: false, headers: PRIVATE },
    "/tips/vip": { ssr: false, headers: PRIVATE },
    "/tipsters/apply": { ssr: false, headers: PRIVATE },
    "/tipster": { ssr: false, headers: PRIVATE },
    "/vip/callback": { ssr: false, headers: PRIVATE },
    "/vip/success": { ssr: false, headers: PRIVATE },
    "/admin/**": { ssr: false, headers: PRIVATE },
    "/auth/**": { headers: NOINDEX },
    "/go/**": { headers: NOINDEX },
    "/promo/**": { headers: NOINDEX },
    "/sw.js": { headers: { "Cache-Control": "no-cache, no-store, must-revalidate" } },
    "/sw-rules.js": { headers: { "Cache-Control": "no-cache" } },
    "/**": {
      headers: {
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
        "X-Content-Type-Options": "nosniff",
        // CSP script/style/connect directives (with per-page inline-script hashes) are added in app/server/plugins/csp.ts.
        // This static header also covers prerendered pages (served as static files) for the directives meta cannot carry.
        "Content-Security-Policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Frame-Options": "SAMEORIGIN",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      },
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      // fallback for browser-only (ssr: false) pages before their own title is set: the brand alone, never the home title
      title: "Success Secrets Bet",
      link: [
        { rel: "icon", type: "image/x-icon", sizes: "16x16 32x32 48x48", href: "/favicon.ico" },
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
        { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/manifest.json" },
        { rel: "preload", href: "/fonts/ibm-plex-sans-latin-400-normal.woff2", as: "font", type: "font/woff2", crossorigin: "anonymous" },
        // only the origin that is actually used for client-side data
        ...(apiOrigin ? [{ rel: "preconnect", href: apiOrigin }] : []),
      ],
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#1b2a62", media: "(prefers-color-scheme: light)" },
        { name: "theme-color", content: "#080c16", media: "(prefers-color-scheme: dark)" },
        { name: "color-scheme", content: "light dark" },
      ],
      script: [{ innerHTML: themeInit, tagPosition: "head" }],
    },
  },

  // Deploy target: Cloudflare Pages is auto-detected by the platform build (NITRO_PRESET=cloudflare-pages).
  // Use node-server for local dev if needed:
  /*  nitro: {
    preset: "node-server",
  },*/
  nitro: {
    compressPublicAssets: true,
    // Prerendered pages become terms.html (not terms/index.html). Cloudflare Pages then serves /terms directly;
    // with a folder index it 308-redirects /terms -> /terms/, against the no-trailing-slash canonical URLs.
    prerender: { autoSubfolderIndex: false },
  },

  vite: {
    build: { cssCodeSplit: true },
    // HYDRATION_DEBUG=1 at build time prints Vue's hydration mismatch details in production (diagnostics only)
    define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: process.env.HYDRATION_DEBUG === "1" },
  },
});
