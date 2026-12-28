# Frontend changes (Nuxt 3) - rebuilt against the hardened backend

Nothing is committed. All edits are under `frontend/`. Backend untouched.
Status of verification is stated honestly in section 8 and 5; anything not listed as "measured" was NOT measured.

## 1. Files added / modified / deleted

### Core / API layer (do-first work)
| File | Change | Why |
|---|---|---|
| `app/utils/refresh.ts` | new | Framework-agnostic refresh coordinator: single in-flight refresh, cross-tab lock hook, reuse of a token another tab already refreshed. Unit tested. |
| `app/utils/session.ts` | new | localStorage session snapshot (refresh token + user), BroadcastChannel, Web Locks wrapper. |
| `app/utils/errors.ts` | new | `apiMessage()` error-text helper (handles array messages and network errors). |
| `app/plugins/api.ts` | rewritten | axios instance: proactive refresh (30 s skew), 401 -> shared refresh -> retry once, 409 retry with backoff, logout only when refresh itself is rejected (400/401/403). Provides `$api`, `$refreshSession`. |
| `app/stores/auth.ts` | rewritten | Access token in memory only; refresh token persisted; `/users/me`; logout / logout-all; multi-tab sync. pinia-plugin-persistedstate removed. |
| `app/middleware/{auth,admin,guest}.ts` | rewritten | Client-only guards that restore a session via refresh token; `?redirect=` support. |
| `app/composables/useApiServices.ts` | new | Typed wrappers for every backend endpoint used by the UI. |
| `app/composables/useForm.ts` | new | yup helper + password rule mirroring backend (8-72, upper/lower/digit-or-symbol). |
| `app/composables/useConsent.ts` | new | Consent state, deferred gtag, AdSense loader (only on pages with an ad slot). |
| `app/types/{auth,billing,gamification,tip}.ts` | new / modified | New shapes (`emailVerified`, `refreshToken`, Plan, Subscription, leaderboard, `createdBy:{id}`, `homeScore/awayScore`). `types/vip.ts`, `types/payment.ts` kept (unused legacy). |
| `app/stores/tip.ts` | modified | Removed console logging; `updateTipStatus` can send `homeScore/awayScore` (needed for exact-score scoring). |
| `tests/refresh.test.ts` | new | Vitest unit tests for the refresh logic. |

### Design system / components
`tailwind.config.js` and `app/assets/css/main.css` rewritten (tokens, light/dark). New components:
`ui/Icon, Button, FormField, PasswordField, Modal, StatusPill, VipBadge, PickBadge, EmptyState, Skeleton, StatCard, XpBar, Paywall, ThemeToggle, ConsentBanner, AdSlot`, `ui/Footer` (rewritten), `tips/MatchCard, PredictModal`, `billing/PlanCard`, `gamification/BadgeGrid, LeaderboardTable`.
Layouts `default.vue` (sticky header, mobile bottom nav, skip link) and `auth.vue` rewritten. `app/error.vue` (404/500) and `app/app.vue` new/rewritten.
`components/tips/TipCard.vue`, `QuickPickSelector.vue`, `LeagueAutocomplete.vue` are unchanged (TipCard is now unused; the other two are used by admin).

### Pages
New: `leaderboard`, `predictions`, `achievements`, `tips/[id]`, `auth/verify-email`, `terms`, `privacy`, `responsible-gambling`.
Rewritten: `index`, `dashboard`, `profile`, `tips/index`, `tips/vip`, `vip/pricing`, `vip/callback`, `vip/success`, `auth/login|register|forgot-password|reset-password`.
Admin pages are kept (they run in a forced-light scope, see design). Only `admin/tips/pending.vue` was edited (final-score inputs -> `homeScore/awayScore` on `PATCH /tips/:id/status`).

### Config / infra
`nuxt.config.ts` (routeRules, head, runtime config, modules trimmed), `app/server/routes/robots.txt.ts` and `app/server/routes/sitemap.xml.ts` (must live under `app/` because `srcDir` is `app/`) (new, built from `NUXT_PUBLIC_SITE_URL`), `app/public/manifest.json` (fixed), `app/public/robots.txt` (deleted; replaced by the server route), `.env.example` (new), `package.json`.
Dependencies removed: `nuxt-gtag`, `@nuxtjs/google-adsense` (replaced by consent-gated loaders), `pinia-plugin-persistedstate` (auth no longer uses it). Added: `vitest` (dev, for the refresh tests; scripts `test`, `typecheck`).

## 2. Design system
- Tokens are CSS variables (RGB triplets) in `main.css`: bg, surface, surface2, line, fg, muted, primary (pitch green), gold (VIP), won/lost/pending/void with `-soft` backgrounds, ring. Tailwind maps them, so `bg-surface text-muted` etc. follow the theme. Radii (`rounded-card`, `rounded-pill`), shadows (`shadow-card`), 44px tap targets (`min-h-tap`).
- Dark mode: `class` strategy. A tiny inline head script applies stored or `prefers-color-scheme` theme before paint (no flash); `ThemeToggle` persists the choice. `color-scheme` and `theme-color` metas for both modes.
- Type: system font stack (no webfont requests, so no font-induced layout shift and nothing to preload); tabular numerals for odds/ranks; rounded display stack for headings. Chosen over a self-hosted variable font for zero bytes and zero CLS.
- Look: pitch-green hero with CSS pitch stripes (no images), gold accents for VIP, status pills with icon + text (never colour alone), match cards (league, teams, kickoff, pick + odds badge, status, VIP lock), XP bar, leaderboard table, skeletons, empty states.
- Icons: one inline SVG component (`ui/Icon.vue`), no icon library, no emoji.
- Admin pages use `.light-scope` (a forced-light token set) because their markup is the old hard-coded gray/blue palette.
- Not built: rank-movement arrows (the leaderboard API returns no previous rank) and per-match confidence (no such field in the API).

## 3. Endpoint -> UI map
| Endpoint | Where |
|---|---|
| `POST /auth/register`, `/login` | `pages/auth/register.vue`, `login.vue` via `stores/auth` |
| `POST /auth/refresh` | `plugins/api.ts` + `utils/refresh.ts` |
| `POST /auth/logout`, `/logout-all` | header "Sign out", `profile.vue` ("Sign out everywhere") |
| `GET /auth/sessions`, `DELETE /auth/sessions/:id` | `profile.vue` |
| `GET /users/me` | `stores/auth.fetchUser` (replaces `/auth/me`) |
| `POST /auth/change-password` | `profile.vue` (signs the user out afterwards, as the backend revokes all sessions) |
| `POST /auth/forgot-password`, `/reset-password` | `auth/forgot-password.vue`, `reset-password.vue` |
| `POST /auth/verify-email`, `/resend-verification` | `auth/verify-email.vue`, `profile.vue`, `dashboard.vue` banner |
| `GET /tips`, `/tips/:id`, `/tips/statistics` | `tips/index.vue`, `tips/[id].vue` (403 -> `UiPaywall`), `index.vue` stats |
| `GET /tips/vip` | `tips/vip.vue` |
| `POST/PATCH/DELETE /tips`, `PATCH /tips/:id/status` | existing `admin/tips/*` via `stores/tip` |
| `GET /picks`, `/leagues*` | `QuickPickSelector`, `LeagueAutocomplete` (admin tip forms) |
| `GET /subscriptions/plans` | `vip/pricing.vue` -> `BillingPlanCard` |
| `GET /subscriptions/me`, `/me/transactions`, `POST /me/cancel`, `/me/reactivate` | `profile.vue`, `dashboard.vue` |
| `POST /payments/initialize` `{planCode, gateway}` | `vip/pricing.vue` (redirect to `authorizationUrl`) |
| `GET /payments/verify` | `vip/callback.vue` (new `{verified,message,subscription}` shape) |
| `GET /payments/config` | wrapper exists (`billing.config`); unused because checkout is redirect-based |
| `GET /gamification/me/stats`, `/me/streaks`, `POST /me/check-in` | `dashboard.vue` |
| `GET /gamification/me/badges`, `/badges` | `achievements.vue` |
| `POST /gamification/predictions`, `GET /predictions` | `tips/PredictModal.vue` (tips list/detail/VIP), `predictions.vue` |
| `GET /gamification/leaderboard` | `leaderboard.vue` (period tabs, my rank, pagination) |
| `GET/POST /users*`, grant/extend/revoke VIP, `vip/stats`, `vip/check-expired`, roles | existing `admin/users`, `admin/vip-management` (unchanged calls; request bodies unchanged per backend notes) |
| `POST /subscriptions/:userId/grant`, `DELETE /revoke`, `GET /audit-trail` | wrappers in `useApiServices().admin`; NOT yet wired to a page (admin screens still use the `users/:id/grant-vip` routes, which the backend routes through the audited subscription service) |
| `GET /health*`, `POST /payments/webhook/*`, `POST /picks/seed`, `PATCH /picks/usage` | not UI features |

## 4. Auth / token design
- **Storage**: access token (15 min) lives only in Pinia memory. The opaque refresh token plus a small user snapshot live in `localStorage` (`ssb.session.v1`). The backend issues no httpOnly cookie and takes the refresh token in the request body, so a cookie-based design is not possible without a backend change. Trade-off: an XSS bug could read the refresh token; mitigated by 15 min access tokens, single-use rotation with reuse detection (a stolen-and-replayed token revokes the family), and no third-party scripts before consent.
- **Requests**: request interceptor refreshes proactively if the token expires within 30 s or is missing (page reload). 401 -> one shared refresh -> retry the original request once. 409 on GET/PUT/DELETE (and on `payments/initialize`, opted in) retries twice with 120-240 ms backoff; other POST 409s (e.g. "already predicted") are surfaced, not retried.
- **Logout** happens only when `/auth/refresh` answers 400/401/403 (revoked / reused / expired). Network failures do not log the user out.
- **Multi-tab**: refresh runs inside `navigator.locks` (`ssb-token-refresh`), and inside the lock the code (a) re-reads the newest refresh token from localStorage and (b) skips the refresh entirely if another tab already put a new access token in this tab (delivered via `BroadcastChannel`). So a spent token is never replayed. Logout/logout-all/revoke in one tab clears and redirects the others (BroadcastChannel + `storage` event). Without Web Locks support (old browsers) it degrades to per-tab single-flight.
- Personalised routes are `ssr: false`; guards run client-side only.

## 5. Performance, SEO, Lighthouse
See the measured table at the bottom (section 9). Work done:
- No render-blocking third parties: Paystack/Korapay scripts are gone entirely (checkout is a redirect to `authorizationUrl`); gtag and AdSense load only after the visitor accepts the consent banner, async, on idle; AdSense only where an `AdSlot` is mounted (tips list), lazily when scrolled near. Ad slot reserves 120 px.
- Only the API origin is preconnected. System fonts. No images except icons (SVG). Toaster is a client-only async chunk.
- `routeRules`: `/`, legal pages prerendered; `/tips` SWR 60 s, `/leaderboard` SWR 30 s, `/vip/pricing` SWR 300 s; personalised pages `ssr:false`; security headers on all routes. Nuxt's default immutable caching for `/_nuxt/*` applies; the deploy preset is untouched (cloudflare-pages auto-detected).
- Home page data (stats/latest tips) is client-fetched with fixed-height skeletons so the prerendered HTML is fast and layout is stable.
- SEO: per-page `useSeoMeta`, canonical, OG/Twitter (summary card using the 512 px icon as image; a dedicated 1200x630 PNG would be better and was not generated), JSON-LD `WebSite` on home, `robots.txt` + `sitemap.xml` server routes, valid manifest, `error.vue`, noindex on private pages.
- Accessibility: skip link, landmarks (`header/nav/main/footer`), one `h1` per page, visible focus ring, labelled fields with `aria-describedby`/`aria-invalid`, `role="alert"` errors, modal with focus trap/ESC/focus restore, `aria-pressed` filter chips, `aria-live` result regions, reduced-motion CSS, 44 px tap targets, status never colour-only.
- Compliance: 18+ notice in footer/auth/registration checkbox, not-guaranteed disclaimers, terms/privacy/responsible-gambling pages (template text, needs legal review).

