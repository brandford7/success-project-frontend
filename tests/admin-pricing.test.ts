import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { minorToPriceInput, priceInputToMinor } from "../app/utils/adminPricing";

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, "..", p), "utf8");

describe("admin VIP price input", () => {
  it("accepts positive prices with at most 2 decimals", () => {
    expect(priceInputToMinor("12000")).toBe(1_200_000);
    expect(priceInputToMinor("12,000")).toBe(1_200_000);
    expect(priceInputToMinor(" 12.5 ")).toBe(1250);
    expect(priceInputToMinor("0.29")).toBe(29);
  });
  it.each(["", "0", "0.00", "-5", "1.234", "abc", "1e3"])("refuses %p", (v) => expect(priceInputToMinor(v)).toBeNull());
  it("shows whole units without decimals", () => {
    expect(minorToPriceInput(1_200_000)).toBe("12000");
    expect(minorToPriceInput(1250)).toBe("12.50");
    expect(minorToPriceInput(null)).toBe("");
  });
  it("the admin page carries the gateway warning and is in the admin nav", () => {
    expect(read("app/pages/admin/pricing.vue")).toContain("Only switch on a currency after confirming in your Paystack/Kora dashboard that it is enabled.");
    expect(read("app/layouts/admin.vue")).toContain('"/admin/pricing"');
  });
});
