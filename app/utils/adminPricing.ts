// Admin VIP price input (tested in tests/admin-pricing.test.ts). Mirrors the API rule: more than 0, at most 2 decimals.
const PRICE = /^(\d{1,9})(?:\.(\d{1,2}))?$/;

/** "12,000" / "12.5" -> minor units; null when empty, zero, negative or more than 2 decimals. */
export function priceInputToMinor(input: string): number | null {
  const m = PRICE.exec(input.trim().replace(/,/g, ""));
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return minor > 0 ? minor : null;
}

/** Minor units -> the value shown in the input: 1200000 -> "12000", 1250 -> "12.50". */
export function minorToPriceInput(minor: number | null | undefined): string {
  if (minor == null) return "";
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}
