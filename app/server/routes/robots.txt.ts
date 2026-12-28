// "/tips/vip$" is anchored: a plain prefix rule would also block tip pages whose slug starts with "vip" (Vipers SC).
export default defineEventHandler((event) => {
  const site = useRuntimeConfig(event).public.siteUrl;
  setHeader(event, "content-type", "text/plain; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /profile\nDisallow: /predictions\nDisallow: /achievements\nDisallow: /tips/vip$\nDisallow: /auth/\nDisallow: /vip/callback\nDisallow: /vip/success\nDisallow: /go/\nDisallow: /promo/\n\nSitemap: ${site}/sitemap.xml\n`;
});
