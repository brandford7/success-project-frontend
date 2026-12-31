// The visitor's own currency choice from the VIP page switcher, kept in localStorage (browser only, so cached
// server renders never depend on it). Null = no choice: the API picks the visitor's country currency, else GHS.
const KEY = "ssb.currency";
const CODE = /^[A-Z]{3}$/;

export function readCurrencyChoice(): string | null {
  if (!import.meta.client) return null;
  try { const v = localStorage.getItem(KEY); return v && CODE.test(v) ? v : null; } catch { return null; }
}

export function saveCurrencyChoice(code: string): void {
  if (!import.meta.client || !CODE.test(code)) return;
  try { localStorage.setItem(KEY, code); } catch {}
}
