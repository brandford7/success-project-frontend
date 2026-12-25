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
