export default defineEventHandler((event) => {
  const site = useRuntimeConfig(event).public.siteUrl;
  setHeader(event, "content-type", "text/plain; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /profile\nDisallow: /predictions\nDisallow: /achievements\nDisallow: /auth/\nDisallow: /vip/callback\nDisallow: /vip/success\n\nSitemap: ${site}/sitemap.xml\n`;
});
