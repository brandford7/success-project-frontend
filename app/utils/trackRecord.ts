import type { Tip } from "~/types/tip";

export interface StatusList { status: "won" | "lost" | "void"; total: number; data: Tip[] }

/** Counts and the form strip from the same per-status lists, so they can never disagree. Strip: up to 10, oldest first. */
export function buildRecord(lists: StatusList[]) {
  const total = (s: string) => lists.find((l) => l.status === s)?.total ?? 0;
  const won = total("won"), lost = total("lost"), voided = total("void");
  const settled = won + lost + voided;
  const recent = lists.flatMap((l) => l.data).sort((a, b) => +new Date(b.kickoffTime) - +new Date(a.kickoffTime)).slice(0, 10).reverse();
  return { stats: { won, lost, voided, settled, winRate: settled ? (won / settled) * 100 : 0 }, form: recent.map((t) => t.status as string) };
}

/**
 * Load the three settled lists. A failure in ANY list rejects the whole load: a failed request must never be
 * shown as zero (that would read as a perfect record).
 */
export async function loadRecord(list: (status: "won" | "lost" | "void") => Promise<{ data: Tip[]; meta?: { total?: number } }>) {
  const res = await Promise.all(
    (["won", "lost", "void"] as const).map((status) => list(status).then((r) => ({ status, total: r.meta?.total ?? r.data.length, data: r.data }))),
  );
  return buildRecord(res);
}

/**
 * GET /tips/record payload -> the same shape as buildRecord. Counts must be numbers: a malformed payload rejects
 * (shown as an error state), it never becomes zeros.
 */
export function recordFromApi(raw: any) {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN);
  const won = n(raw?.won), lost = n(raw?.lost), voided = n(raw?.void ?? raw?.voided);
  if ([won, lost, voided].some(Number.isNaN)) throw new Error("Malformed track record");
  const settled = won + lost + voided;
  const recent: { status: string; kickoffTime?: string }[] = Array.isArray(raw?.recent) ? raw.recent : [];
  const form = [...recent]
    .filter((t) => ["won", "lost", "void"].includes(t?.status))
    .sort((a, b) => +new Date(b.kickoffTime ?? 0) - +new Date(a.kickoffTime ?? 0))
    .slice(0, 10)
    .reverse()
    .map((t) => t.status);
  return { stats: { won, lost, voided, settled, winRate: settled ? (won / settled) * 100 : 0 }, form };
}
