const pages = [
  ["/", "daily", "1.0"],
  ["/tips", "hourly", "0.9"],
  ["/leaderboard", "hourly", "0.7"],
  ["/vip/pricing", "weekly", "0.7"],
  ["/terms", "yearly", "0.2"],
  ["/privacy", "yearly", "0.2"],
  ["/responsible-gambling", "yearly", "0.3"],
];
export default defineEventHandler((event) => {
  const site = String(useRuntimeConfig(event).public.siteUrl).replace(/\/$/, "");
  setHeader(event, "content-type", "application/xml; charset=utf-8");
  setHeader(event, "cache-control", "public, max-age=3600");
  const urls = pages.map(([p, f, pr]) => `<url><loc>${site}${p}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
});