## 6. Env vars
`NUXT_PUBLIC_API_BASE` (must include `/api`), `NUXT_PUBLIC_SITE_URL`, `NUXT_PUBLIC_GA_MEASUREMENT_ID` (optional), `NUXT_PUBLIC_ADSENSE_CLIENT` (optional; the old hard-coded `ca-pub-...` id is no longer in the code, set it here), `NUXT_PUBLIC_ADSENSE_TIPS_SLOT` (optional). `NUXT_PUBLIC_PAYSTACK_PUBLIC_KEY` is no longer used. See `.env.example`. `app/public/ads.txt` is kept.

## 7. Backend "Follow-up pass" reconciliation
Read the follow-up section: no response shapes changed. Relevant to the UI: a locked account now returns the same 401 "Invalid credentials" as a bad password (login page shows the backend message; no special 403 handling is needed, though a 403 message is still handled). The one-live-subscription constraint matches the profile page (single subscription shown).

## 8. Not done / not testable
- **No end-to-end test against the backend.** The backend was not started (needs PostgreSQL + secrets that I did not touch). Therefore NOT exercised live: login, token expiry/refresh, 409 retry, predictions, leaderboard data, checkout redirect, email verification, sessions. The refresh logic is covered only by the 6 Vitest unit tests (`npm test`, all pass). Pages were rendered and audited with the API unreachable (empty/error states shown).
- `nuxi typecheck` was not run (vue-tsc is not installed; not added to keep dependencies lean). `nuxt build` is green.
- Response shapes for subscriptions/transactions/badges/predictions were taken from backend entities, not from a live `/api/docs-json`; field names (`autoRenew`, `currentPeriodEnd`, `paidAmountMinor`, `pointsAwarded`, prediction `status` correct/incorrect) match the entities but badge fields (`code`/`name`/`description`) are an assumption handled defensively in `BadgeGrid`.
- Admin: not redesigned (forced-light scope, old markup, one small edit). Subscription grant-by-plan and audit-trail screens are not built (wrappers exist in `useApiServices().admin`).
- No rank-movement indicator and no match "confidence" (the API has neither). No dedicated 1200x630 OG image. Legal pages are placeholder templates. No CSP header (inline theme script and AdSense would need a nonce strategy).
- Multi-tab behaviour is by design/unit test only, not tested with real browser tabs.
- Gateway scripts: intentionally dropped; if the product later wants inline popups they must be lazy-loaded on `/vip/pricing` only.

## 9. Lighthouse (measured)
Method: `nuxt build` (node-server preset, env `NUXT_PUBLIC_API_BASE=http://localhost:3001/api`, API NOT running), `node .output/server/index.mjs` on :3000, then `npx lighthouse http://localhost:3000<path> --chrome-flags="--headless=new --no-sandbox"` with Chrome (installed locally), default **mobile** preset (simulated Slow 4G / 4x CPU), single run per page, categories performance/accessibility/best-practices/seo. Local server, no CDN/compression differences from production, so treat as indicative.

| Page | Perf | A11y | Best Practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 99 | 100 | 96 | 100 | 0.8 s | 0.002 | 140 ms |
| `/tips` | 99 | 100 | 100 | 100 | 1.2 s | 0.002 | 130 ms |
| `/vip/pricing` | 99 | 100 | 100 | 100 | 1.2 s | 0.002 | 90 ms |
| `/leaderboard` | 99 | 100 | 100 | 100 | 1.2 s | 0.002 | 110 ms |
| `/auth/login` | 100 | 100 | 100 | 66 | 1.1 s | 0 | 40 ms |

Notes: home Best Practices 96 = "errors in console" because the API at :3001 was down (failed client fetch); expect 100 with a live API. Login SEO 66 = `is-crawlable`: the page is deliberately `noindex`. An earlier run (before heading-level fixes) scored a11y 98 on tips/pricing/leaderboard (heading-order); fixed. The tips page was measured with an empty/error list (no API), so real-data pages with 12 cards and ads may differ; the AdSlot reserves height and loads only after consent.

---

# Follow-up pass (after FRONTEND_INSPECTION.md)

Status key: DONE = implemented and verified as stated; PARTIAL = see note.

## Session / auth fixes
- **M1 hydration (DONE, verified in browser):** `authStore.hydrate()` no longer runs at plugin init. It runs on `app:mounted` (and lazily in the request interceptor only after hydration). Logged-in SSR pages therefore hydrate against the same logged-out HTML; the layout already gates account UI behind `mounted`. SWR/prerendered HTML stays user-independent and no token/user data enters the SSR payload.
- **M2 (DONE, Vitest + browser):** `resolveSession()` in `utils/refresh.ts`. Only 400/401/403 from `/auth/refresh` clear the session (`rejected`). Network errors, timeouts, 429 and 5xx return `transient`: the session is kept, `auth.sessionTransient` shows a "Retry" banner in the layout, and the `auth`/`admin` guards do NOT redirect to login (so no guest/auth redirect loop). 14 new Vitest cases (20 total, all pass). Browser check with a mock API: refresh answering 503 and 429 keeps the session and shows the banner; 403 clears it and lands on `/auth/login?redirect=/dashboard` once.
- **M3 (DONE, browser-verified):** `guest` middleware reads the stored session directly and redirects before render; login/register/forgot-password also ship a tiny constant inline head script (`composables/useGuestRedirect.ts`) so the SSR form never paints for a signed-in visitor. Verified: `/auth/login` with a stored session ends on `/dashboard`. (A Lighthouse CLS number for that path was not re-measured, see "Not done".)
- **L1:** `isAdmin` now requires `userVerified` (set only by a successful `GET /users/me`); the admin guard always calls `/users/me` and refuses (503 error page) if it cannot verify. **L3:** `logout()` refreshes the token first so the server session is really revoked.

## CSP and security headers (M6)
`app/server/plugins/csp.ts` hashes every executable inline script in each rendered page (theme script, guest-redirect script, Nuxt config/import-map scripts) and emits a CSP as `<meta http-equiv>` (works for prerendered pages) and as a header on SSR responses, plus `frame-ancestors 'self'`. No nonces (they cannot work with prerender/SWR caching). Allowed: self, the API origin (from `NUXT_PUBLIC_API_BASE`), and Google Analytics / AdSense origins (only used after consent). `style-src` keeps `'unsafe-inline'` because Vue renders `style` attributes. Static route rules add HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options, COOP and a `frame-ancestors/base-uri/object-src/form-action` CSP for static files. Gateway redirects are top-level navigations, which CSP does not restrict. Verified in headless Chrome on the production build: zero `securitypolicyviolation` events and no console errors from CSP on home, tips, login and pricing (guest and logged in). Not active in `nuxt dev`.
**Refresh token storage:** the refresh token stays in `localStorage`. Moving it to an httpOnly, SameSite cookie needs a backend change (set/read/clear cookie on `/auth/refresh`, `/login`, `/logout`, CSRF protection) and is recommended as a later step.

## Typecheck
`vue-tsc` added as a devDependency; `npm run typecheck` (`nuxi typecheck`) is green. Fixes needed: `tsconfig` `module: esnext` (top-level await in pages) and a typed `duration` in `admin/vip-management.vue`.

## Admin
New `pages/admin/subscriptions.vue`: user search (`GET /users/search`), grant a plan BY PLAN (`POST /subscriptions/:userId/grant {planId, note}` -> Subscription), revoke with confirmation (`DELETE /subscriptions/:userId/revoke {note}`), and the audit trail (`GET /subscriptions/:userId/audit-trail`). Linked from the admin dashboard. Sessions in the profile now read "Chrome on Windows" (`utils/userAgent.ts`, raw UA kept in the tooltip). Not testable: these admin calls were exercised only by build/typecheck, not against the live backend.

