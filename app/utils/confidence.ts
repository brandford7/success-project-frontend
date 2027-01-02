// House tips below our strict standard start their write-up with this sentence (tips method, rule P2).
// The label is shown wherever the pick is shown, so nobody has to open the write-up to see it.
export const LOWER_CONFIDENCE_PREFIX = "Lower confidence pick.";

export function isLowerConfidence(tip: { reasoning?: string | null; isVip?: boolean } | null | undefined): boolean {
  if (!tip || tip.isVip) return false;
  return typeof tip.reasoning === "string" && tip.reasoning.trimStart().startsWith(LOWER_CONFIDENCE_PREFIX);
}
