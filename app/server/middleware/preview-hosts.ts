import { previewHostAction } from "../../utils/previewHost";

// Keep *.pages.dev / *.workers.dev copies of the site out of search results (see utils/previewHost.ts).
export default defineEventHandler((event) => {
  const action = previewHostAction(
    getRequestHost(event, { xForwardedHost: false }),
    event.node.req.url || "/",
    event.method,
    useRuntimeConfig(event).public.siteUrl,
  );
  if (action.kind === "redirect") return sendRedirect(event, action.location, 301);
  if (action.kind === "noindex") setResponseHeader(event, "X-Robots-Tag", "noindex, nofollow");
});
