import { trailingSlashTarget } from "../../utils/trailingSlash";

// 301 any URL ending in "/" (except "/") to the version without it, before any page renders (SEO audit finding 8).
export default defineEventHandler((event) => {
  const method = event.method;
  if (method !== "GET" && method !== "HEAD") return;
  const target = trailingSlashTarget(event.node.req.url || "/");
  if (target) return sendRedirect(event, target, 301);
});
