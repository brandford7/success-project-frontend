import type { Plan, Subscription, Transaction, Paginated, PaymentVerifyResponse, InitializePaymentResponse, PricingView, AdminPricing, Gateway } from "~/types/billing";
import type { MyStats, Streaks, Badge, LeaderboardResponse, LeaderboardPeriod, Prediction, PredictedOutcome } from "~/types/gamification";
import type { SessionInfo, User } from "~/types/auth";
import type { NotificationPreferences, PushDevice } from "~/types/notifications";
import type { PaginatedTipsResponse, QueryTipsDto, Tip, TipStatistics } from "~/types/tip";
import type { AdminPartner, PartnerInput, PromoSettings, PromoStats } from "~/types/promotions";
import type { Placement } from "~/utils/promotions";
import type { AdminBookingCode, AdminBookingTip, AdminRewardClaim, AdminRewardClaimList, BookingCodeInput, MyRewardClaim, RewardClaimStatus } from "~/utils/booking";
import type {
  AdminTipsterDetail, AdminTipsterList, MyTipster, OwnTipsterProfile, OwnTipsterTip, Paged, PublicTipsterProfile, TipsterApplication,
  OddsCorrection, SettleCheck, StrikeResult, TipsterListItem, TipsterSort, TipsterStatus, TipsterTipEditInput, TipsterTipInput,
} from "~/types/tipsters";

