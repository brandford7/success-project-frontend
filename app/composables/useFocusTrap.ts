// Dialog focus management shared by every modal, sheet and drawer:
// on activate, remember the trigger, lock page scroll and move focus into the panel; while active, Tab and Shift+Tab
// cycle inside it, focus that escapes is pulled back and Escape closes; on deactivate (or unmount), unlock and return
// focus to the trigger. A stack makes nested dialogs (a confirm over the admin drawer) behave: only the top one acts.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/** First candidate still in the page and focusable (the opener may have been re-rendered since). */
export function pickReturnTarget(candidates: (HTMLElement | null | undefined)[]): HTMLElement | null {
  for (const c of candidates) if (c && c.isConnected !== false && !(c as HTMLButtonElement).disabled) return c;
  return null;
}
/** The element to focus inside a container: its first focusable child, or the container if it is focusable. */
export function firstFocusable(container: Element | null | undefined): HTMLElement | null {
  if (!container) return null;
  return (container.querySelector?.(FOCUSABLE) as HTMLElement | null) ?? ((container as HTMLElement).tabIndex >= 0 ? (container as HTMLElement) : null);
}
const stack: symbol[] = [];
let locks = 0;
// Safari does not focus a button on click, so the control that was tapped is remembered as the return target.
let lastTapped: HTMLElement | null = null;
let tapListener = false;
function listenTaps() {
  if (tapListener || !import.meta.client) return;
  tapListener = true;
  document.addEventListener("pointerdown", (e) => { lastTapped = (e.target as Element)?.closest?.<HTMLElement>(FOCUSABLE) ?? null; }, true);
}

export function useFocusTrap(panel: Ref<HTMLElement | null>, opts: { onEscape: () => void; initial?: () => HTMLElement | null | undefined; returnTo?: () => HTMLElement | null | undefined }) {
  const id = Symbol("trap");
  listenTaps();
  let active = false;
  let previous: HTMLElement | null = null;
  const top = () => stack[stack.length - 1] === id;
  const items = () => Array.from(panel.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null || el === document.activeElement);

  function onKey(e: KeyboardEvent) {
    if (!active || !top()) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); opts.onEscape(); return; }
    if (e.key !== "Tab" || !panel.value) return;
    const els = items();
    if (!els.length) { e.preventDefault(); panel.value.focus(); return; }
    const first = els[0], last = els[els.length - 1];
    const inside = panel.value.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  }
  function onFocusIn(e: FocusEvent) {
    if (!active || !top() || !panel.value) return;
    const t = e.target as Node;
    if (!panel.value.contains(t) && !(t as Element).closest?.("[data-sonner-toaster]")) (items()[0] ?? panel.value).focus();
  }

  async function activate() {
    if (active || !import.meta.client) return;
    active = true;
    const a = document.activeElement as HTMLElement | null;
    previous = a && a !== document.body ? a : lastTapped && document.contains(lastTapped) ? lastTapped : null;
    stack.push(id);
    if (locks++ === 0) document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocusIn);
    await nextTick();
    const el = opts.initial?.() ?? items()[0] ?? panel.value;
    el?.focus({ preventScroll: true });
  }
  function deactivate() {
    if (!active || !import.meta.client) return;
    active = false;
    const i = stack.indexOf(id);
    if (i >= 0) stack.splice(i, 1);
    if (--locks <= 0) { locks = 0; document.body.style.overflow = ""; }
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("focusin", onFocusIn);
    const prev = previous;
    previous = null;
    // after the dialog is gone and any list behind it has re-rendered: the caller's target first (looked up again
    // now, so a replaced row is found), then the element that was focused when the dialog opened
    setTimeout(() => { pickReturnTarget([opts.returnTo?.(), prev])?.focus({ preventScroll: true }); }, 0);
  }
  onBeforeUnmount(deactivate);
  return { activate, deactivate };
}
