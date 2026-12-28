import { describe, it, expect } from "vitest";
import { buildE164, normalizePhone, dialForTimeZone, normalizeIdentifier, DIAL_CODES, E164 } from "../app/utils/phone";

describe("international phone numbers (sign-up and sign-in)", () => {
  it.each([
    ["+233", "24 123 4567", "+233241234567"],
    ["+233", "024 123 4567", "+233241234567"], // trunk 0 dropped
    ["+234", "0803 123 4567", "+2348031234567"],
    ["+91", "98765 43210", "+919876543210"],
    ["+92", "0300 1234567", "+923001234567"],
    ["+880", "01712-345678", "+8801712345678"],
    ["+254", "0712 345 678", "+254712345678"],
    ["+256", "772 123456", "+256772123456"],
    ["+255", "754 123 456", "+255754123456"],
    ["+44", "07700 900123", "+447700900123"],
  ])("%s + %s -> %s", (dial, typed, e164) => expect(buildE164(dial, typed)).toBe(e164));

  it("a typed +<code> number wins over the picker", () => {
    expect(buildE164("+233", "+91 98765 43210")).toBe("+919876543210");
    expect(buildE164("+233", "0091 98765 43210")).toBe("+919876543210");
  });

  it.each([["+233", ""], ["+233", "12"], ["+233", "24x1234567"], ["+233", "+0123456789"], ["bad", "241234567"], ["+91", "1234567890123456"]])("rejects %s %s", (dial, typed) => {
    expect(buildE164(dial, typed)).toBeNull();
  });

  it("normalises full numbers only", () => {
    expect(normalizePhone("+254 712 345 678")).toBe("+254712345678");
    expect(normalizePhone("0712345678")).toBeNull();
  });

  it("pre-selects the code from the time zone", () => {
    expect(dialForTimeZone("Asia/Kolkata")).toBe("+91");
    expect(dialForTimeZone("Asia/Karachi")).toBe("+92");
    expect(dialForTimeZone("Asia/Dhaka")).toBe("+880");
    expect(dialForTimeZone("Africa/Nairobi")).toBe("+254");
    expect(dialForTimeZone("Africa/Lagos")).toBe("+234");
    expect(dialForTimeZone("America/Chicago")).toBe("+1");
    expect(dialForTimeZone("Pacific/Fiji")).toBe("+233");
    expect(dialForTimeZone(undefined, "+91")).toBe("+91");
  });

  it("sign-in sends phone numbers in E.164 and leaves emails alone", () => {
    expect(normalizeIdentifier(" +91 98765 43210 ")).toBe("+919876543210");
    expect(normalizeIdentifier(" Ama@Example.com ")).toBe("Ama@Example.com");
    expect(normalizeIdentifier("0241234567")).toBe("0241234567");
  });

  it("every listed dialling code is well formed and unique per country", () => {
    for (const c of DIAL_CODES) expect(c.dial).toMatch(/^\+[1-9]\d{0,3}$/);
    expect(new Set(DIAL_CODES.map((c) => c.iso)).size).toBe(DIAL_CODES.length);
    expect(E164.test("+233241234567")).toBe(true);
  });
});
