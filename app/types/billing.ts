export interface Plan {
  id: string;
  code: string;
  name: string;
  priceMinor: number;
  currency: string;
  interval: string;
  intervalCount: number;
  features: string[];
  isPopular: boolean;
  graceDays: number;
  /** Gateways that can take this plan in its currency (pricing endpoint). */
  gateways?: Gateway[];
  /** Crypto's USD charge when it differs from the shown price; null for GHS (converted at checkout). */
  cryptoUsdMinor?: number | null;
}

export type Gateway = "paystack" | "kora" | "crypto";

/** GET /subscriptions/pricing: plans in one currency and the currencies a visitor can pay in today. */
export interface PricingView {
  currency: string;
  countryCurrency: string;
  currencies: string[];
  plans: Plan[];
}

/** GET /admin/pricing */
export interface AdminPricing {
  currencies: string[];
  gateways: Gateway[];
  plans: { id: string; code: string; name: string; isActive: boolean; interval: string; intervalCount: number; prices: Record<string, { priceMinor: number; isActive: boolean } | null> }[];
  matrix: { currency: string; gateway: Gateway; enabled: boolean }[];
  available: string[];
}

export interface Subscription {
  id: string;
  status: string; // active | past_due | cancelled | expired ...
  plan?: Plan;
  planId?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  autoRenew?: boolean;
  [key: string]: any;
}

export interface Transaction {
  id: string;
  reference?: string;
  gateway?: string;
  status?: string;
  amountMinor?: number;
  currency?: string;
  createdAt: string;
  [key: string]: any;
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface PaymentVerifyResponse {
  verified: boolean;
  message: string;
  subscription?: Subscription;
}

export interface InitializePaymentResponse {
  authorizationUrl: string;
  reference: string;
  gateway: string;
  expectedAmountMinor: number;
  expectedCurrency: string;
}