## Icons, logo, images
- All hand-written SVG icons removed (app and admin pages): Lucide via `@nuxt/icon` **v1.15** (v2 requires Nuxt 4 and the installed Nuxt is 3.21, where v2 is silently disabled) + `@iconify-json/lucide`, bundled locally (`fallbackToApi: false`, `mode: css`, server bundle `lucide`), logical-name wrapper `ui/UiIcon.vue` (named `UiIcon` so it cannot self-reference the module's `Icon`). Icons render in the SSR HTML (verified), so no hydration mismatch and no runtime requests. No emoji icons. `TipCard.vue` (dead) deleted.
- The user's logo (`android-chrome-512x512.png`) is the brand mark (`ui/BrandMark.vue`, AVIF/WebP 1x/2x/3x, explicit width/height) in header, footer and auth layout. Favicon set regenerated from it with sharp (dev script only, outside the repo): `favicon.ico` (16/32/48) and 16/32 PNGs from a tight crop of the head, 180/192/512 full logo, maskable 192/512 on a solid neutral background sampled from the logo border, manifest has `purpose: "maskable"` entries. The 512 file was not modified. `og-image.jpg` (1200x630) = logo + wordmark rendered with headless Chrome, wired into `useSeoMeta` with `summary_large_image`.
- Team crests: neutral initials badges (`tips/TeamBadge.vue`); no logos.
- Photography: NONE used. No verified Unsplash/Pexels photo could be downloaded with the available tools, and AI images are not allowed, so no photo slots were added (the hero is CSS). Wanted, if photos are desired: (1) hero, 1600x900 landscape, floodlit football stadium at dusk or a match-ball-on-pitch close-up; (2) 1200x800 crowd/fans celebrating for the VIP banner; (3) 1200x630 background for OG alternative. `CREDITS.md` lists sources (logo, Lucide) and is where photo credits go.
- Upsell: the tips list renders locked VIP cards from an optional `teasers` array in `GET /tips` (type `PaginatedTipsResponse.teasers`). The backend does not return it today. Recommendation to the backend team: add a `teasers` field (id, match, league, kickoffTime, status; NO pick/odds/reasoning) for non-entitled callers; the UI lights up with no further change.

## Palette B "Ink & Pitch"
Tokens from `palettes/css/B.tokens.css` (light and dark) pasted into `main.css`; Tailwind maps the new `pick`, `info`, `warning` colours; navy brand, green only for `won`, amber pending, slate pick badges, navy-and-gold `.vip-scope` (home VIP banner, popular plan card, active-VIP card), 4 px result rail on match cards via a static class map (`border-l-won|lost|pending|void`), pitch-line `border-bottom` on the hero. Bug fixes: `Button.vue` now uses static class maps and Tailwind has a `safelist` (so `btn-gold`/`btn-danger` exist); the hard-coded `#0b4d27` hero button colour is gone (`.hero-btn` uses tokens). `/tips` chip rows have a right-edge fade (`.chip-scroll`, mobile only). `theme-color` is `#1b2a62` (light) / `#080c16` (dark) and the manifest uses `#1b2a62` / `#f5f6fa`. No hex colours are used in components; the two theme-color metas, manifest and OG raster are the only literal colours (they cannot use CSS variables).

## Follow-up verification (measured)
Environment: fresh production build (`nuxt build`, node-server preset) served on my own port 3410, NOT the stale server on :3000 (untouched). **The real backend could not be started** (the inspector's scratch-DB credentials file is redacted), so a small mock API (`success-project-test-artifacts/misc/mock-api.mjs`, shapes from BACKEND_CHANGES.md) served data on :3402. Results are therefore frontend-only: they say nothing about the real API's latency.
- Browser (headless Chrome, `misc/browser-check.mjs`): zero console errors, zero hydration mismatches and zero `securitypolicyviolation` events on home, tips, login, pricing, as guest and with a stored session; `/auth/login` with a session ends on `/dashboard`; refresh answering 503 or 429 keeps the session and shows the retry banner; 403 clears it and lands on login once (no loop).
- `npm test`: 20/20 pass. `npm run typecheck`: 0 errors. `npm run build`: green.
- Lighthouse mobile preset (Lighthouse API, fresh Chrome per run, 3 valid runs, median; errored runs were discarded and retried). Raw log `lighthouse/medians-final-log.txt`, first-run JSON per page in `lighthouse/`.

| Page | Perf (runs) | A11y | Best Practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 89 (93, 87, 89) | 100 | 100 | 100 | 1.0 s | 0 | 448 ms |
| `/tips` | 90 (92, 90, 88) | 100 | 100 | 100 | 1.6 s | 0.002 | 391 ms |
| `/tips/:id` | 93 (88, 93, 95) | 100 | 100 | 100 | 1.5 s | 0 | 276 ms |
| `/vip/pricing` | 89 (89, 76, 89) | 100 | 100 | 100 | 1.1 s | 0 | 431 ms |
| `/leaderboard` | 90 (84, 92, 90) | 100 | 100 | 100 | 1.4 s | 0 | 387 ms |
| `/dashboard` (stored session) | 90 (90, 89, 90) | 100 | 100 | 61 | 1.0 s | 0.068 | 376 ms |
| `/auth/login` | 97 | 100 | 100 | 69 | 1.1 s | 0 | 202 ms |

Honest reading: accessibility (palette B contrast included) and best practices are 100 everywhere; LCP and CLS are well inside targets; Performance sits at 89-93 (home and pricing medians are 89, just under the 90 target; run-to-run spread is large on this machine). TBT is higher (about 400 ms) than my first pre-follow-up measurement (about 130 ms, Perf 96-99): the likely cause is CSS-mask icons (about 45 inlined icon rules, heavy style recalculation under 4x throttling) plus the extra layout; I did not isolate it. SEO 61/69 on dashboard/login is deliberate (`noindex`, client-rendered personal pages). Fixes found by measuring: the tip page refetched its tip on hydration (skeleton swap, LCP 3.7 s, Perf 77) - now `useAsyncData` (93); the consent banner was a late client-only LCP candidate - it is now in the server HTML and hidden pre-paint via a `data-consent` attribute set by the head script.
Screenshots (home, tips, pricing, dashboard x light/dark x 390/1280 px): `success-project-test-artifacts/screenshots/after-palette-b/`. Logo, favicons and OG preview checked visually in `screenshots/logo/`; the logo reads correctly on the light and dark header surfaces (it keeps its own light square background).

## Not done / not tested in the follow-up
- Not tested against the real backend (see above): admin subscriptions screen, session labels with real UA strings, teaser cards, payment redirect, email verification.
- Perf median 89 on home/pricing (target 90): TBT regression not root-caused.
- Real photos: none obtained (see Icons/images section); no AI/hand-drawn imagery used.
- Palette B screenshots were reviewed by eye for home, tips, pricing (light and dark); dashboard and desktop-light views were generated but only spot-checked.
- Leftover local processes of mine: mock API on :3402 and the production preview on :3410 (stopping broad process lists was blocked by the sandbox, so close them manually if wanted); `C:\tools-tmp` (sharp, puppeteer, lighthouse; outside the repo and OneDrive) can be deleted.

---

# PWA and push

Hand-written service worker (no `@vite-pwa/nuxt`): the worker is a static file in `app/public/` so it needs no build integration, works with the strict CSP (`worker-src 'self'`, no inline script) and has no precache manifest to keep in sync. Logic that matters lives in `app/public/sw-rules.js` (pure functions, shared by the worker via `importScripts` and by the tests) and `app/utils/pwaRules.ts` (state machines).

## Files
- `app/public/sw.js`, `app/public/sw-rules.js`: worker (served `no-cache`), see caching rules below.
- `app/pages/offline.vue`: branded offline page (prerendered, precached; Lucide icon, user logo only; its CSS is inlined by Nuxt so it renders without any network).
- `app/public/manifest.json`: `id`, `scope`, `start_url` (`/?source=pwa`), `display: standalone`, categories, 192/512 icons plus maskable 192/512, shortcuts to Tips and Leaderboard, `theme_color` `#1b2a62` and `background_color` `#f5f6fa` (palette B light; a manifest cannot carry a dark variant, the `theme-color` meta tags in the page head cover light and dark).
- `app/composables/usePwa.ts` (registration after load+idle, update flow, install prompt memory), `usePush.ts` (opt-in state machine, subscribe/unsubscribe/sync/test, `teardownPwaSession` used on logout), `app/utils/pwaRules.ts`, `app/types/notifications.ts`, `app/plugins/pwa.client.ts`.
- Components: `pwa/InstallPrompt.vue`, `pwa/UpdateBanner.vue`, `pwa/PushPrePrompt.vue`, `pwa/NotificationSettings.vue` (profile). `PredictModal.vue` shows the reminders explainer after a prediction when eligible. `stores/auth.ts` calls `teardownPwaSession` on logout.
- `tests/pwa.test.ts` (52 tests) in addition to `tests/refresh.test.ts` (20).

## Caching rules (security critical, enforced and tested)
The worker only ever caches: the offline page and logo/icon files (precache), and hashed build files under `/_nuxt/` plus `/brand/*` and the favicon/icon files (runtime, cache-first). It never intercepts or stores: any non-GET request, any request carrying an `Authorization` header, any `/api/` path, any cross-origin request (the API is cross-origin in production), `_payload.json`, `/_nuxt/builds/*`, and every HTML navigation (network-first; the response is never written to a cache; the offline page is only the fallback when the network fails). Responses that are not 200/basic, or are `private`/`no-store`/set cookies, are never stored. New workers wait (no `skipWaiting` on install); an "Update available / Reload" bar appears and the page reloads only after the user presses Reload (never mid-prediction). On logout the runtime cache is deleted and push is unsubscribed (server call first, while the token is still valid); on a forced logout (token already dead) the local subscription is removed and the server drops the dead endpoint itself on 404/410.
Proof: `tests/pwa.test.ts` runs the real `sw.js` in a fake worker scope and asserts that authenticated API calls, plain API calls and tip-detail navigations are never passed to `respondWith` with a cache write, that tip-detail navigation never calls `cache.put`, that only `ssb-assets-v1` receives hashed assets, that install does not call `skipWaiting`, and that `CLEAR_CACHES` deletes the runtime cache.

## Install prompt
`beforeinstallprompt` is captured and suppressed; our own small card appears only after a second visit day or the first prediction, only when the cookie banner has been answered, is dismissible (remembered 30 days) and never shows in the installed app. iOS Safari gets a short "Add to Home Screen" instruction sheet. Memory is in `localStorage` (`ssb.pwa.v1`: visit days, prediction count, dismissals).

## Push opt-in (contract in BACKEND_CHANGES.md)
Feature detect (`serviceWorker`, `PushManager`, `Notification`), else all UI is hidden. `GET /notifications/config`: `enabled:false`/503 hides the UI. The explainer (with the responsible-gambling note, 18+) appears only after the first prediction (inside the prediction modal and on `/predictions`); the browser prompt is triggered only by the "Turn on reminders" button. `denied` shows how to re-enable and never re-prompts. On iOS Safari (not installed) it explains install-first (iOS 16.4+). Subscribe: `pushManager.subscribe({userVisibleOnly:true, applicationServerKey})` then `POST /notifications/subscribe` with exactly `{endpoint, expirationTime?, keys:{p256dh,auth}}`, then `PUT /preferences {timezone}`. After sign-in/app start the existing browser subscription is upserted (no prompt). The worker's `pushsubscriptionchange` re-creates the browser subscription (it has no token) and tells open pages, which upsert it. `push` handler: parses the v1 payload defensively, always shows a notification (`tag` collapses duplicates); `notificationclick` accepts only same-origin paths (anything else becomes `/`), focuses an existing same-origin window and navigates, else `openWindow`. Profile "Notifications" section: per-type toggles, quiet hours, time zone, device list (read-only: the API deletes by endpoint, which only this browser knows, so other devices are removed by signing in there), this-device on/off, "Send test notification" (handles 429/503).

## PWA verification (headless Chrome, production build on :3410, mock API on :3402)
Run with `misc/pwa-check.mjs` (Chrome from the machine, Puppeteer from a temp tool folder). Results: the service worker registers (after load + idle) and activates with scope `/`; after a reload the page is controlled; the precache holds the offline page and logos, the runtime cache (`ssb-assets-v1`) holds 39 hashed `/_nuxt/*` and `/brand/*` files after visiting home, a tip detail page, the dashboard (authenticated) and the tips list, and **no** `/api`, tip, dashboard, profile or `_payload.json` entry is in any cache (`disallowedCachedEntries: []`). With the page AND the worker's network cut (`Network.emulateNetworkConditions` on both targets; page-level offline alone does not affect worker fetches) a navigation to `/leaderboard` shows the branded "You are offline" page, with zero console errors (the worker strips the offline page's external scripts so nothing tries to hydrate). `Page.getInstallabilityErrors` returns `[]`, `Page.getAppManifest` has no errors, the manifest has `id`, `scope`, `start_url`, shortcuts (Tips, Leaderboard), categories, maskable 192/512, all icons reachable; `sw.js` is served `no-cache`. (Lighthouse 12 no longer has a PWA category; the CDP installability check above replaces it.)
Not testable here: real push delivery (needs a real push service and VAPID keys; the mock only returns `enabled:true` and a syntactically valid public key), a real `pushManager.subscribe` (headless Chrome has no FCM), iOS/Safari behaviour (iOS 16.4 home-screen rules are implemented from the contract but untested on a device), the browser's native install dialog, and the update banner end to end across two deployments (state machine unit-tested only).
Tests: `npm test` runs 72 tests (`tests/refresh.test.ts` 20, `tests/pwa.test.ts` 52).

## Performance work and root cause of the TBT regression
Method: `nuxt build`, node-server preset, own port 3410; Lighthouse 12 Node API, mobile preset (simulated slow 4G: 150 ms RTT, 1.6 Mbit/s, 4x CPU slowdown), a fresh Chrome per run, 3 valid runs per page (errored runs discarded and retried), medians; mock API with realistic volumes (150 tips, 100 users, 500 leaderboard rows paginated by 20, 11 badges); `benchmarkIndex` (Lighthouse's host-speed probe) recorded per page. Raw log: `lighthouse/medians-pwa-final-log.txt`.

Findings from traces and profiles (not guesses):
1. **Two Tailwind builds were inlined into every page** (`css: [main.css]` plus the module's own injected entry): 70 KB of CSS per HTML, every rule twice. Fixed with a single entry (`tailwindcss.cssPath`): 41 KB. Measured via the built HTML.
2. **CSS-mask icons**: with `@nuxt/icon` in css mode, style recalculation dropped from ~454 ms to ~82 ms (4x throttle, hiding the icons in an A/B) so I moved to inline SVG icons (server-rendered, hydration-safe).
3. **First layout cost**: a Chrome trace shows ONE `Layout` of 80-170 ms (716 layout objects) at first paint in a fresh browser profile, i.e. cold system-font lookup plus the font stack: shortening the stack to `system-ui, sans-serif` cut it by about a quarter. This single task is what Lighthouse scales 4x into most of the TBT.
4. Smaller fixes: one shared `Intl.DateTimeFormat` for all cards; lazy hydration (`hydrate-on-visible`) for match cards, badge grid, leaderboard table and footer; modal code is `Lazy` and only mounts when opened; the toast library loads after the app is ready; `content-visibility: auto` on cards and footer; the tip page no longer refetches its tip on hydration (it used `await` in setup on both server and client: LCP 3.7 s, Perf 77, now `useAsyncData`: 93).
5. **The "regression" itself is mostly the host**: Lighthouse reports `benchmarkIndex` 1400-1650 for the earlier good runs (Perf 92-96, TBT 130-340) and 1030-1550 for later runs, and 619 for one run that scored Perf 76 / TBT 1217 with the same code. The test machine also runs an editor and other tools (CPU load 59-94% was observed), so scores here move by 10 points or more with host load. I could not get a quiet machine. Runs should be repeated on an idle host or CI before concluding anything about ±5 points.

Result (final build, 3-run medians, mobile, all pages re-measured after the last fixes). Perf target was >= 95 for every page; it was reached only on login and register in this environment:

| Page | Perf (3 runs) | LCP s | TBT ms | CLS | JS KB | A11y / BP / SEO | host benchmark |
|---|---|---|---|---|---|---|---|
| `/` | 88 (90, 87, 88) | 0.88 | 471 | 0 | 171 | 100 / 100 / 100 | 1474 |
| `/tips (150 tips, 12/page)` | 89 (88, 89, 95) | 1.13 | 433 | 0.002 | 171 | 100 / 100 / 100 | 1380 |
| `/tips/:id` | 86 (86, 84, 88) | 1.16 | 543 | 0.01 | 174 | 100 / 100 / 100 | 1343 |
| `/vip/pricing` | 85 (84, 85, 89) | 0.98 | 585 | 0.002 | 167 | 100 / 100 / 100 | 1390 |
| `/leaderboard (500 rows, 20/page)` | 92 (92, 90, 93) | 1.16 | 345 | 0.002 | 170 | 100 / 100 / 100 | 1362 |
| `/predictions (signed in)` | 89 (88, 91, 89) | 0.96 | 456 | 0 | 150 | 100 / 100 / 61* | 1319 |
| `/achievements` | 92 (93, 92, 88) | 0.95 | 351 | 0 | 147 | 100 / 100 / 61* | 1284 |
| `/dashboard` | 87 (85, 87, 90) | 0.96 | 510 | 0 | 167 | 100 / 100 / 61* | 1362 |
| `/profile` | 88 (88, 88, 86) | 0.96 | 490 | 0.012 | 170 | 100 / 100 / 61* | 1377 |
| `/auth/login` | 98 (95, 99, 98) | 1.12 | 160 | 0 | 150 | 100 / 100 / 69* | 1330 |
| `/auth/register` | 97 (94, 97) | 1.15 | 289 | 0 | 149 | 100 / 100 / 69* | 1305 |
| `/offline` | 92 (92, 92, 98) | 0.67 | 343 | 0 | 128 | 100 / 100 / 61* | 1091 |
| `/admin` | 89 (91, 88, 89) | 0.96 | 437 | 0 | 156 | 100 / 100 / 61* | 1273 |
| `/admin/tips` | 89 (93, 89, 84) | 0.96 | 443 | 0 | 159 | 96 / 100 / 61* | 1284 |
| `/admin/tips/pending` | 85 (79, 85, 90) | 0.95 | 580 | 0 | 155 | 98 / 100 / 61* | 1424 |
| `/admin/users (100 users)` | 89 (93, 89, 88) | 0.95 | 444 | 0 | 153 | 100 / 100 / 61* | 1453 |
| `/admin/vip-management` | 91 (93, 91, 89) | 0.95 | 366 | 0 | 152 | 96 / 100 / 61* | 1236 |
| `/admin/subscriptions` | 92 (94, 92, 86) | 0.96 | 352 | 0 | 157 | 100 / 100 / 61* | 1302 |

\* SEO below 100 on signed-in/admin/auth pages is deliberate (`noindex`, client-rendered private pages). Admin pages: a11y 96-98 on `/admin/tips`, `/admin/tips/pending`, `/admin/vip-management` (legacy markup: colour contrast, heading order), and the admin pages' contrast/heading-order problems are legacy markup and NOT fixed. The CLS seen on `/achievements` (0.65-1.3) and the admin tables (0.13-0.19) was the footer jumping as client-loaded content arrived; fixed by showing the footer on client-rendered private pages only after content settles (all pages now CLS 0 to 0.012). Also removed the footer's `content-visibility` (it caused a 0.65 shift) and the `opacity-70` that failed colour contrast on locked badges.

What blocks >= 95 (honestly): every page ships about 150-170 KB of JavaScript (Nuxt + Vue + router + pinia + axios + unhead + icon runtime) and under the simulated 4x CPU slowdown hydration plus the single first-layout task cost 400-650 ms of TBT; LCP (0.9-1.3 s) and CLS are fine. Cutting further needs structural work I did not do: replace axios with a small fetch wrapper (about 14 KB gzip), split the Nuxt/Vue entry further (islands / server components for the static marketing pages), and re-measure on an idle machine (the best earlier runs on a faster host state, benchmark 1400-1650, were Perf 92-96).
Slow-4G: Lighthouse's mobile preset already applies simulated slow 4G and 4x CPU; those are the numbers above. Admin pages reached 85-92 (target was >= 90).

## Refresh retry-storm fix (429/503)
`utils/refresh.ts`: a shared cooldown (localStorage `ssb.refresh.cooldown.v1`, read inside the Web Lock so every tab sees it) is recorded after a transient refresh failure. Wait = max(`Retry-After` (seconds or HTTP-date, capped at 5 min), exponential backoff 2 s..60 s with jitter). During the cooldown no backend call is made and the session is kept; the layout banner shows a live countdown. After 3 consecutive failures automatic retries stop ("blocked") until the Retry button, the `online` event or the tab becoming visible (these use `force`). 400/401/403 still log out cleanly and clear the cooldown. Ordinary idempotent API calls honour a short `Retry-After` (<= 10 s) once; longer ones surface the error. Tests: `tests/refresh-cooldown.test.ts` (15, incl. a 200-caller 503 storm producing <= 3 backend calls, cross-tab, recovery). Typecheck 0, Vitest 87/87. Production build was not re-run for this change.

## Dependency audit (non-breaking fixes only)
`npm audit --omit=dev`: **50 before** (7 critical, 19 high, 22 moderate, 2 low) -> **19 after** (0 critical, 6 high, 13 moderate). `npm audit fix` without `--force` only; package.json ranges untouched except one addition: `@nuxt/schema@3.21.11` as a devDependency. Reason: after the fix, npm hoisted `@nuxt/schema@4.7.1` (pulled in by `@nuxt/cli`) to the top level, Nuxt's generated tsconfig maps `@nuxt/schema` there, and `nuxi typecheck` failed with 7 errors in `nuxt.config.ts`. Pinning it to the installed Nuxt version keeps the types consistent. `@nuxt/icon` stays on 1.15.0 (v2 needs Nuxt 4). Everything still open needs a semver-major upgrade, so it was not forced:
- `nuxt` 3.21.11 is the newest 3.x; the advisories on `nuxt`, `@nuxt/nitro-server`, `@nuxt/vite-builder` and `@nuxt/schema` are fixed only in Nuxt 4.
- `unhead` / `@unhead/vue` 2.1.19 (via `parse5`) are fixed only in unhead 3 (Nuxt 4).
- `tar` (high, via `nitropack` -> `@vercel/nft` -> `@mapbox/node-pre-gyp`, which pins `^7`) is fixed in tar 8.
- The `svgo` / `css-select` / `css-what` / `domutils` chain comes in via `cssnano`, and the `archiver` / `readdir-glob` / `minimatch` chain via `nitropack`. Both are build-time tooling inside Nuxt.
Re-verified after `npm ci` from the new lockfile: build green, typecheck 0 errors, Vitest 89/89. Headless smoke (Node server, own ports 4810/4802, mock API) on home, tips, tip detail, pricing, login and dashboard: no console errors, no hydration mismatch, no CSP violation, SW active, nothing disallowed cached, installability errors `[]`, icons in the SSR HTML. Lighthouse (mobile, 3-run medians, results in `lighthouse/audit-fix`):

| Page | Perf | Runs | TBT | JS |
|---|---|---|---|---|
| Home | 82 | 82, 87, 80 | 761 ms | 158 KB (was 171) |
| Tips | 90 | 90, 94, 90 | 394 ms | 158 KB |

The host was heavily loaded during that run (benchmark index about 800 versus 1300-1650 earlier, live demo running, 13 errored runs discarded), so this run cannot confirm or rule out parity with the inspector's 96/99. Repeat on an idle machine.

## Deploying to Cloudflare Pages
Verified locally with `NITRO_PRESET=cloudflare-pages nuxt build` + `wrangler pages dev dist` (wrangler 4.20, the newest that runs on Node 22.17).
- **Output:** `dist/` contains `_worker.js/` (the Nitro worker), `_routes.json` (static files excluded from the worker), `_headers` (generated from routeRules: `sw.js` no-store, `/_nuxt/*` immutable, security headers) and `_redirects`. No `node:` imports in the worker.
- **Fixes needed for the Workers runtime (all small, already applied):**
  1. axios was bundled in its Node build for SSR (http adapter, agent-base), so every SSR page except the prerendered ones returned 500 (`nh.default is not a function`). `nuxt.config.ts` now aliases axios to its browser ESM bundle when `CF_PAGES` is set or the preset is cloudflare. The Node build is unchanged.
  2. The CSP plugin used `node:crypto`; it now uses Web Crypto plus `setResponseHeader`, so it runs on both runtimes without `nodejs_compat`.
  3. Kickoff dates rendered "Fri, 25 Dec" on workerd but "Fri 25 Dec" in Chrome, which caused hydration mismatches on `/tips` and tip pages. The string is now assembled from `formatToParts` and covered by a test.
  4. Personalised routes now send `Cache-Control: private, no-store`.
- **Local smoke result:** with these fixes the smoke on wrangler is clean: SSR 200 on public and personalised pages; robots and sitemap 200; brotli works; CSP header present; zero console errors, hydration mismatches or CSP violations on home, tips, tip detail, login, pricing and dashboard; SW active on scope `/`; offline page served with the network cut.
- **Edge caching:**
  - `/tips`, `/leaderboard` and `/vip/pricing` send `s-maxage` + `stale-while-revalidate`. They are rendered without any token, so their HTML is identical for every user.
  - Personalised pages send `private, no-store`, and no `s-maxage` appears on them.
  - Pages Functions responses are not stored by Cloudflare's CDN unless a cache rule says so. **Do not add a "Cache Everything" rule** for the site.
- **Pages project settings:**

  | Setting | Value |
  |---|---|
  | Framework preset | Nuxt.js |
  | Build command | `npm run build` (the preset is auto-detected; `CF_PAGES=1` enables the axios alias) |
  | Output directory | `dist` |
  | Root directory | `frontend` |
  | Node version | `NODE_VERSION=20.19` (matches `.nvmrc`; 22.19+ also fine) |
  | Compatibility date | 2024-11-01 or later |
  | Compatibility flags | none needed (no Node APIs used); adding `nodejs_compat` is harmless |

- **Environment variables** (set them for Production and Preview; Pages exposes them both at build time and at runtime):
  - `NUXT_PUBLIC_API_BASE`: backend URL **including `/api`**. Once the backend moves to DigitalOcean, set it to e.g. `https://api.<your-domain>/api` and redeploy. The preconnect hint and CSP `connect-src` are computed at build time, so a change needs a rebuild, not just a runtime edit.
  - `NUXT_PUBLIC_SITE_URL`: canonical, sitemap and OG base, e.g. `https://<your-domain>`.
  - Optional: `NUXT_PUBLIC_GA_MEASUREMENT_ID`, `NUXT_PUBLIC_ADSENSE_CLIENT`, `NUXT_PUBLIC_ADSENSE_TIPS_SLOT`.
- **Backend:** set the backend's `FRONTEND_URL` / CORS allow-list to the Pages domain(s), including the `*.pages.dev` preview URL if previews must call the API.
- **SSR proxy secret:** in Pages > Settings > Variables and Secrets, add `NUXT_SSR_PROXY_SECRET` as an **encrypted** (secret) variable for Production and Preview, with the same value as the API's `SSR_PROXY_SECRET` (at least 32 characters). The Nuxt server sends it as `X-SSR-Auth` with the visitor IP (`cf-connecting-ip`) as `X-SSR-Client-IP`, so the API rate-limits each visitor instead of Cloudflare's egress IP. It is private runtime config: never in the browser bundle, HTML or payload. Never prefix it with `NUXT_PUBLIC_`.
- **Custom domain:** add it in Pages > Custom domains, so Cloudflare issues the certificate. HSTS is sent with `includeSubDomains`; only add `preload` once every subdomain serves HTTPS. A separate API subdomain such as `api.<domain>` on DigitalOcean works with the current CSP (it uses the `NUXT_PUBLIC_API_BASE` origin).
- **Gotcha:** never build with a stale local `.output/` present. Locally it leaked an old prerender (wrong build id, 404 payloads) into `dist/`. Cloudflare builds from a clean clone, so this only matters locally.

---

# Redesign (design audit implementation)

Source: `success-project-test-artifacts/design-audit/DESIGN_AUDIT.md`, plus the owner's later direction (no coloured accent bars or stripes; fixture-list layout instead of floating cards; professional-designer bar). Hallmark's Floor applied in redesign mode: palette B and the owner's logo are kept, no theme was dealt, and no images were generated. Brand name everywhere: **Success Secrets Bet** (header, auth, footer, titles, meta, manifest, install prompt).

## Owner placeholders (do not invent; marked in the UI)
- Ghana responsible-gambling helpline: `[HELPLINE: owner to supply]` (footer, `/responsible-gambling`).
- Gaming Commission of Ghana licence status/number: `[LICENCE: owner to supply]` (footer, `/terms`).
- Home trust line: `[OWNER: confirm “results are never edited after settlement” before adding it]` (the owner is deciding whether settled tips get locked).

## Principles taken from leading football products (layout only; no branding or assets copied)
- **Fixture lists grouped by day, then competition** (FotMob, Sofascore, BBC Sport): `/tips`, home, dashboard and VIP tips render `TipsFixtureList`: a day heading, one panel per day, a competition sub-heading row, hairline-divided rows.
- **A fixed time/state column and team rows with the score on the right** (Sofascore, OneFootball): `TipsFixtureRow`. Kickoff in tabular figures + "GMT", "Live" once started, "FT" when settled. The score is in bold condensed tabular figures, the winning side at full weight, the loser muted. The outcome is a word ("Tip won / Tip lost / Void"), not a colour stripe.
- **Restrained colour, typography carries hierarchy** (The Athletic, BBC Sport): navy brand and neutrals. Green appears only for "won", in small text or score form. Gold is used only on navy (VIP label, lock, VIP band, gold button).
- **Dense but calm data tables** (Sofascore/FotMob league tables): leaderboard and admin tables use a sticky header band, 44 to 48px rows, right-aligned tabular numbers and sentence-case heads.
- **Honest form guide** (football "form" convention): `TipsFormStrip` shows W/L/V for the last 10 settled tips. The counts sentence comes from the same lists (`utils/trackRecord.ts`, unit-tested). There is no percentage below 30 settled tips.

## Design system changes
- **Type:** IBM Plex Sans 400/600 for UI and body, Barlow Condensed 700 only for page and section headings, day headings, scores and figures (plus the wordmark). All three are self-hosted latin woff2 under `app/public/fonts/` with OFL licence files, `font-display: swap`, metric-adjusted local fallbacks, and only Plex 400 preloaded. `font-synthesis: none`; three weights in total.
- **Tokens added** (palette B kept): `--line-strong` (field edges at 3:1 or better, fixing WCAG 1.4.11), `--surface3` (admin table header band), `--scrim`, `--mask`, `--ring-default`. The focus ring follows the band it sits on (white on the navy hero).
- **Shape:** small radii (10px panels, 8px controls, 4px tags), no card shadows, one border weight. The pill radius is kept only for the bottom-nav lozenge.
- **Removed:** the 4px result rail, the green line under the hero, every left or top accent border on banners, cards, stat cards, plan cards and alerts. Also removed: the hover lift, tracked uppercase labels, the eyebrow, icon-in-coloured-coin tiles, "How it works" tiles, `transition-all`, US dates and "1 days".
- **New components:** `tips/FixtureRow`, `tips/FixtureList`, `tips/FormStrip`, `billing/PastDueBanner`, `admin/PageHeader`, `admin/StatCells`, `admin/ConfirmDialog`, `admin/UserDrawer`, `admin/TipForm`, `layouts/admin.vue`. `tips/MatchCard.vue` was deleted (replaced by FixtureRow).
- **Formatting:** `utils/format.ts` (GMT, day-month, countdown, pluralisation, `formatMoney` from pesewas). Unit tests: `GHS 50` / `GHS 500` / `GHS 4,000` / `GHS 1,250.50`.

## Pages
- **Home (landing):** navy hero with a 7-word headline, one sentence and two actions; the real next free tip as a fixture row beside it. Then the record (form strip + counts), upcoming free tips (fixture list), predict-and-rank with a real leaderboard excerpt, a navy/gold VIP band with real plan prices, and a short trust line.
- **/tips:** compact navy masthead and one chip row (Today, Tomorrow, This week, All dates, Results, Filters with a count). Status, access and league filters sit in a sheet, and all state lives in the URL. The fixture list is grouped by day and competition. On desktop a sticky rail holds the record and VIP.
- **Tip detail:** scoreboard header (40px badges, score in condensed figures only when settled), a pick/odds/market grid, and "Why this pick" with a 65ch measure. A sticky full-width "Predict this match" sits above the bottom nav on mobile. Breadcrumb.
- **Locked VIP:** a navy/gold panel with the real cheapest plan price; locked rows read "VIP pick" with a lock.
- **Pricing:** three plans up front, with the longer plans behind a disclosure. Per-month figures are derived, not "save x%". "Recommended" appears only on the owner's `isPopular` plan.
  - Checkout is a navy/gold panel with radio gateways and a trust list. The coordinator's **new-tab checkout is kept unchanged**: the tab opens synchronously in the click, the reference is stored in localStorage too, and the panel offers Reopen / I’ve paid / Change plan.
  - **Crypto** is disabled for plans below the NOWPayments USD 5 floor. The rule is a configurable price floor (`NUXT_PUBLIC_CRYPTO_MIN_MINOR_GHS`, default GHS 75), not the plan code, with the note "Crypto is available on plans from Monthly VIP".
- **Dashboard:** greeting with the user's own unmasked name, level chip, streak and a thin XP bar. "Your next matches" (unpredicted open tips) comes first, then one stat strip, a one-line check-in, and membership (VIP or past due) or a VIP band. The duplicate link cards are gone.
- **Past due:** `PastDueBanner` on dashboard, profile and VIP tips. The profile plan reads "Monthly VIP (payment due)", and "Update payment" replaces "Go VIP".
- **Predictions:** "Correct / Wrong / Awaiting result" vocabulary (new `StatusPill kind="prediction"`), a summary line, and match date instead of creation date. The list has hairline dividers.
- **Achievements:** each badge has its own Lucide icon (mapped from the backend's `icon`). Unlocked badges come first on a navy/gold medallion; locked ones are compact, with a small lock and real progress from the user's stats ("2 of 3").
- **Leaderboard:** masthead, podium for the top 3 (medal icons), "=3" ties, sentence-case heads, tabular points, and a sticky "You #7" bar.
- **Profile:** a sticky section nav (Account, Membership, Notifications, Security). Membership is navy/gold for VIP with one primary action. Notification toggles are real switches. Sessions show a device icon, "Chrome on Windows", last used and "This device". "Sign out everywhere" is a quiet red button.
- **Predict modal:** a match header with team rows, a segmented control (Tip wins / Tip loses / Void), score rows with team names, and −/+ steppers (44px).
- **Header and footer:** the active nav item has an underline. Profile and sign-out moved to an account menu. The mobile bottom nav shows Today / My calls / Ranks / Me when signed in, with an active lozenge. The footer has 2-column links, 18+ and the placeholders. The mobile header shows the logo only, with a "Join" button.
- **Auth, legal, error:** navy masthead with 18+ on auth pages, "Last updated" on legal pages, a segmented email/phone control on register, and specific error copy on the 503 page.

## Admin (rebuilt)
`layouts/admin.vue` gives admin its own shell: a 48px top bar, a 208px sidebar at 1024px and up, and a scrolling tab strip on phones. There is no public footer or bottom nav, light and dark mode use the same tokens, and `.light-scope` is gone.
- **Overview:** stat cells, "Needs attention" (tips past kickoff still pending with Settle, tips in the next 24h without reasoning, payment-due pointer) and a recent-tips table.
- **Tips:** search plus status/type/kickoff selects in the URL (no Apply button), a dense table on desktop and two-line rows on phones, and edit/delete icon buttons. Delete needs typing DELETE.
- **Settle:** one row per tip, oldest past-kickoff first. Each row has a Won/Lost/Void segmented control (only Void before kickoff), score inputs, notes behind a disclosure, and a confirm before settling.
- **Create/Edit:** a two-column form with a live public fixture-row preview and a sticky save bar. Kickoff is entered in GMT. Odds are empty by default with decimal input. Edit has a typed delete.
- **Users:** search, table and phone list. A right-hand drawer has Profile (copy ID instead of showing the UUID), Roles (switches + confirm), Membership (grant by plan with a note, revoke with a required reason) and Audit trail (timeline).
- **Subscriptions:** VIP stat cells, "Check expired VIPs" with a result toast, and member search opening the same drawer.
- **VIP (legacy):** kept, restyled, and pointing to the new flow; the owner must approve removing it.
- `grep -E "(gray|blue|red|green|yellow|purple|orange|amber|indigo)-[0-9]" pages/admin` returns nothing.

## Verification
- `npm run build` green, `nuxi typecheck` 0 errors, Vitest **96/96** (new: money formatter, track record counts vs strip, GMT formatting, fonts cached by the SW).
- **Hallmark sloplint**, source (`design-audit/sloplint-source-after.txt`): **0 FAIL, 0 REFLEX** (before: 33 FAIL, 1 REFLEX). 7 WARN remain:
  - 5 are "long clickable label" on list rows that already truncate.
  - The other 2 are a straight quote inside a JS string in `error.vue` and a NOTE about the hero sentence length on pricing.
- **Hallmark sloplint**, rendered (mobile/laptop renders through puppeteer):
  - `/`: **0 FAIL, 0 REFLEX**, 2 WARN (`sloplint-rendered-after-home.txt`): the screen near the footer has 92 words against the 80-word budget, and there are "3 sections" because the client-loaded sections are counted before data arrives.
  - `/tips` and `/vip/pricing` with `--scope app`: **clean** (`sloplint-rendered-after-app.txt`).
  - Before: 7 FAIL, 10 REFLEX.
  - The fixture lists, the hero next-tip panel, the leaderboard and the plan grids carry `data-slot`, because they are the product itself, not copy.
- **Smoke:** every page in the after-set was opened in headless Chrome (guest, signed-in and admin, at 390 and 1280 px, light and dark) with zero console errors, zero CSP violations and zero hydration warnings. The one exception: `/tips/vip` logs a 404 because the mock API has no `/tips/vip` route.
- **Screenshots:** `design-audit/after/` holds 138 PNGs named `<role>-<page>-<width>-<theme>.png`, plus `-viewport` and `-viewport-end` shots at 390 px. The viewport shots prove that the bottom nav seen part-way down full-page mobile captures is a capture artifact, and that page bottom padding keeps it clear of content.
  - Progress snapshots are in `design-audit/after/progress/`.
  - Data: a mock API with realistic fixtures and the real plan prices (Daily GHS 50, Monthly GHS 500, 3 months GHS 1,000, 6 months GHS 2,000, Annual GHS 4,000).
- **Lighthouse** (redesign, mobile preset, 3-run medians, production build on port 4810, mock API, `lighthouse/redesign/`):

  | Page | Performance | A11y | BP | SEO | LCP | CLS | TBT |
  |---|---|---|---|---|---|---|---|
  | `/` | 98 | 100 | 100 | 100 | 0.78 s | 0.017 | 166 ms |
  | `/tips` | 98 | 100 | 100 | 100 | 1.08 s | 0.033 | 166 ms |

  - JS transferred went from 171 KB to 179 KB.
  - Fonts add about 69 KB of woff2, of which only Plex 400 is preloaded.
  - The binary audit "label-content-name-mismatch" (fixture link names) found in that run is fixed in code: the accessible name now starts with the visible team names. It was not re-measured.
  - The `/tips` "errors-in-console" in that run comes from the mock API's 401 responses for a guest.

## Backend asks surfaced by the redesign
- `teasers` for locked VIP rows (match, league, kickoff only).
- A settled-results endpoint for VIP tips, for a VIP form strip.
- Badge progress from the API (the frontend currently derives it from stats).
- A subscriptions list by status (for the admin Subscriptions table).
- Bulk tip actions.

---

# Design critique fixes (DESIGN_CRITIQUE.md)

Wired to the backend fix round:
- `/users/me` now returns `hasVipAccess` and `subscription {status, currentPeriodEnd, accessEndsAt, inGrace}`.
- Leaderboard rows carry a competition `rank`, `position` and `tied`.
- Sessions carry `isCurrent` and `deviceLabel`.
- Preference defaults are on, with quiet hours 22:00 to 08:00.

## Must-fix
- **M1 done.** `utils/trackRecord.ts` `loadRecord()` rejects if ANY of the three lists fails; there is no per-status catch, so a failed request is never shown as zero. A new shared `tips/RecordPanel.vue` shows "The record could not load. Try again" on error. Tests cover one list failing (the record rejects) and counts matching the strip.
- **M2 done.** The panel is titled "Free tips record" everywhere (home, /tips rail, pricing), or "All tips record" for an active VIP, who sees every tier.
- **M3 done.** `utils/ranking.ts`:
  - It uses the API's competition `rank` with `tied` ("=3, =3, 5") and sorts by `position`.
  - For an older API sending only ordinal ranks, it falls back to sharing the best rank among tied points.
  - Applied to the leaderboard table, the medals, the podium (dropped when the top places tie), the sticky You bar and the home excerpt.
  - The dashboard all-time rank shows the API figure as given.
  - Tests cover both API shapes.
- **M4 done.** `auth.hasActiveVip` prefers `user.hasVipAccess`; `auth.inGrace()` reads `user.subscription`. VIP tips and tip detail show only the single "Update payment" banner for a past-due member and never the paywall. A member in grace sees VIP content plus the banner. If the API still refuses, the copy reads "VIP picks are paused until your payment goes through".
- **M5 and M6 done.** `FixtureRow` sizes to its container (`.fx-panel { container-type: inline-size }`, a 34rem breakpoint) instead of the viewport.
  - Narrow rows: time | teams | a compact stack of the pick chip (text-xs, truncated, full pick in the title) over a text-style "Predict" with an accessible name ("Predict Arsenal versus Chelsea", 44px hit area). There is no column of bordered buttons.
  - Wide rows: one line, with the team column capped at 22rem so the score sits beside the names (S7).
- **M7 done.** The headline plans are chosen by duration (1 day, 1 month, 3 months). Every other plan, including any test plan, goes behind "Longer plans". Buttons read "Choose daily / Choose monthly / Choose 3 months", or "Monthly VIP selected" once chosen. Per-plan bullet copy was removed, and `data-slot` was removed from the plan grids.
- **M8 done.**
  - The type switches are off and disabled (50% opacity, `aria-disabled`) until this device has a push subscription, with the note "Turn on notifications for this device to change these".
  - The copy explains that every type is on by default once enabled, and that nothing arrives during quiet hours.
  - "New VIP tips" is shown only to VIP members.
  - Quiet hours stay visible and editable before enabling, with the line "Notifications that fall inside these hours are held until they end". UTC is shown as "GMT (Accra)".
- **M9 done.**
  - Sessions show `deviceLabel` ("Other app or browser" for unknown agents) and "This device" only when `isCurrent`/`current` is true, never guessed. The current session is listed first and has no Revoke button.
  - The IP appears only in the row's tooltip. Revoke is a quiet red text button, and the list is limited to 3 rows with "Show all N sessions".

## Should-fix
- **S1 done.** `formatPick()` turns stored picks into sentence case for display only ("Both teams to score"), keeping BTTS, 1X2 and all-caps team codes as they are. It is used in the pick chip, tip detail and the predict modal. Tip detail hides "Market" when it only abbreviates the pick. Tests added.
- **S2 done.** The hero minimum height was removed (`lg:py-20`, `text-6xl`), and the next-tip panel shows a real "Kicks off in …" countdown.
- **S3 done.** "See every result" is a separate link with a chevron after a gap.
- **S4 done.** New `--band` token: the navy band is kept in dark mode (24 36 82).
- **S5 done.** The past-due and verify-email banners are `bg-surface border` with an amber icon, no fill and no stripe. On mobile the button stacks full width. When a member is past due, only the past-due banner shows.
- **S6 done.**
  - VIP tips: upcoming first (soonest first), then "Results" (newest first), without the crown on every row.
  - Admin overview recent tips: newest created first.
  - Not done: the admin tips list still uses the API's order.
- **S7 done.** Covered by the container layout above.
- **S8 done.** Achievements: unlocked badges are a row of 56px navy/gold medallions with names; locked badges are a hairline list with a progress bar and "59 of 10,000 XP".
- **S9 done.** Profile sections are separated by hairlines instead of cards. The heading icon was removed. Payment status reads Paid / Pending / Failed in semantic colour, with right-aligned tabular amounts.
- **S10 done.**
  - The pick cell is full width.
  - "No write-up for this pick." appears when there is no reasoning.
  - A "More tips on {day}" list and "Back to all tips" are added.
  - The breadcrumb reads "VIP tips > Home v Away" for VIP tips.
  - Pills read "Tip won / Tip lost / Void".
- **S11 done.** The signed-in bottom nav is Today / My calls / Ranks / VIP / Me; Today highlights only on `/tips`. Admins land on `/admin` after login.
- **S12 done.** The wordmark shows from 360px.
- **S13 done.**
  - The paywall eyebrow is gone (the lock sits inline in the H2).
  - The copy reads "VIP picks come with odds and the reasoning behind each one".
  - The VIP tips H1 crown uses `text-fg`.
- **S14 done.** The register form has a fixed "+233" prefix (a leading 0 is stripped) and the required asterisk on the password fields.
- **S15 partly done.** The admin users table shows "VIP ended {date}, may be in payment grace" for lapsed members. The user list API does not expose subscription status, so a precise "Payment due" pill needs that field. Grant note and revoke reason are already separate (revoke requires a reason).
- **S16 done.** "Today" includes earlier results from today. Its empty state says "Nothing scheduled for the rest of today" with a "See tomorrow" button.
- **S17 done.** XP is the single unit (leaderboard, home, You bar, podium).

## Nice-to-have
- **Done:**
  - N1: XP bar label only.
  - N2: 404 numeral in Barlow Condensed.
  - N3: credit-card icon on the payment trust line.
  - N4: no preselected prediction; submit stays disabled until a choice is made.
  - N5: team-code placeholders in settle score inputs.
  - N7: the admin tab strip already uses the chip-scroll mask.
  - N8: borderless podium at 72/88/64px, dropped when the top places tie.
  - N9: footer links at 40px.
  - N10: email shown in the account menu.
- **Not done:**
  - N6: the admin search filters by league only (the API's filter).
  - N11: split date/time kickoff inputs.

## Also
- `overflow-x: hidden` now precedes `overflow-x: clip` on html and body, so iOS Safari before 16 cannot scroll sideways.
- The owner's runtime-config helpline/licence change is untouched, and no placeholders were reintroduced.

## Verification
- `npm run build` green, `nuxi typecheck` 0 errors, Vitest **109/109**.
- **Sloplint, default settings.** Source: **0 FAIL**, 7 WARN, 1 NOTE (`design-audit/after-fixes/sloplint-source-default.txt`). Rendered on `/`, `/tips` and `/vip/pricing` against my build on port 4810 with the mock API: **0 FAIL**, 7 REFLEX, 4 WARN (`sloplint-rendered-default.txt`).
  - The FAILs fixed were: the pricing word budget (trimmed checkout copy, record panel moved below checkout), button and link wraps, and a heading token.
  - The data-slot exclusion on plans was removed. REFLEX 79 (dead space under the masthead) is fixed: page roots are now `<article>` and content sits in sections.
  - REFLEX 59 (section gap) is fixed on home and pricing but still fires on `/tips`.
  - Remaining REFLEXes: 44c (hero shorter than the screen) on all three pages, 77 (thin sections) on home, and 59 plus 78 (section-head size) on `/tips` and 78 on pricing. 44c on home follows the critique's own S2 request for a shorter hero. The others are landing-page composition rules applied to app screens (compact masthead, 20px day headings); with `--scope app` those pages are clean.
- **Smoke:** headless Chrome on every captured page and role (guest, free, lapsed past-due, admin) at 390 and 1280, light and dark, logged no console errors, CSP violations or hydration warnings.
- **Screenshots:** 114 in `design-audit/after-fixes/`, including `-viewport` and `-viewport-end` mobile shots.
- **Data:** a mock API mirroring the new backend shapes (ties 90/50/28/28/5, a past-due member in grace, a "Crypto test" plan, sessions with `isCurrent`).

## Polish round

- Admin users list and drawer: membership pill from `subscription { status, currentPeriodEnd, accessEndsAt, inGrace }` ("Payment due", "in grace until <date>" or "access ended <date>"); falls back to `isVip`/`vipExpiresAt` when the field is absent (`components/admin/MembershipCell.vue`).
- Admin tips: default sort is pending by kickoff ascending, then settled by most recent; sortable Match / Odds / Status / Kickoff headers (`?sort=key:asc|desc`, `aria-sort`).
- Badges, privacy and notification copy say "XP" consistently.
- Fixture rows in narrow containers: team names use the full width and wrap instead of truncating; the pick and odds chip and a light inline "Predict" control (44px tap target, accessible name) sit on their own line. Rows measure 92px under iPhone 12 emulation (390x844, DPR 3, iOS Safari UA). Wide layout unchanged.
- Service worker: retries a failed navigation once; the fallback page says "The site did not respond" (with a Try again link back to the same page) when the device is online, and "You are offline" only when it is not.
- Notification devices row split into Added / Last delivery lines with a device-type icon; dashboard membership strips wait for a verified session; pricing "Longer plans" button meets the tap-target size.

## Tips filters

- `/tips` and `/tips/vip` share one browser (`composables/useTipBrowser.ts`, `components/tips/BrowseFilters.vue`, `components/tips/LeagueList.vue`):
  Upcoming | Results tabs (ARIA tabs, arrow keys), a day strip (All, Today, Tomorrow/Yesterday, named days; empty days muted from facet counts) with a date picker limited to the tab's range, a sticky bar (league popover on desktop, Free/VIP, team search; on phones search + a Filters sheet), Results quick chips (All / Won / Lost / Void), removable active-filter chips, the tip count (live region) and Clear all. Everything applies at once.
- API: `GET /tips` with `view=upcoming|results`, one UTC day as `startDate=endDate`, `status` only inside Results, `search` (2-60 characters); `GET /tips/facets` for league counts and per-day counts. If `search` or facets are not available, the page falls back to client-side search on loaded tips and unmuted days.
- URL keys: `tab=results`, `day=YYYY-MM-DD`, `league`, `access=free|vip`, `q`, `result=won|lost|void`; defaults are omitted. Legacy `view`, `date` and `status` links still work. Discrete changes push history (back works); search typing replaces it.
- Team search: 300 ms debounce, from 2 characters, clearing/Escape reset at once, Enter applies at once, the newest request wins (older ones are aborted and ignored), the current list stays on screen with an inline spinner while loading, and an empty result says `No tips match "<term>"` with Clear search.
- Empty states suggest the nearest day that has tips. Load more resets when filters change.
- Tests: `tests/tip-filters.test.ts` (URL and API mapping for each tab, day, date picker, league, access, search and combinations) and `tests/search-input.test.ts` (debounce, minimum length, clear, Enter/Escape, stale responses; fake timers).

## QA fix round

- Track record: one call, `GET /tips/record?access=free|all&limit=10` (`utils/trackRecord.ts` `recordFromApi`, `composables/useTrackRecord.ts`); a malformed or failed response shows the error state, never zeros; cached for a minute across pages; 404 falls back to the old per-status lists.
- Tips browser: day counts refetch only when tab, league, access, search or result change (debounced 250 ms, cached 60 s); league counts only while the picker is open; the list being shown keeps its own filters while the next one loads (no "0 tips" flash).
- Errors: `utils/errors.ts` maps 429 to "Too many requests right now. Please wait N seconds and try again." (from Retry-After), hides server internals and 5xx text. The API plugin records Retry-After on every 429 and holds back reads during short waits.
- SSR: on server-side API calls only, `X-SSR-Auth` (private runtime config `ssrProxySecret` from `NUXT_SSR_PROXY_SECRET`) and `X-SSR-Client-IP` (`cf-connecting-ip`, else first X-Forwarded-For, else socket) are sent (`utils/ssr.ts`, `plugins/api.ts`). Never sent from the browser; `tests/ssr-headers.test.ts` checks the config is private and the browser bundle has no header code. Documented in `.env.example` and the Cloudflare section.
- Dialogs: `composables/useFocusTrap.ts` (focus in, Tab trap, Escape, focus return, scroll lock, nested stack) used by `UiModal` and the admin user drawer.
- Predict modal: no Void call (API accepts win/lose only). League filter sends the picker's exact name (free text goes in `search`). Consent banner publishes `--consent-offset` so the tip page's sticky Predict bar sits above it on phones.
- Theme: Light / Dark / System menu (System default, stored as no value), no-flash script updated.
- Admin drawer: loads `GET /users/:id` (roles + subscription with `planName`) on open and after grant/revoke. Membership tab shows plan, status, period end and grace; updates right after grant/revoke; Revoke only when there is a live subscription. Users list keeps the drawer on the refreshed user. MembershipCell shows the period end for active plans (grace end only when past due).
- Admin create tip: pick suggestions rank full-time markets first, a chosen market is kept, and names used by several markets get a Market select (`utils/picks.ts`).
- VIP tip detail: renewal-failed banner for members in grace.
- Verified with `success-project-test-artifacts/misc/qa-fixes-check.mjs` (31 checks: call counts, focus management, consent overlap, theme, 429 text, admin membership, pick markets, SSR headers); screenshots in `qa/fixes/`.

## Admin posting tools

Plan: pure helpers in `app/utils/tipDrafts.ts` (quick-post parser, draft validation, create payloads), `app/utils/settle.ts` (suggested result from score + pick), `app/utils/idempotency.ts`; combobox autocomplete `components/admin/ComboInput.vue`; quick-post on `/admin/tips/create`; bulk grid `/admin/tips/bulk`; duplicate + scheduled publishing; bulk settle on `/admin/tips/pending`. Endpoint names are provisional (see `useApiServices.ts` `adminTips`) until the backend shapes are final.
- Done so far: utils/tipDrafts.ts, utils/settle.ts, utils/idempotency.ts (+ tests/posting-tools.test.ts), composables/useAdminPosting.ts, components/admin/ComboInput.vue, components/admin/DraftCard.vue. Next: quick-post page, bulk grid, duplicate/schedule, bulk settle.
- Done: quick post (components/admin/QuickPost.vue on /admin/tips/create, Quick post | Full form tabs; full form has Publish now/Schedule and ?from= duplicate), bulk grid /admin/tips/bulk (desktop table, phone cards). Next: list duplicate/scheduled, bulk settle.
- Done: Duplicate (list rows, edit page -> /admin/tips/create?from=id), Scheduled section + pill in admin list (change time, publish now), edit page change/cancel schedule, bulk settle with suggestions (pending.vue), shared scheduleProblem helper. Removed the coloured active bar in the admin sidebar (design rule).

Summary (all under `/admin`, palette B light/dark, keyboard and screen-reader friendly, phone-first sticky actions):
- **Quick post** (`/admin/tips/create`, tab "Quick post"): one tip per line, e.g. `Arsenal v Chelsea, home win, 1.85, Sat 15:00[, league][, vip]`, or paste many lines. A live, editable card per line with problems listed and fields marked; the league is filled from a team's history; Free/VIP default; Publish now or Schedule. The draft text survives a reload (sessionStorage).
- **Bulk grid** (`/admin/tips/bulk`): kickoff, home, away, league, pick, market, odds, VIP, publish at. Tab/Shift+Tab, Enter adds a row, paste from a spreadsheet fills from the focused cell, per-row checks. On phones each row is a card.
- **Publish** is one request with an `Idempotency-Key`: double clicks share one request and a retry of the same content reuses the key. Rows the server rejects stay, with its message.
- **Autocomplete** (`components/admin/ComboInput.vue`, WAI-ARIA combobox) for teams (with usual league), leagues and picks (with market).
- **Duplicate** from the admin list and the edit page into the full form (kickoff cleared). **Scheduling**: publish time in the full form, quick post and grid; "Scheduled" section and pill in the admin list with Change time / Publish now; the edit page can move or cancel a schedule.
- **Bulk settle** (`/admin/tips/pending`): scores per row, a suggested result for common full-time markets (`utils/settle.ts`), override, "Settle N tips" with a summary, per-row results and errors.
- Endpoints (`useApiServices.ts` `adminTips`, all admin only): `POST /admin/tips/parse` (quick post: the server reading replaces the instant local preview 600 ms after typing; low-confidence fields become "Check the ..." warnings), `POST /admin/tips/bulk {idempotencyKey, partial: true, tips}` (replays return the first result; 409 shows "already being published"), `GET /admin/autocomplete`, `POST /admin/tips/:id/duplicate`, `PATCH /admin/tips/:id/schedule {publishAt|null}`, `POST /admin/tips/settle-bulk` (dryRun for suggestions, then a confirmed status per row). Scheduled tips come from `GET /tips` (a future `publishAt`). A scheduled single tip from the full form goes through the bulk endpoint. Fallbacks on 404: single creates, local history suggestions and parser, per-row settle.
- QA re-test leftovers: one market order everywhere (`utils/picks.ts` `marketRank`: Full Time first, then over/under goals, BTTS, double chance, draw no bet, others; team, half-time and prop markets last) in QuickPickSelector and the posting tools' pick autocomplete; the admin user drawer returns focus to the opener row after a grant even though the list re-renders (`useFocusTrap` `returnTo` looks the row up again by `data-user-id`). Tests: `tests/posting-leftovers.test.ts`.
- Tests: `tests/posting-tools.test.ts` (parser preview mapping, validation and scheduling checks, grid paste, settle suggestions, idempotent submit). Checks and screenshots: `success-project-test-artifacts/misc/posting-check.mjs`, `posting-tools/`.

## Posting tools QA fixes

- H6: `formatPick` maps legacy codes (1/X/2, 1X/X2/12, O2.5/U1.5, GG/NG, BTTS) to labels and `formatMarket` maps market codes; used on every pick display (public list, tip detail, predict modal, admin list and overview, settle page, preview cards). Settle suggestions read codes as labels.
- H5: one canonical vocabulary (`utils/picks.ts` `CANONICAL_MARKETS`, `CANONICAL_PICKS`); the parser and grid write it; correct score keeps its score.
- H1 hint lists only supported formats with examples; local parser: x between teams, [league]/(league), #vip, Dec 28; impossible times are 'not valid'. H2 typed teams kept, server alternatives as 'Did you mean' chips, New team badge, review blocks publish. H3 edits drop stale server notes (mergeCardIssues). M4 card edits keyed by line text. H7/H4 full form: Home/Away fields (autocomplete), shared validation, past kickoff blocked on create, GMT readback. H5 canonical market selects in form, cards, grid; canonical picks merged into the full-form pick list (M8); M5 duplicate pick shows. M7 44px targets. Lows: settle double click guarded, focus to membership heading after grant/revoke, 404 status for hidden tip detail.

Final API alignment (backend `markets.ts`):
- Picks are shown exactly as stored (readable labels: `Home win`, `Over 2.5`, `Both teams to score: Yes`, `Home (draw no bet)`, `2-1` ...). `formatPick` only translates legacy codes (the backend's DISPLAY_FALLBACK list); `formatMarket` maps market codes. The parser, grid paste, pick lists and settle rules use the same labels and market names (`Full Time`, `Full Time Goals`, `BTTS`, `FT Double Chance`, `DNB`, `Correct Score`), in one order with Full Time first. Copying or editing a tip with a legacy code turns it into the label.
- Quick post: server `suggestions [{field, value, score}]` for home, away and league become "Did you mean" chips; keeping a typed name parses that line again with `acceptNewNames: true`; `needsReview` without suggestions offers "Use the names as typed". Lines needing review cannot be published.
- Errors: API 400 messages are shown as sent (not two different teams, past kickoff, settling before kickoff, hiding a tip with predictions). A 409 for a reused batch key with different tips says the batch was already submitted and starts a new batch.
- Hint: commas, semicolons, a bar or a spaced dash separate fields; a dotted number is odds; a time needs a colon, am/pm or a day word (the local reader follows the same rules).
- Hydration mismatch on `/tips` (QA Low): cached pages hydrate from a separate `_payload.json`, which was not cached while the HTML was (60 s), so a tip posted in between made them disagree. The payload URLs now have the same `swr` rules as their pages. `HYDRATION_DEBUG=1` at build time prints Vue's mismatch details for diagnosis.
- Tests: `tests/posting-tools.test.ts`, `tests/posting-leftovers.test.ts`, `tests/pwa.test.ts` (labels). Checks: `misc/posting-fixes-check.mjs` (17 checks), regression `misc/posting-check.mjs`; screenshots in `posting-tools/fixes/`.
- Re-check fixes: (NEW-1) the fixed bottom action bar covered the home 'Did you mean' chip at 1280x800, so the first click hit the bar; pages with an action bar now reserve scroll space below it (html:has(.action-bar) scroll-padding-bottom), also keeping focused controls visible. (NEW-2) utils/tipDrafts lineReview: a line is publishable once every flagged name is resolved by a chosen suggestion; 'Use the names as typed' only for flagged names without a suggestion; server notes about resolved names clear. Verified against the demo API (local CORS proxy, misc/probe-dym.mjs) in both orders.

# Partner promotions (1xBet, Fansport, Melbet) and ad slots

Built against `backend/PROMOTIONS_API.md`. Everything is native: rows and hairlines in the existing type and tokens, no cards, no coloured bars, no placeholders. A placement with no partner renders nothing (no box, no reserved space). Logos come only from the admin upload (served by the API) with explicit width and height from the stored pixel size.
- **Shared:** `utils/promotions.ts` (placements, VIP rule, list-row rule, URL safety, response normalising, batched view reporter, admin form checks), `composables/usePromotions.ts` (`usePromotions(placement)`, `usePromoViews(el, items)`), `types/promotions.ts`, API wrappers `promotions` and `adminPromotions` in `useApiServices.ts`. Links are `absolute(clickUrl)` built from the ORIGIN of `NUXT_PUBLIC_API_BASE`, with `rel="sponsored nofollow noopener" target="_blank"`. Views: IntersectionObserver (50% visible), each (partner, placement) once per page view, batches of up to 20 after 2 s or on page hide, `fetch` with `keepalive` (no sendBeacon, per the contract).
- **Components (`components/promo/`):** `PartnerLogo`, `PromoMeta` ("Sponsored"/"Ad" · 18+ · T&Cs apply · Play responsibly, linking to `/responsible-gambling`), `CopyCode` (copy button, polite live-region confirmation), `TipBetLine` (tip page, under the pick, up to 3 partners, SSR), `OfferStrip` (home after the track record, dashboard below the stats), `FooterPartners` (greyscale until hover/focus), `SponsoredRow` (fixture-row grid), `BookmakerRow`.
- **Fixture lists:** wide rows (container ≥ 34rem) on open tips get a small "Bet at <partner> AD" link (one shared `tip_line` request per list, phones do not request it) and one disclosure line under the list. At most one sponsored row, after the 8th fixture, only in longer lists, only when the API returns a `list_row` item (it returns none unless the admin switch is on) and never for VIPs. `:promos="false"` opts a list out (VIP teasers, the tip page's same-day list).
- **`/bookmakers`:** SSR'd comparison (stacked on phones, aligned columns from 768 px), disclosure paragraph first. Route rule `cache: { swr: true, maxAge: 60, varies: ["cf-ipcountry"] }` (and its `_payload.json`): the cache is keyed per visitor country and the header survives into the cached render, so the offers match the visitor's country (checked: GH and NG get different HTML). Linked from the footer, the mobile menu and the account menu; in the sitemap.
- **SSR country:** `utils/ssr.ts` forwards `cf-ipcountry` as `X-SSR-Client-Country` (with the SSR secret only).
- **VIP:** home, dashboard and list rows are neither requested nor rendered for `auth.hasActiveVip` (the API applies the same rule when a token is sent); VIPs keep the tip line, the bookmakers page and the footer logos. The AdSense slot (`ui/AdSlot.vue`) is hidden for VIPs and now carries an "Ad" label. AdSense usually refuses gambling sites (note in `.env.example`).
- **Admin `/admin/promotions`** (nav "Promotions"): partner rows with logo, status (Live / Scheduled / Ended / Off), placements, countries and weight; active switch; up/down reordering (announced in a live region); `AdminPartnerDrawer` with logo upload (PNG/JPEG/WebP, magic bytes, ≤ 200 KB, 16-2000 px checked before upload; preview on both backgrounds; friendly 413 message), fields mirroring the API validation, `AdminCountryPicker` (names or ISO codes, chips), placement checkboxes, GMT start/end, weight, delete with typed confirmation; settings switch for the sponsored list row; 7/30-day stats (totals + partner × placement table).
- **CSP:** `img-src` also lists the API origin (production is already covered by `https:`; this lets an http API in a local demo show logos).
- **Copy:** affiliate disclosure in `terms.vue` (section 5), `privacy.vue` (click logging, hashed visitor id, no raw IP stored), `responsible-gambling.vue`.
- **Tests:** `tests/promotions.test.ts` (normalising, URL safety, VIP hiding, AdSense visibility, list-row rule, view batching and transport, logo checks, admin form rules, SSR country header, markup rules).
- **Checked** (production build on :3483, mock API on :3482, headless Chrome at 390 px and 1280 px; screenshots in `success-project-test-artifacts/promotions/`): no horizontal overflow, no console errors, all affiliate links ≥ 44 px tall, sponsored row after the 8th fixture, country-specific cached `/bookmakers`.

# Admin tips UX fixes

- **Settle** (`pages/admin/tips/pending.vue`): each score box has a small visible team code above it (`utils/adminTips.ts` `teamCode`: LIV, MCI, MUN, RBL, MIL; Home/Away when codes collide), placeholder `0` in normal weight, `inputmode="numeric"`, accessible name "Liverpool goals". Phones: match + note button on top, score boxes and Won/Lost/Void on one row (CSS grid areas), about 137 px per match, all targets 44 px; desktop keeps one row. Shorter intro on phones.
- **Bulk grid**: no `1.85` placeholder (it looked like a pre-filled value; same in the phone card and the full form). Odds are required (`aria-required`, the cell turns red and points at "Odds are missing"); the ready/problem counts come from `gridRowState`/`gridCounts` (unit tested).
- **Quick post**: the example placeholder is normal weight at `text-muted/75` (4.7:1 light, 4.9:1 dark).
- **Tips list search** "Search teams or league": `search` + `searchIn=teams_league` (new backend option, matches the match text or the league, partial, case-insensitive), 300 ms debounce, Enter/Escape, newest request wins, inline spinner. An older API that rejects `searchIn` falls back to loading the filtered list (100) and matching on the client.
- **Tips list on phones**: a "More actions" button (Lucide ellipsis, 44 px) per row opens a menu (`components/admin/RowMenu.vue`) with Edit, Duplicate, Delete (existing typed-DELETE confirm). Menu button pattern, arrows/Home/End, Escape returns focus, Tab/outside tap/scroll close, teleported so the list cannot clip it, flips up near the bottom. Desktop keeps its icons.
- **Sticky action bars**: `components/admin/ActionBar.vue` (used by create quick post and full form, edit, bulk, settle) renders an in-flow spacer as tall as the measured bar (+24 px), so the edit preview and the last settle row scroll clear of it, also when the bar wraps on phones; safe-area padding included.
- **Promotions admin**: reorder up/down buttons are 44 x 44 and sit side by side.
- **Bet lines only before kickoff**: `utils/promotions.ts` `isBeforeKickoff`/`listHasBetLine` (pending and kickoff in the future, `now` null until mounted and refreshed each minute, as the fixture row's "Live"). `TipBetLine` takes `kickoffTime`/`status`; `FixtureList` shows `ListBetLine` only when a tip in the list is still before kickoff.
- Tests: `tests/admin-tips-ux.test.ts`, `tests/promotions.test.ts` (bet-line rules). Screenshots: `success-project-test-artifacts/admin-review/after/` (production build against the rebuilt backend on the demo database).

# SEO core (SEO_AUDIT.md findings 2, 3, 4, 7, 8, 9)
- Tip URLs: `/tips/<home>-vs-<away>-<yyyy-mm-dd>-<uuid>` from `utils/tipUrl.ts` (`tipPath`, `tipSlug`, `tipIdFromSlug`, `slugify`). `pages/tips/[id].vue` reads the uuid from the end and 301s any other spelling (bare uuid, old names, wrong date) to the canonical slug on the server. Push notifications keep bare `/tips/<id>` paths on purpose (no match names through push services) and are redirected.
- Tip pages: unique titles "Arsenal vs Chelsea prediction, 28 Dec 2026 · Premier League" (market added when the same match has another tip that day), data-driven descriptions with the pick for free tips, visible h1 with the year, "More tips on that day" in the server HTML, BreadcrumbList + SportsEvent JSON-LD (`utils/seo.ts`). Locked VIP pages: noindex (meta + `X-Robots-Tag`), neutral title "VIP tip: A vs B, 28 Dec 2026" from the API's 403 teaser, never the pick.
- Organization JSON-LD on every page (app.vue). Default `<title>` is the brand alone.
- Sitemap (`utils/sitemap.ts`, route `server/routes/sitemap.xml.ts`): static pages, `/tips/today`, `/results`, league hubs from `/tips/facets`, market hubs, up to 500 free tips (upcoming + recent results), `lastmod` on every entry.
- Home: free record and upcoming tips (and the leaderboard preview) are server-rendered; the server render is anonymous, VIP "all" record loads after hydration.
- Trailing slash: `server/middleware/trailing-slash.ts` 301s `/x/` to `/x` (query kept, never off-site).
- `X-Robots-Tag: noindex, nofollow` on all private routes plus `/auth/**`, `/go/**`, `/promo/**`; robots.txt `Disallow: /tips/vip$` (anchored, so slugs like `/tips/vipers-sc-vs-...` stay crawlable).
- Tests: `tests/seo-core.test.ts`.
