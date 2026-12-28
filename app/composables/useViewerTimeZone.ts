import type { Ref } from "vue";
import { initialViewerZone, browserTimeZone } from "~/utils/format";

/**
 * The visitor's IANA time zone for showing kickoff times, as a ref.
 * - Server render and hydration: undefined, so every time renders as GMT and the HTML matches on both sides.
 * - After mount: the browser's zone (Intl), so times switch to local ("20:45 IST") without a hydration mismatch.
 * - Components created later (client-side navigation) get the browser zone straight away.
 * Pass the ref's value as the `tz` argument of formatKickoff / formatKickoffTime / formatDay / dayGroup / zoneLabel.
 */
export function useViewerTimeZone(): Ref<string | undefined> {
  const nuxtApp = useNuxtApp();
  const tz = ref<string | undefined>(initialViewerZone(!!import.meta.client, !!nuxtApp.isHydrating));
  if (import.meta.client && tz.value === undefined) onMounted(() => { tz.value = browserTimeZone(); });
  return tz;
}
