import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRefresher, parseRetryAfter, backoffMs, MAX_AUTO_ATTEMPTS, BACKOFF_CAP_MS, RETRY_AFTER_CAP_MS, RefreshFailedError, type Cooldown } from "../app/utils/refresh";

const err = (status: number, headers: Record<string, string> = {}) => ({ response: { status, headers } });

function make(over: any = {}) {
  let t = 1_000_000;
  const shared: { cd: Cooldown | null } = over.shared ?? { cd: null };
  const callRefresh = over.callRefresh ?? vi.fn(async () => { throw err(503); });
  const state = { access: null as string | null };
  const r = createRefresher({
    getAccessToken: () => state.access,
    getRefreshToken: () => "rt",
    callRefresh,
    onTokens: (x) => { state.access = x.accessToken; },
    readCooldown: () => shared.cd,
    writeCooldown: (c) => { shared.cd = c; },
    now: () => t,
    random: () => 0.5,
  });
  return { r, callRefresh, shared, advance: (ms: number) => (t += ms), state };
}

describe("Retry-After parsing", () => {
  it("seconds", () => expect(parseRetryAfter("7")).toBe(7000));
  it("HTTP-date", () => expect(parseRetryAfter("Wed, 21 Oct 2015 07:28:10 GMT", Date.parse("Wed, 21 Oct 2015 07:28:00 GMT"))).toBe(10_000));
  it("past date -> 0, garbage -> null, empty -> null", () => {
    expect(parseRetryAfter("Wed, 21 Oct 2015 07:28:00 GMT", Date.parse("Wed, 21 Oct 2015 07:29:00 GMT"))).toBe(0);
    expect(parseRetryAfter("soon")).toBeNull();
    expect(parseRetryAfter("")).toBeNull();
    expect(parseRetryAfter(undefined)).toBeNull();
  });
  it("is capped", () => expect(parseRetryAfter("999999")).toBe(RETRY_AFTER_CAP_MS));
});

describe("backoff", () => {
  it("grows exponentially, jittered, and is hard-capped", () => {
    expect(backoffMs(1, () => 1)).toBe(2000);
    expect(backoffMs(2, () => 1)).toBe(4000);
    expect(backoffMs(30, () => 1)).toBe(BACKOFF_CAP_MS);
    expect(backoffMs(3, () => 0)).toBe(4000); // half of 8000
  });
});

describe("refresh cooldown", () => {
  it("honours Retry-After (longer than backoff) in the shared cooldown", async () => {
    const m = make({ callRefresh: vi.fn(async () => { throw err(429, { "retry-after": "30" }); }) });
    await expect(m.r(null)).rejects.toMatchObject({ status: 429 });
    expect(m.shared.cd!.until - 1_000_000).toBe(30_000);
  });

  it("no retry storm: a 503 storm of 200 callers makes at most MAX_AUTO_ATTEMPTS backend calls", async () => {
    const m = make();
    let calls = 0;
    for (let i = 0; i < 200; i++) {
      await m.r(null).catch(() => {});
      calls = m.callRefresh.mock.calls.length;
      m.advance(500); // callers keep arriving every 500 ms, mostly inside the cooldown
    }
    expect(calls).toBeLessThanOrEqual(MAX_AUTO_ATTEMPTS);
    expect(calls).toBeGreaterThan(0);
  });

  it("while cooling down it does not call the backend and reports retryAt", async () => {
    const m = make();
    await m.r(null).catch(() => {});
    const before = m.callRefresh.mock.calls.length;
    const e: any = await m.r(null).catch((x) => x);
    expect(m.callRefresh.mock.calls.length).toBe(before);
    expect(e).toBeInstanceOf(RefreshFailedError);
    expect(e.retryAt).toBe(m.shared.cd!.until);
  });

  it("cross-tab: a second tab sharing the cooldown state does not call the backend", async () => {
    const shared = { cd: null as Cooldown | null };
    const a = make({ shared });
    const b = make({ shared });
    await a.r(null).catch(() => {});
    await b.r(null).catch(() => {});
    expect(a.callRefresh).toHaveBeenCalledTimes(1);
    expect(b.callRefresh).not.toHaveBeenCalled();
  });

  it("recovers after the cooldown and clears the shared state", async () => {
    const ok = vi.fn()
      .mockRejectedValueOnce(err(503))
      .mockResolvedValue({ accessToken: "A", refreshToken: "R", expiresIn: 900 });
    const m = make({ callRefresh: ok });
    await m.r(null).catch(() => {});
    m.advance(BACKOFF_CAP_MS + 1);
    await expect(m.r(null)).resolves.toBe("A");
    expect(m.shared.cd).toBeNull();
  });

  it("after the max attempts it stops until forced (user action / online / foreground)", async () => {
    const ok = vi.fn()
      .mockRejectedValueOnce(err(503)).mockRejectedValueOnce(err(503)).mockRejectedValueOnce(err(503))
      .mockResolvedValue({ accessToken: "A", refreshToken: "R", expiresIn: 900 });
    const m = make({ callRefresh: ok });
    for (let i = 0; i < MAX_AUTO_ATTEMPTS; i++) { await m.r(null).catch(() => {}); m.advance(BACKOFF_CAP_MS + 1); }
    const e: any = await m.r(null).catch((x) => x);
    expect(e.blocked).toBe(true);
    expect(ok).toHaveBeenCalledTimes(MAX_AUTO_ATTEMPTS);
    await expect(m.r(null, { force: true })).resolves.toBe("A");
  });

  it.each([400, 401, 403])("definitive %i: clean rejection, no cooldown, no retry loop", async (s) => {
    const m = make({ callRefresh: vi.fn(async () => { throw err(s); }) });
    await expect(m.r(null)).rejects.toMatchObject({ status: s });
    expect(m.shared.cd).toBeNull();
  });
});

describe("fake timers sanity", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("a cooldown expires with time (shared Date.now)", async () => {
    let shared: Cooldown | null = null;
    const call = vi.fn().mockRejectedValueOnce(err(503)).mockResolvedValue({ accessToken: "A", refreshToken: "R", expiresIn: 9 });
    const r = createRefresher({ getAccessToken: () => null, getRefreshToken: () => "rt", callRefresh: call, onTokens: () => {}, readCooldown: () => shared, writeCooldown: (c) => (shared = c), random: () => 0 });
    await r(null).catch(() => {});
    await r(null).catch(() => {});
    expect(call).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(BACKOFF_CAP_MS + 1);
    await expect(r(null)).resolves.toBe("A");
  });
});
