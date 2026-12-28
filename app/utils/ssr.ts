// Headers for API calls made by the Nuxt server while rendering (tested in tests/ssr-headers.test.ts).
// X-SSR-Auth carries the shared secret (private runtime config NUXT_SSR_PROXY_SECRET) and X-SSR-Client-IP the
// visitor's IP, so the API rate-limits per visitor instead of per Nuxt server. X-SSR-Client-Country carries Cloudflare's
// cf-ipcountry so partner promotions are filtered for the visitor's country (backend/PROMOTIONS_API.md). Never built in the browser.
const IP = /^[0-9a-fA-F:.]{2,45}$/;

/** Visitor IP: Cloudflare's cf-connecting-ip, else the first X-Forwarded-For entry, else the socket address. */
export function clientIpFrom(headers: Record<string, string | string[] | undefined>, remoteAddress?: string | null): string {
  const h = (k: string) => { const v = headers[k]; return (Array.isArray(v) ? v[0] : v) ?? ""; };
  const candidates = [h("cf-connecting-ip"), h("x-forwarded-for").split(",")[0], remoteAddress ?? ""];
  for (const c of candidates) { const ip = c.trim().replace(/^::ffff:/, ""); if (IP.test(ip)) return ip; }
  return "";
}

/** Visitor country from Cloudflare's cf-ipcountry: two uppercase letters/digits (XX = unknown, T1 = Tor), else "". */
export function clientCountryFrom(headers: Record<string, string | string[] | undefined>): string {
  const v = headers["cf-ipcountry"];
  const c = String((Array.isArray(v) ? v[0] : v) ?? "").trim().toUpperCase();
  return /^[A-Z][A-Z0-9]$/.test(c) ? c : "";
}

export function buildSsrHeaders(opts: { isServer: boolean; secret?: string | null; headers?: Record<string, string | string[] | undefined>; remoteAddress?: string | null }): Record<string, string> {
  if (!opts.isServer || !opts.secret) return {};
  const out: Record<string, string> = { "X-SSR-Auth": opts.secret };
  const ip = clientIpFrom(opts.headers ?? {}, opts.remoteAddress);
  if (ip) out["X-SSR-Client-IP"] = ip;
  const country = clientCountryFrom(opts.headers ?? {});
  if (country) out["X-SSR-Client-Country"] = country;
  return out;
}