/** Thin, typed wrappers around the backend. Pages/components never build URLs themselves. */
export function useApiServices() {
  const { $api } = useNuxtApp();

  return {
    tips: {
      list: (q: QueryTipsDto = {}, signal?: AbortSignal) => $api.get<PaginatedTipsResponse>("/tips", { params: q, signal }).then((r) => r.data),
      vip: (q: QueryTipsDto = {}, signal?: AbortSignal) => $api.get<PaginatedTipsResponse>("/tips/vip", { params: q, signal }).then((r) => r.data),
      /** settled-tip counts and the latest settled tips, in one call: { won, lost, void, total, recent[] } */
      record: (q: { access: "free" | "all"; limit?: number }) => $api.get<unknown>("/tips/record", { params: q }).then((r) => r.data),
      /** leagues with counts and tips per day for a filter set (shape normalised by utils/tipFilters normalizeFacets) */
      facets: (q: QueryTipsDto = {}, signal?: AbortSignal) => $api.get<unknown>("/tips/facets", { params: q, signal }).then((r) => r.data),
      /** locked VIP teasers for public pages: { data: [{ id, match, league, kickoffTime, status }] }, never the pick */
      teasers: (q: { startDate?: string; endDate?: string; league?: string; limit?: number } = {}) => $api.get<{ data: Pick<Tip, "id" | "match" | "league" | "kickoffTime" | "status">[] }>("/tips/teasers", { params: q }).then((r) => r.data),
      get: (id: string) => $api.get<Tip>(`/tips/${id}`).then((r) => r.data),
      stats: () => $api.get<TipStatistics>("/tips/statistics").then((r) => r.data),
    },
    /** Tipster marketplace: public list and profiles, and the signed-in tipster's own profile and tips. */
    tipsters: {
      list: (q: { sort?: TipsterSort; page?: number; limit?: number } = {}) => $api.get<Paged<TipsterListItem>>("/tipsters", { params: q }).then((r) => r.data),
      profile: (handle: string, page = 1) => $api.get<PublicTipsterProfile>(`/tipsters/${encodeURIComponent(handle)}`, { params: page > 1 ? { page } : {} }).then((r) => r.data),
      me: () => $api.get<MyTipster>("/tipsters/me").then((r) => r.data),
      apply: (body: TipsterApplication) => $api.post<{ profile: OwnTipsterProfile }>("/tipsters/apply", body).then((r) => r.data.profile),
      updateMe: (body: Partial<TipsterApplication>) => $api.patch<{ profile: OwnTipsterProfile }>("/tipsters/me", body).then((r) => r.data.profile),
      myTips: (page = 1) => $api.get<{ upcoming: OwnTipsterTip[]; settled: Paged<OwnTipsterTip> }>("/tipsters/me/tips", { params: { page } }).then((r) => r.data),
      postTip: (body: TipsterTipInput) => $api.post<OwnTipsterTip>("/tipsters/me/tips", body).then((r) => r.data),
      updateTip: (id: string, body: TipsterTipEditInput) => $api.patch<OwnTipsterTip>(`/tipsters/me/tips/${id}`, body).then((r) => r.data),
      /** Withdraw within 10 minutes of posting (never deleted; the profile shows the count). */
      withdrawTip: (id: string) => $api.post<{ withdrawnAt: string }>(`/tipsters/me/tips/${id}/withdraw`).then((r) => r.data),
    },
    /** Tipster review (admin only). */
    adminTipsters: {
      list: (q: { status?: TipsterStatus; page?: number; limit?: number } = {}) => $api.get<AdminTipsterList>("/admin/tipsters", { params: q }).then((r) => r.data),
      get: (id: string) => $api.get<AdminTipsterDetail>(`/admin/tipsters/${id}`).then((r) => r.data),
      approve: (id: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/approve`).then((r) => r.data.profile),
      reject: (id: string, reason: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/reject`, { reason }).then((r) => r.data.profile),
      suspend: (id: string, reason: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/suspend`, { reason }).then((r) => r.data.profile),
      reinstate: (id: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/reinstate`).then((r) => r.data.profile),
      /** Waiting profile changes (display name, bio, leagues), approved or rejected together. */
      approveChanges: (id: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/changes/approve`).then((r) => r.data.profile),
      rejectChanges: (id: string) => $api.post<{ profile: OwnTipsterProfile }>(`/admin/tipsters/${id}/changes/reject`).then((r) => r.data.profile),
      /** Posted time, kickoff and late-post warnings for tipster tips in the settle queue. */
      settleChecks: (ids: string[]) => $api.post<{ data: SettleCheck[] }>("/admin/tipsters/tips/checks", { ids }).then((r) => r.data.data),
      /** Set a tipster tip to the real odds (logged with the reason, shown on the tip). */
      correctOdds: (tipId: string, odds: number, reason: string) => $api.post<OddsCorrection>(`/admin/tipsters/tips/${tipId}/odds`, { odds, reason }).then((r) => r.data),
      /** Hide a tipster tip's reasoning (logged; the public sees "Reasoning hidden by admin"). */
      hideReasoning: (tipId: string, reason: string) => $api.post<{ tipId: string; reasoningHiddenAt: string }>(`/admin/tipsters/tips/${tipId}/hide-reasoning`, { reason }).then((r) => r.data),
      /** Void a tipster tip as posted after kick-off / wrong fixture, with a strike on the tipster. */
      strike: (tipId: string, reason: string) => $api.post<StrikeResult>(`/admin/tipsters/tips/${tipId}/strike`, { reason }).then((r) => r.data),
    },
    leagues: {
      popular: (limit = 10) => $api.get<{ name: string; country?: string }[]>("/leagues/popular", { params: { limit } }).then((r) => r.data),
      /** public league search (name or country), busiest first, max 20 */
      search: (q: string) => $api.get<{ id: string; name: string; country: string }[]>("/leagues/search", { params: { q } }).then((r) => r.data),
    },
    auth: {
      verifyEmail: (token: string) => $api.post<{ message: string }>("/auth/verify-email", { token }, { skipAuthRefresh: true }).then((r) => r.data),
      resendVerification: () => $api.post<{ message: string }>("/auth/resend-verification").then((r) => r.data),
      sessions: () => $api.get<SessionInfo[]>("/auth/sessions").then((r) => r.data),
      revokeSession: (id: string) => $api.delete(`/auth/sessions/${id}`),
      logoutAll: () => $api.post<{ message: string }>("/auth/logout-all"),
      changePassword: (currentPassword: string, newPassword: string) => $api.post<{ message: string }>("/auth/change-password", { currentPassword, newPassword }),
      me: () => $api.get<User>("/users/me").then((r) => r.data),
      /** add an email or start changing it: held as pendingEmail until its emailed link is clicked */
      requestEmailChange: (email: string, currentPassword: string) => $api.post<User>("/auth/me/email", { email, currentPassword }).then((r) => r.data),
      cancelPendingEmail: () => $api.delete<User>("/auth/me/pending-email").then((r) => r.data),
      /** contact phone in E.164: saved as not verified, never a sign-in identifier */
      setContactPhone: (phoneNumber: string, currentPassword: string) => $api.put<User>("/auth/me/phone", { phoneNumber, currentPassword }).then((r) => r.data),
      removeContactPhone: () => $api.delete<User>("/auth/me/phone").then((r) => r.data),
    },
    billing: {
      /**
       * Plans in the visitor's currency. On the server the API gets the visitor's country from the X-SSR-* headers
       * (plugins/api.ts); in the browser the same-origin /billing/pricing route adds them (server/routes/billing).
       * `currency` is the visitor's own choice from the switcher; the API falls back to the country, then GHS.
       */
      pricing: (currency?: string | null) =>
        import.meta.server
          ? $api.get<PricingView>("/subscriptions/pricing", { params: currency ? { currency } : {} }).then((r) => r.data)
          : $fetch<PricingView>("/billing/pricing", { query: currency ? { currency } : {} }),
      plans: (currency?: string | null) =>
        import.meta.server
          ? $api.get<Plan[]>("/subscriptions/plans", { params: currency ? { currency } : {} }).then((r) => r.data)
          : $fetch<PricingView>("/billing/pricing", { query: currency ? { currency } : {} }).then((r) => r.plans),
      mySubscription: () => $api.get<Subscription | null>("/subscriptions/me").then((r) => r.data || null),
      transactions: (page = 1, limit = 10) => $api.get<Paginated<Transaction>>("/subscriptions/me/transactions", { params: { page, limit } }).then((r) => r.data),
      cancel: () => $api.post<Subscription>("/subscriptions/me/cancel").then((r) => r.data),
      reactivate: () => $api.post<Subscription>("/subscriptions/me/reactivate").then((r) => r.data),
      config: () => $api.get("/payments/config").then((r) => r.data),
      /** the server looks up the price for the plan, currency and gateway; never an amount from here */
      initialize: (planCode: string, gateway: Gateway, currency: string) =>
        $api.post<InitializePaymentResponse>("/payments/initialize", { planCode, gateway, currency }, { retryConflict: true }).then((r) => r.data),
      verify: (reference: string, gateway: string) => $api.get<PaymentVerifyResponse>("/payments/verify", { params: { reference, gateway } }).then((r) => r.data),
    },
    gamification: {
      stats: () => $api.get<MyStats>("/gamification/me/stats").then((r) => r.data),
      myBadges: () => $api.get<Badge[]>("/gamification/me/badges").then((r) => r.data),
      streaks: () => $api.get<Streaks>("/gamification/me/streaks").then((r) => r.data),
      checkIn: () => $api.post("/gamification/me/check-in").then((r) => r.data),
      predict: (body: { tipId: string; predictedOutcome: PredictedOutcome; predictedHomeScore?: number; predictedAwayScore?: number }) =>
        $api.post<Prediction>("/gamification/predictions", body).then((r) => r.data),
      predictions: (page = 1, limit = 20, status?: string) =>
        $api.get<Paginated<Prediction>>("/gamification/predictions", { params: { page, limit, ...(status ? { status } : {}) } }).then((r) => r.data),
      badges: () => $api.get<Badge[]>("/gamification/badges").then((r) => r.data),
      leaderboard: (period: LeaderboardPeriod, page = 1, limit = 20) =>
        $api.get<LeaderboardResponse>("/gamification/leaderboard", { params: { period, page, limit } }).then((r) => r.data),
    },
    notifications: {
      config: () => $api.get<{ enabled: boolean; publicKey: string | null }>("/notifications/config").then((r) => r.data),
      subscribe: (body: { endpoint: string; expirationTime?: number; keys: { p256dh: string; auth: string } }) => $api.post("/notifications/subscribe", body).then((r) => r.data),
      unsubscribe: (endpoint: string) => $api.delete("/notifications/subscribe", { data: { endpoint } }),
      devices: () => $api.get<PushDevice[]>("/notifications/subscriptions").then((r) => r.data),
      preferences: () => $api.get<NotificationPreferences>("/notifications/preferences").then((r) => r.data),
      putPreferences: (p: Partial<NotificationPreferences>) => $api.put<NotificationPreferences>("/notifications/preferences", p).then((r) => r.data),
      test: () => $api.post<{ devices: number; delivered: number }>("/notifications/test").then((r) => r.data),
    },
    /** Partner promotions (backend/PROMOTIONS_API.md). Public; a token, when held, lets the API apply the VIP rule. */
    promotions: {
      /** raw { placement, items } (normalised by utils/promotions normalizePromotions) */
      list: (placement: Placement, tipId?: string) =>
        $api.get<unknown>("/promotions", { params: { placement, ...(tipId ? { tipId } : {}) } }).then((r) => r.data),
    },
    /** 7-day VIP sign-up reward: the signed-in member's requests. */
    rewards: {
      mine: () => $api.get<{ items: MyRewardClaim[] }>("/promotions/reward-claims/me").then((r) => r.data.items ?? []),
      submit: (body: { partnerId: string; accountId: string; note?: string | null }) => $api.post<MyRewardClaim>("/promotions/reward-claims", body).then((r) => r.data),
    },
    /** Booking codes admin (admin only). */
    adminBooking: {
      list: () => $api.get<{ items: AdminBookingCode[] }>("/admin/promotions/booking-codes").then((r) => r.data.items ?? []),
      tips: () => $api.get<{ items: AdminBookingTip[] }>("/admin/promotions/booking-codes/tips").then((r) => r.data.items ?? []),
      create: (body: BookingCodeInput) => $api.post<AdminBookingCode>("/admin/promotions/booking-codes", body).then((r) => r.data),
      remove: (id: string) => $api.delete(`/admin/promotions/booking-codes/${id}`),
    },
    /** Reward claim review (admin only). */
    adminRewards: {
      list: (status?: RewardClaimStatus, page = 1) => $api.get<AdminRewardClaimList>("/admin/promotions/reward-claims", { params: { ...(status ? { status } : {}), page } }).then((r) => r.data),
      approve: (id: string) => $api.post<AdminRewardClaim>(`/admin/promotions/reward-claims/${id}/approve`).then((r) => r.data),
      reject: (id: string, reason: string) => $api.post<AdminRewardClaim>(`/admin/promotions/reward-claims/${id}/reject`, { reason }).then((r) => r.data),
    },
    /** Partner promotions admin (admin only). */
    adminPromotions: {
      list: () => $api.get<{ items: AdminPartner[] }>("/admin/promotions").then((r) => r.data.items ?? []),
      create: (body: PartnerInput) => $api.post<AdminPartner>("/admin/promotions", body).then((r) => r.data),
      update: (id: string, body: Partial<PartnerInput>) => $api.patch<AdminPartner>(`/admin/promotions/${id}`, body).then((r) => r.data),
      remove: (id: string) => $api.delete(`/admin/promotions/${id}`),
      /** multipart, field `logo`; Content-Type is set so axios does not JSON-encode the FormData (the browser adds the boundary) */
      uploadLogo: (id: string, file: File) => {
        const fd = new FormData();
        fd.append("logo", file);
        return $api.post<AdminPartner>(`/admin/promotions/${id}/logo`, fd, { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 }).then((r) => r.data);
      },
      removeLogo: (id: string) => $api.delete<AdminPartner>(`/admin/promotions/${id}/logo`).then((r) => r.data),
      reorder: (ids: string[]) => $api.post<{ items: AdminPartner[] }>("/admin/promotions/reorder", { ids }).then((r) => r.data.items ?? []),
      settings: () => $api.get<PromoSettings>("/admin/promotions/settings").then((r) => r.data),
      saveSettings: (body: Partial<PromoSettings>) => $api.patch<PromoSettings>("/admin/promotions/settings", body).then((r) => r.data),
      stats: (from?: string, to?: string) => $api.get<PromoStats>("/admin/promotions/stats", { params: { from, to } }).then((r) => r.data),
    },
    /** Admin posting tools (admin only). */
    adminTips: {
      /** server parse of quick-post lines (max 50); never saves */
      parse: (text: string, opts: { defaultLeague?: string; defaultIsVip?: boolean; acceptNewNames?: boolean } = {}) =>
        $api.post<{ drafts: any[] }>("/admin/tips/parse", { text, ...opts }).then((r) => r.data),
      /** up to 50 tips in one request; the same idempotencyKey returns the first result (replayed); 409 = already submitting */
      bulkCreate: (tips: unknown[], idempotencyKey: string, partial = true) =>
        $api.post<{ idempotencyKey: string; created: number | unknown[]; replayed?: boolean; results: { index: number; ok: boolean; id?: string; errors?: unknown[] }[] }>(
          "/admin/tips/bulk", { idempotencyKey, partial, tips }, { headers: { "Idempotency-Key": idempotencyKey } }).then((r) => r.data),
      create: (tip: unknown) => $api.post<Tip>("/tips", tip).then((r) => r.data),
      /** our own history: { type, items: [{ value, uses, lastUsedAt, league?, country?, category? }] } */
      autocomplete: (type: "team" | "league" | "pick", q: string, limit = 8) =>
        $api.get<unknown>("/admin/autocomplete", { params: { type, q, limit } }).then((r) => r.data),
      /** a draft copy of a tip with kickoffTime null (not saved) */
      duplicate: (id: string) => $api.post<any>(`/admin/tips/${id}/duplicate`).then((r) => r.data),
      /** move or cancel a schedule: null = publish now → { id, publishAt, scheduled } */
      setSchedule: (id: string, publishAt: string | null) => $api.patch<{ id: string; publishAt: string | null; scheduled: boolean }>(`/admin/tips/${id}/schedule`, { publishAt }).then((r) => r.data),
      /** settle many: dryRun returns suggestedStatus per row; a real run needs a confirmed status on every row */
      settleBulk: (rows: { tipId: string; homeScore: number; awayScore: number; status?: string; resultNotes?: string; kickoffConfirmed?: boolean }[], dryRun = false) =>
        $api.post<{ dryRun: boolean; results: { tipId: string; ok: boolean; suggestedStatus?: string | null; status?: string; alreadySettled?: boolean; error?: string }[] }>("/admin/tips/settle-bulk", { dryRun, rows }).then((r) => r.data),
      settleOne: (id: string, body: { status: string; homeScore?: number; awayScore?: number; resultNotes?: string; kickoffConfirmed?: boolean }) =>
        $api.patch<Tip>(`/tips/${id}/status`, body).then((r) => r.data),
    },
    /** VIP prices per currency and the currency x gateway switches (admin only). */
    /** VIP tips posted by the automation, waiting for the owner (backend: /admin/approvals). */
    adminApprovals: {
      list: () => $api.get<{ items: HeldTip[] }>("/admin/approvals").then((r) => r.data.items),
      approve: (id: string) => $api.post<HeldTip>(`/admin/approvals/${id}/approve`).then((r) => r.data),
      reject: (id: string) => $api.post(`/admin/approvals/${id}/reject`).then(() => undefined),
    },
    adminPricing: {
      get: () => $api.get<AdminPricing>("/admin/pricing").then((r) => r.data),
      setPrice: (body: { planId: string; currency: string; amount?: string; isActive?: boolean }) =>
        $api.put<{ planId: string; currency: string; priceMinor: number; isActive: boolean }>("/admin/pricing/prices", body).then((r) => r.data),
      setGateway: (body: { currency: string; gateway: Gateway; enabled: boolean }) =>
        $api.put<{ currency: string; gateway: Gateway; enabled: boolean }>("/admin/pricing/gateways", body).then((r) => r.data),
    },
    admin: {
      grantSubscription: (userId: string, planId: string, note?: string) =>
        $api.post<Subscription>(`/subscriptions/${userId}/grant`, { planId, ...(note ? { note } : {}) }).then((r) => r.data),
      revokeSubscription: (userId: string, note?: string) => $api.delete(`/subscriptions/${userId}/revoke`, { data: note ? { note } : {} }),
      /** one user with roles and subscription { status, currentPeriodEnd, accessEndsAt, inGrace, planName } | null */
      user: (id: string) => $api.get<any>(`/users/${id}`).then((r) => r.data),
      searchUsers: (q: string) => $api.get<any[]>("/users/search", { params: { q } }).then((r) => r.data),
      auditTrail: (userId: string) => $api.get<any[]>(`/subscriptions/${userId}/audit-trail`).then((r) => r.data),
    },
  };
}

export function errMsg(e: any, fallback = "Something went wrong"): string {
  return apiMessage(e, fallback);
}

/** A VIP tip the automation posted, hidden until the owner approves it. */
export interface HeldTip { id: string; match: string; league: string; pick: string; category: string; odds: number; kickoffTime: string; isVip: boolean; status: string; awaitingApproval: boolean; reasoning: string | null }
