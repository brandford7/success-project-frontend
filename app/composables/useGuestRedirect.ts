/**
 * Guest-only pages (login/register) are server-rendered. A visitor who already has a stored session would
 * otherwise see the form paint and then jump away (layout shift). This tiny head script redirects before first paint.
 * It is a constant string, so its CSP hash is stable.
 */
export const GUEST_REDIRECT_SCRIPT = "try{if(localStorage.getItem('ssb.session.v1'))location.replace('/dashboard')}catch(e){}";
export function useGuestRedirect() {
  // Server only: on a client-side route change unhead would inject the inline script into the live DOM, where the
  // landing page's CSP (hashes of ITS scripts only) blocks it and logs a violation. The guest middleware covers SPA navigation.
  if (import.meta.server) useHead({ script: [{ innerHTML: GUEST_REDIRECT_SCRIPT, tagPosition: "head" }] });
}
