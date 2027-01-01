import { siteClickPath } from "~/utils/promo-proxy";
import { normalizeSlips, slipLive, type BookingPlacement, type Slip, type SlipCode } from "~/utils/booking";

// Booking codes for one placement (backend/PROMOTIONS_API.md, "Booking codes and the sign-up reward").
// Always loaded in the browser after the session is known: home and /tips/today are shared SWR-cached renders, and
// VIP codes depend on the viewer, so nothing here is ever part of a server render. Through the same-origin
// /promo/booking route, which adds the visitor's trusted country/IP and forwards the Bearer token.
// Any error or an empty answer renders nothing (the caller shows its usual content).
export function useBookingSlips(placement: BookingPlacement, opts: { tipId?: MaybeRefOrGetter<string | undefined> } = {}) {
  const auth = useAuthStore();
  const tipId = () => toValue(opts.tipId) || undefined;
  const ready = () => import.meta.client && auth.hydrated && (placement !== "tip" || !!tipId());

  const { data, status } = useAsyncData<Slip[]>(
    `booking:${placement}:${tipId() ?? ""}`,
    async () => {
      if (!ready()) return [];
      try {
        const tid = tipId();
        const raw = await $fetch<unknown>("/promo/booking", {
          query: { placement, ...(tid ? { tipId: tid } : {}) },
          headers: auth.token ? { Authorization: `Bearer ${auth.token}` } : {},
          timeout: 10000,
        });
        return normalizeSlips(raw);
      } catch {
        return [];
      }
    },
    { server: false, lazy: true, default: () => [], watch: [ready, () => auth.hasActiveVip, tipId], getCachedData: () => undefined },
  );

  // `now` is null until mounted, then once a minute: a page left open drops a code once it is no longer valid.
  const now = ref<number | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => { now.value = Date.now(); timer = setInterval(() => (now.value = Date.now()), 60_000); });
  onBeforeUnmount(() => clearInterval(timer));

  const slips = computed<Slip[]>(() => (now.value === null ? [] : (data.value ?? []).filter((s) => slipLive(s, now.value))));
  return {
    slips,
    status,
    /** same-origin tracked link (/go/<slug>?p=booking[&t=]); "" when the URL is not valid */
    href: (c: SlipCode) => siteClickPath(c.clickUrl),
  };
}
