// Web Crypto (globalThis.crypto.subtle) works on Node 18+ AND the Cloudflare Workers runtime without nodejs_compat.
async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Strict Content-Security-Policy without nonces.
 *
 * Nonces cannot be used because public pages are prerendered / SWR-cached (a cached nonce would be reused and
 * defeat the point). Instead every executable inline script found in the rendered HTML is hashed (sha256) and only
 * those hashes are allowed, so injected inline script is blocked. The policy is delivered:
 *   - as a <meta http-equiv> (works for prerendered/static HTML, but cannot carry frame-ancestors), and
 *   - as a real header on SSR responses (carries frame-ancestors too).
 * Third-party origins listed are only used after the visitor accepts cookies (see composables/useConsent.ts).
 * Payment gateways are reached by top-level navigation, which CSP does not restrict.
 */
const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;

const GA_AND_ADS_SCRIPT = [
  "https://www.googletagmanager.com",
  "https://pagead2.googlesyndication.com",
  "https://*.googlesyndication.com",
  "https://*.doubleclick.net",
  "https://partner.googleadservices.com",
  "https://www.googleadservices.com",
];
const GA_AND_ADS_CONNECT = [
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://*.googletagmanager.com",
  "https://*.doubleclick.net",
  "https://*.googlesyndication.com",
];
const ADS_FRAME = ["https://*.doubleclick.net", "https://*.googlesyndication.com", "https://googleads.g.doubleclick.net"];

function origin(u?: string) {
  try {
    return u ? new URL(u).origin : "";
  } catch {
    return "";
  }
}

export default defineNitroPlugin((nitro) => {
  if (import.meta.dev) return; // dev server needs eval/websocket for HMR
  const cfg = useRuntimeConfig();
  const apiOrigin = origin(String(cfg.public.apiBase || ""));
  const https = String(cfg.public.siteUrl || "").startsWith("https:");

  nitro.hooks.hook("render:html", async (html, { event }) => {
    const all = [...html.head, ...html.bodyPrepend, ...html.body, ...html.bodyAppend].join("");
    const hashes = new Set<string>();
    for (const m of all.matchAll(INLINE_SCRIPT)) {
      const attrs = m[1] || "";
      if (/\bsrc\s*=/.test(attrs)) continue;
      if (/type\s*=\s*["']?(application\/(ld\+)?json|text\/plain)/i.test(attrs)) continue; // data blocks, not executed
      if (m[2]) hashes.add(`'sha256-${await sha256Base64(m[2])}'`);
    }
    const script = ["'self'", ...hashes, ...GA_AND_ADS_SCRIPT].join(" ");
    const common = [
      "default-src 'self'",
      `script-src ${script}`,
      "style-src 'self' 'unsafe-inline'", // Vue :style bindings render style attributes
      // partner logos come from the API origin (https: already covers production; listed so an http API in a local demo works too)
      `img-src ${["'self'", "data:", "blob:", "https:", apiOrigin].filter(Boolean).join(" ")}`,
      "font-src 'self' data:",
      `connect-src ${["'self'", apiOrigin, ...GA_AND_ADS_CONNECT].filter(Boolean).join(" ")}`,
      `frame-src ${ADS_FRAME.join(" ")}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      ...(https ? ["upgrade-insecure-requests"] : []),
    ];
    // meta variant: frame-ancestors / report-uri are not allowed there
    html.head.unshift(`<meta http-equiv="Content-Security-Policy" content="${common.join("; ").replace(/"/g, "&quot;")}">`);
    try {
      setResponseHeader(event, "Content-Security-Policy", [...common, "frame-ancestors 'self'"].join("; "));
    } catch {
      /* prerender: no real response */
    }
  });
});
