// "/tips/vip$" is anchored: a plain prefix rule would also block tip pages whose slug starts with "vip" (Vipers SC).
// On *.pages.dev preview copies there is no Sitemap line (their pages send X-Robots-Tag noindex; crawling stays
// allowed so search engines can see that).
import { isPlatformHost } from "../../utils/previewHost";

export default defineEventHandler((event) => {
  const site = useRuntimeConfig(event).public.siteUrl;
  setHeader(event, "content-type", "text/plain; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  if (isPlatformHost(getRequestHost(event, { xForwardedHost: false }))) return "User-agent: *\nAllow: /\n";
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /profile\nDisallow: /predictions\nDisallow: /achievements\nDisallow: /tips/vip$\nDisallow: /auth/\nDisallow: /vip/callback\nDisallow: /vip/success\nDisallow: /go/\nDisallow: /promo/\n\nSitemap: ${site}/sitemap.xml\n`;
});
