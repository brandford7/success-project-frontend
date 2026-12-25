import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createSearchInput, createLatestGate, normalizeSearch } from "../app/utils/searchInput";

describe("normalizeSearch", () => {
  it("trims, collapses spaces, caps length and ignores single characters", () => {
    expect(normalizeSearch("  Real   Madrid ")).toBe("Real Madrid");
    expect(normalizeSearch("a")).toBe("");
    expect(normalizeSearch("ab")).toBe("ab");
    expect(normalizeSearch("x".repeat(250))).toHaveLength(60);
  });
});

describe("createSearchInput", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("applies 300 ms after typing stops, once", () => {
    const apply = vi.fn();
    const s = createSearchInput(apply);
    s.input("Ar"); vi.advanceTimersByTime(200);
    s.input("Ars"); vi.advanceTimersByTime(200);
    s.input("Arse"); vi.advanceTimersByTime(299);
    expect(apply).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith("Arse");
  });
  it("does not search below 2 characters", () => {
    const apply = vi.fn();
    const s = createSearchInput(apply);
    s.input("A"); vi.advanceTimersByTime(500);
    expect(apply).not.toHaveBeenCalled();
    s.input("Ar"); vi.advanceTimersByTime(300);
    s.input("A"); vi.advanceTimersByTime(300); // back to one character: no search
    expect(apply.mock.calls).toEqual([["Ar"], [""]]);
  });
  it("clearing the field resets immediately and cancels a pending search", () => {
    const apply = vi.fn();
    const s = createSearchInput(apply);
    s.input("Chelsea"); vi.advanceTimersByTime(300);
    s.input("Chelsea F"); s.input("");
    expect(apply.mock.calls).toEqual([["Chelsea"], [""]]);
    vi.advanceTimersByTime(1000);
    expect(apply).toHaveBeenCalledTimes(2);
  });
  it("Enter applies at once; Escape clears at once", () => {
    const apply = vi.fn();
    const s = createSearchInput(apply);
    s.input("Lyon"); s.submit("Lyon");
    expect(apply).toHaveBeenCalledWith("Lyon");
    vi.advanceTimersByTime(300);
    expect(apply).toHaveBeenCalledTimes(1); // the debounced copy is not applied again
    s.clear();
    expect(apply).toHaveBeenLastCalledWith("");
  });
  it("sync() follows the URL without applying and prevents a duplicate apply", () => {
    const apply = vi.fn();
    const s = createSearchInput(apply);
    s.sync("Porto");
    s.submit(" Porto ");
    expect(apply).not.toHaveBeenCalled();
    expect(s.applied).toBe("Porto");
  });
});

describe("createLatestGate", () => {
  it("a slow earlier response is ignored and its request aborted", async () => {
    const gate = createLatestGate();
    const results: string[] = [];
    const run = async (value: string, ms: number) => {
      const req = gate.start();
      await new Promise((r) => setTimeout(r, ms));
      if (req.isCurrent()) results.push(value);
      return req;
    };
    const slow = run("ar", 30);
    const fast = run("arsenal", 5);
    const [a, b] = await Promise.all([slow, fast]);
    expect(results).toEqual(["arsenal"]);
    expect(a.signal?.aborted).toBe(true);
    expect(b.signal?.aborted).toBe(false);
  });
});
