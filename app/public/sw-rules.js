/*
 * Pure rules for the service worker (no side effects), shared by sw.js and the Vitest suite.
 * Loaded in the worker with importScripts('/sw-rules.js') and in Node with require().
 *
 * SECURITY MODEL: the worker caches ONLY (a) a short precache list (offline page + logo files) and
 * (b) hashed, immutable build assets under /_nuxt/. It never caches API responses, HTML navigations,
 * SSR/personalised pages, premium tip content or anything that carried an Authorization header.
 */
(function (root) {
  "use strict";

  var VERSION = "v1";
  var PRECACHE = "ssb-precache-" + VERSION; // offline page + logos (never user data)
  var ASSETS = "ssb-assets-" + VERSION; // hashed build assets only
  var OFFLINE_URL = "/offline";

  var PRECACHE_URLS = [
    OFFLINE_URL,
    "/brand/logo-40.webp",
    "/brand/logo-80.webp",
    "/brand/logo-120.webp",
    "/brand/logo-40.avif",
    "/brand/logo-80.avif",
    "/brand/logo-120.avif",
    "/android-chrome-192x192.png",
  ];

  // static files (not hashed, but not user specific) that may be runtime cached
  var STATIC_FILES = [
    "/favicon.ico",
    "/favicon-16x16.png",
    "/favicon-32x32.png",
    "/apple-touch-icon.png",
    "/android-chrome-192x192.png",
    "/android-chrome-512x512.png",
  ];

  /** Is this build-asset path safe to cache? Hashed files only; never the build manifest/meta endpoints. */
  function isStaticAssetPath(pathname) {
    if (pathname.indexOf("/_nuxt/builds/") === 0) return false; // build meta, changes per deploy
    if (pathname.indexOf("/_nuxt/") === 0) return /\.(js|css|woff2?|ttf|avif|webp|png|svg)$/.test(pathname);
    if (pathname.indexOf("/brand/") === 0) return true;
    if (pathname.indexOf("/fonts/") === 0) return /\.woff2$/.test(pathname);
    return STATIC_FILES.indexOf(pathname) !== -1;
  }

  /**
   * Decide what the worker does with a request.
   * @param {{url:string, method:string, mode?:string, hasAuthorization?:boolean, destination?:string}} req
   * @param {string} origin the worker's origin
   * @returns {"asset"|"navigate"|"bypass"}
   */
  function classifyRequest(req, origin) {
    var url;
    try {
      url = new URL(req.url);
    } catch (e) {
      return "bypass";
    }
    if (req.method !== "GET") return "bypass"; // mutations are never touched
    if (req.hasAuthorization) return "bypass"; // authenticated requests are never cached
    if (url.origin !== origin) return "bypass"; // API and third parties are cross-origin or excluded below
    if (url.pathname.indexOf("/api/") === 0 || url.pathname === "/api") return "bypass";
    if (url.pathname.indexOf("_payload.json") !== -1) return "bypass"; // SSR payloads can be personalised
    if (req.mode === "navigate") return "navigate"; // network-first, offline page only as fallback, never stored
    if (isStaticAssetPath(url.pathname)) return "asset";
    return "bypass";
  }

  /** Only successful, basic (same-origin), non-private responses may enter the asset cache. */
  function isCacheableResponse(res) {
    if (!res || res.status !== 200 || res.type !== "basic") return false;
    var cc = (res.headers && res.headers.get && res.headers.get("cache-control")) || "";
    if (/no-store|private/i.test(cc)) return false;
    if (res.headers && res.headers.get && res.headers.get("set-cookie")) return false;
    return true;
  }

  /** Same-origin PATH only; everything else falls back to "/" (no open redirects from push payloads). */
  function safeDeepLink(value) {
    if (typeof value !== "string") return "/";
    if (value.length === 0 || value.length > 2048) return "/";
    if (value.charAt(0) !== "/") return "/";
    if (value.charAt(1) === "/" || value.charAt(1) === "\\") return "/";
    if (/[\u0000-\u001f\u007f\\]/.test(value)) return "/";
    try {
      var u = new URL(value, "https://x.invalid");
      if (u.origin !== "https://x.invalid") return "/";
    } catch (e) {
      return "/";
    }
    return value;
  }

  var TYPES = ["kickoff_reminder", "prediction_settled", "streak_at_risk", "vip_expiring", "vip_expired", "new_vip_tips", "new_free_tips", "test"];
  var FALLBACK = { v: 1, type: "test", title: "Success Secrets Bet", body: "You have a new notification.", url: "/", tag: "generic", timestamp: 0 };

  function clip(s, n) {
    return typeof s === "string" ? s.slice(0, n) : "";
  }

  /** Parse the push body (contract payload v1). Never throws; always yields something showable. */
  function parsePushPayload(text) {
    var p;
    try {
      p = JSON.parse(text);
    } catch (e) {
      return Object.assign({}, FALLBACK);
    }
    if (!p || typeof p !== "object" || p.v !== 1) return Object.assign({}, FALLBACK);
    var title = clip(p.title, 120) || FALLBACK.title;
    var body = clip(p.body, 300) || FALLBACK.body;
    return {
      v: 1,
      type: TYPES.indexOf(p.type) !== -1 ? p.type : "test",
      title: title,
      body: body,
      url: safeDeepLink(p.url),
      tag: clip(p.tag, 80) || "generic",
      timestamp: typeof p.timestamp === "number" && isFinite(p.timestamp) ? p.timestamp : 0,
    };
  }

  function notificationOptions(payload) {
    var o = {
      body: payload.body,
      tag: payload.tag, // same tag collapses duplicates
      data: { url: payload.url, type: payload.type },
      icon: "/android-chrome-192x192.png",
      badge: "/favicon-32x32.png",
    };
    if (payload.timestamp) o.timestamp = payload.timestamp;
    return o;
  }

  /** Which already-open window should handle a notification click (same origin only). */
  function pickClient(clients, origin) {
    for (var i = 0; i < clients.length; i++) {
      try {
        if (new URL(clients[i].url).origin === origin) return clients[i];
      } catch (e) {
        /* ignore */
      }
    }
    return null;
  }

  /**
   * The offline page is static HTML. Its app scripts/preloads point at hashed chunks that are not cached, so when it
   * is served offline they would fail and Vue would log hydration errors. Strip external scripts and preloads
   * (inline styles and the tiny inline theme script stay) so the page is shown as plain, working HTML.
   */
  function stripExternalScripts(html) {
    return String(html)
      .replace(/<script[^>]*src\s*=[^>]*>\s*<\/script>/gi, "")
      .replace(/<link[^>]*rel\s*=\s*["']?(?:modulepreload|prefetch|preload)["']?[^>]*>/gi, "");
  }

  /**
   * The fallback page says "You are offline" only when the device really is offline. When the device is online but
   * the request failed (server or tunnel down, a blocked request), it says the site did not respond instead, and the
   * Try again link reloads the page that was asked for (same-origin path only).
   */
  function offlineVariant(html, online, path) {
    var out = String(html);
    if (online) {
      out = out
        .replace("You are offline", "The site did not respond")
        .replace("We cannot reach the server right now. Tips, predictions and your account need a connection, so nothing is shown from memory.", "Your connection looks fine, but our server did not answer. Your session and predictions are safe. Try again in a moment.");
    }
    var safe = safeDeepLink(path);
    return out.replace('href="/" class="btn btn-primary mt-5">Try again', 'href="' + safe.replace(/"/g, "&quot;") + '" class="btn btn-primary mt-5">Try again');
  }

  var api = {
    offlineVariant: offlineVariant,
    stripExternalScripts: stripExternalScripts,
    VERSION: VERSION,
    PRECACHE: PRECACHE,
    ASSETS: ASSETS,
    OFFLINE_URL: OFFLINE_URL,
    PRECACHE_URLS: PRECACHE_URLS,
    isStaticAssetPath: isStaticAssetPath,
    classifyRequest: classifyRequest,
    isCacheableResponse: isCacheableResponse,
    safeDeepLink: safeDeepLink,
    parsePushPayload: parsePushPayload,
    notificationOptions: notificationOptions,
    pickClient: pickClient,
    NAV_CACHE: "ssb-nav",
    PENDING_NAV_KEY: "/__pending-nav",
    PENDING_NAV_MAX_AGE_MS: 2 * 60 * 1000,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SWRules = api;
})(typeof self !== "undefined" ? self : this);
