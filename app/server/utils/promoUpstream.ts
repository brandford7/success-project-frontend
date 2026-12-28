import type { H3Event } from "h3";
import { buildSsrHeaders } from "../../utils/ssr";

/**
 * Upstream call context for the promotion proxy routes: the API base, and the headers that let the API trust the
 * visitor's IP and country (X-SSR-Auth, X-SSR-Client-IP, X-SSR-Client-Country from cf-ipcountry). No cookies are
 * forwarded. Without NUXT_SSR_PROXY_SECRET the headers are empty and the API treats the call as an unknown visitor.
 */
export function promoUpstream(event: H3Event): { apiBase: string; siteUrl: string; headers: Record<string, string> } {
  const cfg = useRuntimeConfig(event);
  const apiBase = String(cfg.public.apiBase || "").replace(/\/$/, "");
  const headers = buildSsrHeaders({
    isServer: true,
    secret: String((cfg as any).ssrProxySecret || ""),
    headers: event.node.req.headers as Record<string, string | string[] | undefined>,
    remoteAddress: event.node.req.socket?.remoteAddress,
  });
  return { apiBase, siteUrl: String(cfg.public.siteUrl || ""), headers };
}
