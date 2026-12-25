// Idempotent submit for "Publish N tips" (tests/idempotency.test.ts):
// - double clicks while a request is in flight share that request (one call);
// - a retry of the SAME content after a failure reuses the same Idempotency-Key, so the server never creates twice;
// - changed content gets a new key; after success the key is retired.
export function newIdempotencyKey(): string {
  const c: any = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return "k-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

export function createIdempotentSubmitter<P, R>(send: (payload: P, key: string) => Promise<R>, makeKey: () => string = newIdempotencyKey) {
  let inflight: Promise<R> | null = null;
  let key: string | null = null;
  let keyFor: string | null = null;
  return {
    submit(payload: P): Promise<R> {
      if (inflight) return inflight;
      const content = JSON.stringify(payload);
      if (!key || keyFor !== content) { key = makeKey(); keyFor = content; }
      const k = key;
      inflight = send(payload, k).then(
        (r) => { key = null; keyFor = null; inflight = null; return r; },
        (e) => { inflight = null; throw e; }, // same content retried later keeps the key
      );
      return inflight;
    },
    /** forget the key: the next submit is a new batch */
    reset() { key = null; keyFor = null; },
    get busy() { return inflight !== null; },
    get currentKey() { return key; },
  };
}
