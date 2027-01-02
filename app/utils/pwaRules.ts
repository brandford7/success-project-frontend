/**
 * Pure PWA / push decision logic (no DOM access) so it can be unit tested.
 */

export type PushPermission = "default" | "granted" | "denied";

export type PushUiState =
  | "unsupported" // no service worker / PushManager / Notification: hide all push UI
  | "server-disabled" // backend reports enabled:false (or 503): hide all push UI
  | "ios-install" // iOS/iPadOS Safari tab: push only works from the installed home-screen app
  | "ios-update" // installed iOS app without Web Push: iOS/iPadOS older than 16.4
  | "denied" // permission blocked: show how to re-enable, never re-prompt
  | "ready" // can ask (permission default) or re-subscribe (granted but no subscription)
  | "subscribed"; // this device is subscribed

export interface PushEnv {
  supported: boolean; // serviceWorker && PushManager && Notification
  serverEnabled: boolean | null; // null = config not loaded yet
  permission: PushPermission;
  isIos: boolean;
  isStandalone: boolean;
  hasSubscription: boolean;
}

export function resolvePushState(e: PushEnv): PushUiState {
  // iOS Safari (not installed): PushManager is absent there, so check this BEFORE "unsupported" to explain why
  if (e.isIos && !e.isStandalone) return "ios-install";
  // installed, but no PushManager: only iOS/iPadOS < 16.4 (say so instead of hiding everything)
  if (e.isIos && !e.supported) return "ios-update";
  if (!e.supported) return "unsupported";
  if (e.serverEnabled === false) return "server-disabled";
  if (e.permission === "denied") return "denied";
  if (e.permission === "granted" && e.hasSubscription) return "subscribed";
  return "ready";
}

/** The pre-prompt (explainer) may only appear after a meaningful moment, never on first load. */
export function shouldShowPushPrePrompt(a: { state: PushUiState; signedIn: boolean; predictions: number; dismissedAt: number | null; now: number }): boolean {
  if (a.state !== "ready" || !a.signedIn) return false;
  if (a.predictions < 1) return false;
  if (a.dismissedAt && a.now - a.dismissedAt < 14 * 864e5) return false;
  return true;
}

/**
 * Nudge for signed-in users who have not turned notifications on yet on this device: in the INSTALLED app (the usual
 * reason an installed app "never gets notifications") and, since Jan 2027, in normal browser tabs where Web Push
 * works (Android Chrome, desktop browsers). It is a banner with a button; the permission prompt only ever follows
 * that tap. Browser tabs wait for a second visit day or a first prediction, so nobody is asked on their first visit.
 * Push available and server ready, not on pages that already show the settings, never on top of the install banner,
 * and quiet for 14 days after "Not now" (shared with the prediction pre-prompt). iPhone Safari tabs have no Web Push
 * (state "ios-install"), so they get the install banner's Add to Home Screen steps instead.
 */
export function shouldShowPushNudge(a: {
  state: PushUiState;
  serverEnabled: boolean | null;
  signedIn: boolean;
  standalone: boolean;
  path: string;
  dismissedAt: number | null;
  now: number;
  visitDays?: number;
  predictions?: number;
  installPromptVisible?: boolean;
}): boolean {
  if (!a.signedIn || a.state !== "ready" || a.serverEnabled !== true) return false;
  if (a.installPromptVisible) return false;
  if (!a.standalone && (a.visitDays ?? 0) < 2 && (a.predictions ?? 0) < 1) return false;
  if (/^\/(profile|admin|auth|predictions)(\/|$)/.test(a.path)) return false;
  if (a.dismissedAt && a.now - a.dismissedAt < 14 * 864e5) return false;
  return true;
}

export interface PwaMemory {
  days: string[]; // distinct visit days (YYYY-MM-DD), capped
  predictions: number;
  installDismissedAt: number | null;
  installed: boolean;
  pushDismissedAt: number | null;
}

export const emptyMemory = (): PwaMemory => ({ days: [], predictions: 0, installDismissedAt: null, installed: false, pushDismissedAt: null });

export function recordVisit(m: PwaMemory, today: string): PwaMemory {
  if (m.days.includes(today)) return m;
  return { ...m, days: [...m.days, today].slice(-30) };
}

/** Install prompt: only after a second visit day or the first prediction, once, dismissible and remembered (30 days). */
export function shouldShowInstallPrompt(a: {
  mem: PwaMemory;
  now: number;
  standalone: boolean;
  canPrompt: boolean; // beforeinstallprompt captured
  iosSafari: boolean; // iOS Safari tab: show manual instructions
  consentDecided: boolean; // do not stack on top of the cookie banner
}): boolean {
  if (a.standalone || a.mem.installed) return false;
  if (!a.canPrompt && !a.iosSafari) return false;
  if (!a.consentDecided) return false;
  if (a.mem.installDismissedAt && a.now - a.mem.installDismissedAt < 30 * 864e5) return false;
  return a.mem.days.length >= 2 || a.mem.predictions >= 1;
}

export function detectIos(ua: string, maxTouchPoints = 0, platform = ""): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1);
}

export function isIosSafari(ua: string, maxTouchPoints = 0, platform = ""): boolean {
  if (!detectIos(ua, maxTouchPoints, platform)) return false;
  // in-app browsers and other iOS browsers cannot "Add to Home Screen" the same way
  return /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|Line\//.test(ua);
}

/** Service worker update flow: a waiting worker is applied ONLY after an explicit user action. */
export type UpdateState = "idle" | "ready" | "applying";
export function nextUpdateState(s: UpdateState, ev: "waiting" | "accept" | "controllerchange"): UpdateState {
  if (ev === "waiting") return s === "idle" ? "ready" : s;
  if (ev === "accept") return s === "ready" ? "applying" : s;
  // controllerchange: reload only when the user asked for it (never a surprise reload)
  return s;
}
export const shouldReloadOnControllerChange = (s: UpdateState) => s === "applying";

/** base64url -> Uint8Array (applicationServerKey). */
export function urlBase64ToUint8Array(b64: string): Uint8Array {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
