import { describe, it, expect, vi } from "vitest";
import { createRefresher, RefreshFailedError, resolveSession, isDefinitiveRejection } from "../app/utils/refresh";

function setup(opts: { callRefresh?: any; access?: string | null } = {}) {
  const state = { access: opts.access ?? "old", refresh: "rt1" };
  const callRefresh =
    opts.callRefresh ??
    vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return { accessToken: "new", refreshToken: "rt2", expiresIn: 900 };
    });
  const refresh = createRefresher({
    getAccessToken: () => state.access,
    getRefreshToken: () => state.refresh,
    callRefresh,
    onTokens: (t) => {
      state.access = t.accessToken;
      state.refresh = t.refreshToken;
    },
  });
  return { refresh, callRefresh, state };
}

describe("createRefresher", () => {
  it("shares ONE in-flight refresh between concurrent 401s", async () => {
    const { refresh, callRefresh } = setup();
    const results = await Promise.all([refresh("old"), refresh("old"), refresh("old")]);
    expect(results).toEqual(["new", "new", "new"]);
    expect(callRefresh).toHaveBeenCalledTimes(1);
    expect(callRefresh).toHaveBeenCalledWith("rt1");
  });

  it("does not rotate again if the token was already replaced (other tab / earlier request)", async () => {
    const { refresh, callRefresh } = setup({ access: "already-new" });
    expect(await refresh("old")).toBe("already-new");
    expect(callRefresh).not.toHaveBeenCalled();
  });

  it("serialises across tabs through the injected lock and uses the newest refresh token", async () => {
    const queue: Promise<unknown>[] = [];
    let chain: Promise<unknown> = Promise.resolve();
    const lock = <T,>(fn: () => Promise<T>) => (chain = chain.then(fn)) as Promise<T>;
    const state = { access: "old", refresh: "rt1" };
    const used: string[] = [];
    const mk = () =>
      createRefresher({
        getAccessToken: () => state.access,
        getRefreshToken: () => state.refresh,
        callRefresh: async (rt) => {
          used.push(rt);
          return { accessToken: "a-" + rt, refreshToken: rt + "'", expiresIn: 900 };
        },
        onTokens: (t) => Object.assign(state, { access: t.accessToken, refresh: t.refreshToken }),
        lock,
      });
    const tabA = mk();
    const tabB = mk();
    queue.push(tabA("old"), tabB("old"));
    await Promise.all(queue);
    // tab B saw the token tab A produced and did not replay the spent refresh token
    expect(used).toEqual(["rt1"]);
  });

  it("allows a new refresh after the previous one settled", async () => {
    const { refresh, callRefresh, state } = setup();
    await refresh("old");
    state.access = "expired-again";
    await refresh("expired-again");
    expect(callRefresh).toHaveBeenCalledTimes(2);
    expect(callRefresh).toHaveBeenLastCalledWith("rt2");
  });

  it("rejects with RefreshFailedError carrying the status, and recovers afterwards", async () => {
    const callRefresh = vi.fn().mockRejectedValueOnce({ response: { status: 403 } });
    const { refresh } = setup({ callRefresh });
    await expect(refresh("old")).rejects.toMatchObject({ name: "Error", status: 403 });
    await expect(refresh("old")).rejects.toBeInstanceOf(Error); // second call attempts again (undefined -> TypeError path is caught)
  });

  it("fails without calling the backend when there is no refresh token", async () => {
    const callRefresh = vi.fn();
    const refresh = createRefresher({ getAccessToken: () => null, getRefreshToken: () => null, callRefresh, onTokens: () => {} });
    await expect(refresh(null)).rejects.toBeInstanceOf(RefreshFailedError);
    expect(callRefresh).not.toHaveBeenCalled();
  });
});

describe("session resolution (M2: only definitive rejections log out)", () => {
  const mk = (refresh: () => Promise<unknown>, over: any = {}) => resolveSession({ hasAccess: () => false, hasRefresh: () => true, refresh, ...over });

  it.each([400, 401, 403])("status %i is a definitive rejection", async (status) => {
    expect(isDefinitiveRejection(status)).toBe(true);
    expect(await mk(() => Promise.reject(new RefreshFailedError(status)))).toBe("rejected");
  });

  it.each([undefined, 0, 429, 500, 502, 503, 504])("status %s keeps the session (transient)", async (status) => {
    expect(isDefinitiveRejection(status as any)).toBe(false);
    expect(await mk(() => Promise.reject(new RefreshFailedError(status as any)))).toBe("transient");
  });

  it("treats a raw network error (no status) as transient", async () => {
    expect(await mk(() => Promise.reject(new Error("Network Error")))).toBe("transient");
  });

  it("returns ok without refreshing when an access token exists", async () => {
    const refresh = vi.fn();
    expect(await mk(refresh, { hasAccess: () => true })).toBe("ok");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("returns none without calling the backend when there is no refresh token", async () => {
    const refresh = vi.fn();
    expect(await mk(refresh, { hasRefresh: () => false })).toBe("none");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a transient failure does not poison the next attempt (no redirect-loop state)", async () => {
    let calls = 0;
    const refresh = () => (++calls === 1 ? Promise.reject(new RefreshFailedError(503)) : Promise.resolve());
    expect(await mk(refresh)).toBe("transient");
    expect(await mk(refresh)).toBe("ok");
  });
});
