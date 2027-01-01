import type { Ref } from "vue";
import { siteClickPath } from "~/utils/promo-proxy";
import { VIP_HIDDEN, apiUrl, createViewReporter, hiddenForViewer, normalizePromotions, postViews, withTipId, type Placement, type PromoItem, type ViewReporter } from "~/utils/promotions";

// Partner promotions for one placement (backend/PROMOTIONS_API.md).
// - `server: true` renders the offers in the SSR HTML (tip page, /bookmakers); otherwise they load on the client after
//   hydration and never hold up rendering (home, dashboard, footer, list rows: these depend on the viewer).
// - VIP rule: home, dashboard and list_row are neither requested nor rendered for a VIP (the API applies the same
//   rule when a token is sent). tip_line, bookmakers and footer stay.
// - Any error or an empty list renders nothing.
// - Transport (the API trusts the visitor's country/IP only from the Nuxt server): during SSR the API is called
//   directly with the X-SSR-* headers (plugins/api.ts); in the browser through the same-origin /promo/list route,
//   which adds them and forwards the Bearer token. Clicks go through /go/<slug>, views through /promo/views.
export function usePromotions(
  placement: Placement,
  opts: { tipId?: MaybeRefOrGetter<string | undefined>; server?: boolean; enabled?: MaybeRefOrGetter<boolean>; key?: string } = {},
) {
  const api = useApiServices();
  const auth = useAuthStore();
  const isVip = () => !!auth.hasActiveVip;
  // VIP-hidden placements wait for the session to be restored from storage (after hydration, plugins/api.ts): before
  // that every visitor looks like a guest, so a VIP would request, and could briefly see, an offer meant to be hidden.
  const sessionKnown = () => !VIP_HIDDEN.includes(placement) || (import.meta.client && auth.hydrated);
  const enabled = () => sessionKnown() && (opts.enabled === undefined ? true : !!toValue(opts.enabled));
  const tipId = () => toValue(opts.tipId) || undefined;

  const { data, status, refresh } = useAsyncData<PromoItem[]>(
    opts.key ?? `promo:${placement}:${tipId() ?? ""}`,
    async () => {
      if (!enabled() || hiddenForViewer(placement, isVip())) return [];
      try {
        const tid = tipId();
        const raw = import.meta.server
          ? await api.promotions.list(placement, tid)
          : await $fetch<unknown>("/promo/list", {
              query: { placement, ...(tid ? { tipId: tid } : {}) },
              headers: auth.token ? { Authorization: `Bearer ${auth.token}` } : {},
              timeout: 10000,
            });
        return normalizePromotions(raw, placement);
      } catch {
        return []; // a failed promo request never shows an error or an empty box
      }
    },
    {
      server: !!opts.server, lazy: !opts.server, default: () => [],
      watch: VIP_HIDDEN.includes(placement) ? [enabled, isVip] : [enabled],
      // client-loaded placements never reuse cached data: the session is restored while Nuxt still counts as
      // hydrating, and the default getCachedData then answered the watcher's refetch with the empty first result.
      ...(opts.server ? {} : { getCachedData: () => undefined }),
    },
  );

  const items = computed<PromoItem[]>(() => (hiddenForViewer(placement, isVip()) || !enabled() ? [] : data.value ?? []));
  return {
    items,
    status,
    refresh,
    /** same-origin click link (/go/<slug>?p=&t=, tip id added when given); "" when the click URL is not valid */
    href: (item: PromoItem, forTip?: string) => siteClickPath(withTipId(item.clickUrl, forTip ?? tipId())),
  };
}

/** Absolute logo URL (from the API origin) or "" when the partner has no logo. */
export function usePromoLogoSrc(item: MaybeRefOrGetter<Pick<PromoItem, "logoUrl">>) {
  const apiBase = String(useRuntimeConfig().public.apiBase || "");
  return computed(() => {
    const it = toValue(item);
    return it.logoUrl ? apiUrl(it.logoUrl, apiBase) : "";
  });
}

let reporter: ViewReporter | null = null;
function viewReporter(router: ReturnType<typeof useRouter>): ViewReporter {
  if (reporter) return reporter;
  const url = "/promo/views"; // same origin: the Nuxt server forwards with the visitor's trusted IP
  const r = createViewReporter((items) => postViews(url, items, window.fetch?.bind(window)));
  window.addEventListener("pagehide", () => r.flush(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") r.flush(true); });
  router.afterEach((to, from) => { if (to.path !== from.path) r.reset(); }); // a new page view may count again
  reporter = r;
  return r;
}

/**
 * Counts a view when at least half of `el` has been on screen. One observer per unit, disconnected after the first
 * view; the reporter batches and deduplicates (partner, placement) per page view.
 */
export function usePromoViews(el: Ref<HTMLElement | null>, items: MaybeRefOrGetter<PromoItem[]>) {
  if (import.meta.server) return;
  const router = useRouter(); // captured in setup: the observer callback runs outside any component/Nuxt context
  let io: IntersectionObserver | null = null;
  const stop = () => { io?.disconnect(); io = null; };
  const start = () => {
    stop();
    const node = el.value;
    const list = toValue(items);
    if (!node || !list.length || !("IntersectionObserver" in window)) return;
    io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      const r = viewReporter(router);
      for (const it of toValue(items)) r.add({ partnerId: it.id, placement: it.placement });
      stop();
    }, { threshold: 0.5 });
    io.observe(node);
  };
  onMounted(() => watch([el, () => toValue(items).map((i) => i.id).join()], start, { immediate: true }));
  onBeforeUnmount(stop);
}
