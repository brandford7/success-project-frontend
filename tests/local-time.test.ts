import { describe, it, expect } from "vitest";
import { formatKickoff, formatKickoffTime, formatDay, dayGroup, zoneLabel, zoneOffsetMinutes, initialViewerZone, isValidTimeZone, approxUsd, formatShortDateTime } from "../app/utils/format";

// 19:45 GMT on Fri 25 Dec 2026 (a European evening kickoff)
const KO = new Date("2026-12-25T19:45:00Z");

describe("kickoff times in the visitor's zone", () => {
  it("defaults to GMT (server render and hydration)", () => {
    expect(formatKickoff(KO)).toBe("Fri 25 Dec, 19:45 GMT");
    expect(formatKickoffTime(KO)).toBe("19:45");
    expect(zoneLabel(KO)).toBe("GMT");
  });

  it("treats UTC aliases as GMT", () => {
    for (const z of ["UTC", "Etc/UTC", "GMT"]) expect(formatKickoff(KO, z)).toBe("Fri 25 Dec, 19:45 GMT");
  });

  it.each([
    ["Asia/Kolkata", "Sat 26 Dec, 01:15 IST", 330],
    ["Asia/Karachi", "Sat 26 Dec, 00:45 PKT", 300],
    ["Asia/Dhaka", "Sat 26 Dec, 01:45 GMT+6", 360], // not "BST", which reads as British Summer Time
    ["Africa/Nairobi", "Fri 25 Dec, 22:45 EAT", 180],
    ["Africa/Kampala", "Fri 25 Dec, 22:45 EAT", 180],
    ["Africa/Dar_es_Salaam", "Fri 25 Dec, 22:45 EAT", 180],
    ["Africa/Lagos", "Fri 25 Dec, 20:45 WAT", 60],
    ["Africa/Accra", "Fri 25 Dec, 19:45 GMT", 0],
    ["Africa/Johannesburg", "Fri 25 Dec, 21:45 SAST", 120],
    ["Asia/Kathmandu", "Sat 26 Dec, 01:30 NPT", 345],
  ])("%s -> %s", (tz, text, offset) => {
    expect(formatKickoff(KO, tz)).toBe(text);
    expect(zoneOffsetMinutes(KO, tz)).toBe(offset);
  });

  it("computes GMT+h:mm labels for zones without a known short name", () => {
    expect(zoneLabel(KO, "Asia/Kabul")).toBe("GMT+4:30");
    expect(zoneLabel(KO, "America/Sao_Paulo")).toBe("GMT-3");
    expect(zoneLabel(KO, "Asia/Tokyo")).toBe("GMT+9");
  });

  it("follows daylight saving in Europe", () => {
    const summer = new Date("2026-07-01T19:00:00Z");
    expect(formatKickoffTime(summer, "Europe/London")).toBe("20:00");
    expect(zoneLabel(summer, "Europe/London")).toBe("BST");
    expect(zoneLabel(KO, "Europe/London")).toBe("GMT");
    expect(zoneOffsetMinutes(summer, "Europe/Paris")).toBe(120);
  });

  it("falls back to GMT for an unknown zone instead of throwing", () => {
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(formatKickoff(KO, "Mars/Olympus")).toBe("Fri 25 Dec, 19:45 GMT");
  });

  it("keeps admin short times in GMT", () => {
    expect(formatShortDateTime(KO)).toBe("25 Dec, 19:45");
  });
});

describe("day grouping uses the visitor's calendar day", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");

  it("GMT: tonight's game is Today", () => {
    expect(dayGroup(KO, now)).toBe("Today");
    expect(dayGroup(new Date("2026-12-26T15:00:00Z"), now)).toBe("Tomorrow");
    expect(dayGroup(new Date("2026-12-24T15:00:00Z"), now)).toBe("Yesterday");
    expect(dayGroup(new Date("2026-12-28T15:00:00Z"), now)).toBe("Mon 28 Dec");
  });

  it("India: a 19:45 GMT kickoff is after midnight, so it is Tomorrow", () => {
    expect(dayGroup(KO, now, "Asia/Kolkata")).toBe("Tomorrow");
    expect(formatDay(KO, "Asia/Kolkata")).toBe("Sat 26 Dec");
  });

  it("uses the local date of 'now' too (just after midnight in Dhaka)", () => {
    const dhakaEarly = Date.parse("2026-12-25T18:30:00Z"); // 00:30 on 26 Dec in Dhaka
    expect(dayGroup(KO, dhakaEarly, "Asia/Dhaka")).toBe("Today");
    expect(dayGroup(KO, dhakaEarly)).toBe("Today");
    expect(dayGroup(new Date("2026-12-25T10:00:00Z"), dhakaEarly, "Asia/Dhaka")).toBe("Yesterday");
  });

  it("west of GMT a late game can fall on the previous local day", () => {
    const late = new Date("2026-12-26T01:00:00Z");
    expect(dayGroup(late, now)).toBe("Tomorrow");
    expect(dayGroup(late, now, "America/New_York")).toBe("Today");
  });
});

describe("server render / client switch", () => {
  const detect = () => "Asia/Kolkata";
  it("server render uses GMT", () => expect(initialViewerZone(false, false, detect)).toBeUndefined());
  it("hydration keeps GMT so the HTML matches", () => expect(initialViewerZone(true, true, detect)).toBeUndefined());
  it("components created after hydration use the browser zone at once", () => expect(initialViewerZone(true, false, detect)).toBe("Asia/Kolkata"));
  it("the GMT render and the local render share one shape (no layout jump in the time column)", () => {
    expect(formatKickoffTime(KO)).toMatch(/^\d{2}:\d{2}$/);
    expect(formatKickoffTime(KO, "Asia/Kolkata")).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("approximate USD next to GHS prices", () => {
  it("is hidden when no rate is configured", () => {
    expect(approxUsd(5000, "GHS", "")).toBeNull();
    expect(approxUsd(5000, "GHS", undefined)).toBeNull();
    expect(approxUsd(5000, "GHS", "abc")).toBeNull();
    expect(approxUsd(5000, "GHS", "-1")).toBeNull();
  });
  it("converts at the configured rate", () => {
    expect(approxUsd(5000, "GHS", "0.065")).toBe("about USD 3.25");
    expect(approxUsd(100000, "GHS", "0.065")).toBe("about USD 65");
  });
  it("only applies to GHS amounts", () => expect(approxUsd(500, "USD", "0.065")).toBeNull());
});
