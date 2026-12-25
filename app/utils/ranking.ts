/**
 * Competition ranking for display ("1, 2, =3, =3, 5"). The API returns the competition `rank` plus `tied` (and a
 * stable `position` for ordering); those are used as given. If an older API sends only ordinal ranks without `tied`,
 * tied points fall back to sharing the best rank among them.
 */
type Row = { rank: number; points: number; tied?: boolean; position?: number };

export function rankLabels<T extends Row>(rows: T[]): (row: T) => { rank: number; label: string } {
  const best = new Map<number, number>();
  const count = new Map<number, number>();
  for (const r of rows) {
    best.set(r.points, Math.min(best.get(r.points) ?? Infinity, r.rank));
    count.set(r.points, (count.get(r.points) ?? 0) + 1);
  }
  return (r) => {
    if (typeof r.tied === "boolean") return { rank: r.rank, label: r.tied ? `=${r.rank}` : String(r.rank) };
    const rank = best.get(r.points) ?? r.rank;
    return { rank, label: (count.get(r.points) ?? 0) > 1 ? `=${rank}` : String(rank) };
  };
}

/** The signed-in player's label: the API's `tied` when present, otherwise shared with a tied listed row. */
export function myRankLabel(rows: Row[], me: Row): string {
  if (typeof me.tied === "boolean") return me.tied ? `=${me.rank}` : String(me.rank);
  const tied = rows.filter((r) => r.points === me.points);
  if (!tied.length) return String(me.rank);
  const rank = Math.min(me.rank, ...tied.map((r) => r.rank));
  return tied.length > 1 || tied[0].rank !== me.rank ? `=${rank}` : String(rank);
}

/** Stable display order: `position` when the API sends it, otherwise rank. */
export const byPosition = <T extends Row>(a: T, b: T) => (a.position ?? a.rank) - (b.position ?? b.rank);
