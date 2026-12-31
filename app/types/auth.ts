export interface User {
  id: string;
  email: string | null;
  phoneNumber: string | null;
  roles: string[];
  isVip: boolean;
  vipExpiresAt: string | null;
  emailVerified: boolean;
  /** backend: email added or changed from the profile, waiting for its link; not usable to sign in yet */
  pendingEmail?: string | null;
  /** backend: phone added from the profile (E.164); contact only, never used to sign in */
  contactPhone?: string | null;
  /** backend: always false until WhatsApp code checks exist */
  contactPhoneVerified?: boolean;
  createdAt: string;
  /** backend: VIP access right now (active, or past_due inside grace) */
  hasVipAccess?: boolean;
  /** backend: live subscription summary; past_due + inGrace = VIP still on until accessEndsAt */
  subscription?: { status: string; currentPeriodEnd: string; accessEndsAt: string; inGrace: boolean } | null;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
}

export interface RegisterCredentials {
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  /** access token lifetime in seconds */
  expiresIn: number;
  user: User;
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  current: boolean;
  /** backend: same as current ("This device") */
  isCurrent?: boolean;
  /** backend: friendly label derived from the user agent */
  deviceLabel?: string;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
}
