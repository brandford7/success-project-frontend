import type { ClickPlacement, Placement } from "~/utils/promotions";

/** Admin partner shape (backend/PROMOTIONS_API.md, AdminPartner). */
export interface AdminPartner {
  id: string;
  name: string;
  slug: string;
  affiliateUrl: string;
  promoCode: string | null;
  bonusHeadline: string | null;
  bonusTerms: string | null;
  paymentMethods: string[];
  countries: string[];
  placements: Placement[];
  weight: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  logoUrl: string | null;
  logoWidth: number | null;
  logoHeight: number | null;
  logoMime: string | null;
  logoBytes: number | null;
  liveNow: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Create / update body. */
export interface PartnerInput {
  name: string;
  slug?: string;
  affiliateUrl: string;
  promoCode: string | null;
  bonusHeadline: string | null;
  bonusTerms: string | null;
  paymentMethods: string[];
  countries: string[];
  placements: Placement[];
  weight: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface PromoSettings {
  listRowEnabled: boolean;
  vipHidePlacements: Placement[];
}

/** ctr = uniqueClicks / views (a fraction). clicks = every click; uniqueClicks = first click per visitor, partner and UTC day. */
export interface PromoStatRow { partnerId: string; partnerName: string; placement: ClickPlacement | "unknown"; views: number; clicks: number; uniqueClicks: number; ctr: number }
export interface PromoStats {
  from: string;
  to: string;
  totals: { views: number; clicks: number; uniqueClicks: number; ctr: number };
  rows: PromoStatRow[];
  daily: { day: string; views: number; clicks: number; uniqueClicks: number }[];
}
