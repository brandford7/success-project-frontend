// One URL per page: "/tips/" -> 301 "/tips" (query kept). Used by server/middleware/trailing-slash.ts.
// Leading slashes are collapsed so "//evil.example/" can never become a protocol-relative (off-site) Location.

/** The redirect target for a path with a trailing slash, or null when the URL is already canonical. */
export function trailingSlashTarget(url: string): string | null {
  const q = url.indexOf("?");
  const path = q === -1 ? url : url.slice(0, q);
  const query = q === -1 ? "" : url.slice(q);
  if (path === "/" || !path.endsWith("/")) return null;
  // backslashes too: browsers read "/\evil.example" as protocol-relative, like "//evil.example"
  const clean = "/" + path.replace(/^[\/\\]+/, "").replace(/\/+$/, "");
  return clean + query;
}
