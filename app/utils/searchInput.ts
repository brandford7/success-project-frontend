// Team search input behaviour (unit tested in tests/search-input.test.ts).
// - applies ~300 ms after typing stops; Enter applies now; clearing or Escape applies "" now
// - searches from 2 characters (shorter means "no search"); trims and caps length (API: 2-60 characters)
// - never re-applies the value that is already applied; sync() follows the URL (back/forward) without applying

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 60; // API limit: 2-60 characters

export function normalizeSearch(v: string, min = SEARCH_MIN, max = SEARCH_MAX): string {
  const t = (v ?? "").trim().replace(/\s+/g, " ").slice(0, max).trim();
  return t.length >= min ? t : "";
}

export function createSearchInput(onApply: (q: string) => void, opts: { delay?: number; min?: number; max?: number } = {}) {
  const delay = opts.delay ?? 300;
  let applied = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => { if (timer) clearTimeout(timer); timer = null; };
  const apply = (q: string) => { cancel(); if (q !== applied) { applied = q; onApply(q); } };
  return {
    input(raw: string) {
      const q = normalizeSearch(raw, opts.min, opts.max);
      if (!(raw ?? "").trim()) return apply(""); // cleared: reset at once
      cancel();
      timer = setTimeout(() => apply(q), delay);
    },
    submit(raw: string) { apply(normalizeSearch(raw, opts.min, opts.max)); },
    clear() { apply(""); },
    sync(q: string) { cancel(); applied = q; },
    cancel,
    get applied() { return applied; },
    get pending() { return timer !== null; },
  };
}

/** Only the newest request counts: start() aborts the previous one and isCurrent() tells a response whether to apply. */
export function createLatestGate() {
  let seq = 0;
  let ctrl: AbortController | null = null;
  return {
    start() {
      ctrl?.abort();
      const c = typeof AbortController !== "undefined" ? new AbortController() : null;
      ctrl = c;
      const id = ++seq;
      return { id, signal: c?.signal, isCurrent: () => id === seq };
    },
  };
}
