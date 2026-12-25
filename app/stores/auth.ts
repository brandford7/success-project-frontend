import { defineStore } from "pinia";
import type { User, LoginCredentials, RegisterCredentials, AuthResponse } from "~/types/auth";
import { resolveSession, type SessionState } from "~/utils/refresh";
import { readSession, writeSession, openChannel, SESSION_KEY } from "~/utils/session";

let channel: BroadcastChannel | null = null;

/**
 * Access token: memory only (never persisted, never in a cookie).
 * Refresh token + a small user snapshot: localStorage (see utils/session.ts).
 * pinia-plugin-persistedstate is intentionally NOT used for auth.
 */
export const useAuthStore = defineStore("auth", {
  state: () => ({
    user: null as User | null,
    token: null as string | null,
    refreshToken: null as string | null,
    tokenExpiresAt: 0,
    loading: false,
    error: null as string | null,
    hydrated: false,
    /** true once /users/me answered for this page load (server-verified, not the localStorage snapshot) */
    userVerified: false,
    /** set when the last refresh failed for a transient reason (network, 5xx, 429): session kept, retry offered */
    sessionTransient: false,
    /** epoch ms when automatic retries resume (for the banner countdown); 0 = none */
    retryAt: 0,
    retryBlocked: false,
  }),

  getters: {
    // "authenticated" = we hold a way to get/keep an access token
    isAuthenticated: (state): boolean => !!(state.token || state.refreshToken),
    isAdmin: (state): boolean => state.userVerified && (state.user?.roles?.includes("admin") ?? false),
    isVip: (state): boolean => state.user?.isVip ?? false,
    hasActiveVip: (state): boolean => {
      // the server's entitlement (includes a past-due member inside grace) wins when present
      if (typeof state.user?.hasVipAccess === "boolean") return state.user.hasVipAccess;
      if (!state.user?.isVip) return false;
      return !state.user.vipExpiresAt || new Date(state.user.vipExpiresAt) > new Date();
    },
  },

  actions: {
    /** past_due inside grace: VIP stays on, show only the single "Update payment" banner */
    inGrace(): boolean {
      const s = this.user?.subscription;
      return !!s && s.status === "past_due" && s.inGrace !== false;
    },

    /** Client only: restore refresh token + user snapshot from storage, listen to other tabs. */
    hydrate() {
      if (!import.meta.client || this.hydrated) return;
      this.hydrated = true;
      const s = readSession();
      if (s?.refreshToken) {
        this.refreshToken = s.refreshToken;
        this.user = s.user ?? null;
      }
      channel = openChannel();
      if (channel) {
        channel.onmessage = (e) => {
          const m = e.data;
          if (m?.type === "tokens") {
            this.token = m.accessToken;
            this.tokenExpiresAt = Date.now() + m.expiresIn * 1000;
            const cur = readSession();
            if (cur) {
              this.refreshToken = cur.refreshToken;
              this.user = cur.user ?? this.user;
            }
          } else if (m?.type === "logout") {
            this.clearLocal();
            navigateTo("/auth/login");
          }
        };
      }
      window.addEventListener("storage", (e) => {
        if (e.key === SESSION_KEY && !e.newValue) this.clearLocal();
      });
    },

    getLatestRefreshToken(): string | null {
      return (import.meta.client ? readSession()?.refreshToken : null) ?? this.refreshToken;
    },

    setSession(data: { accessToken: string; refreshToken: string; expiresIn: number; user?: User }) {
      this.token = data.accessToken;
      this.refreshToken = data.refreshToken;
      this.tokenExpiresAt = Date.now() + data.expiresIn * 1000;
      if (data.user) this.user = data.user;
      writeSession({ refreshToken: data.refreshToken, user: this.user });
      channel?.postMessage({ type: "tokens", accessToken: data.accessToken, expiresIn: data.expiresIn });
    },

    clearLocal() {
      this.user = null;
      this.token = null;
      this.refreshToken = null;
      this.tokenExpiresAt = 0;
      this.userVerified = false;
      this.sessionTransient = false;
      writeSession(null);
    },

    async register(credentials: RegisterCredentials): Promise<AuthResponse> {
      return this.authCall("/auth/register", credentials, "Registration failed");
    },

    async login(credentials: LoginCredentials): Promise<AuthResponse> {
      return this.authCall("/auth/login", credentials, "Login failed");
    },

    async authCall(url: string, body: unknown, fallback: string): Promise<AuthResponse> {
      this.loading = true;
      this.error = null;
      try {
        const { $api } = useNuxtApp();
        const { data } = await $api.post<AuthResponse>(url, body, { skipAuthRefresh: true });
        this.setSession(data);
        return data;
      } catch (error: any) {
        this.error = apiMessage(error, fallback);
        throw error;
      } finally {
        this.loading = false;
      }
    },

    /** Resolve the session. Only a definitive rejection (400/401/403 from /auth/refresh) clears it. */
    async ensureSession(force = false): Promise<SessionState> {
      const { $refreshSession } = useNuxtApp();
      const state = await resolveSession({
        hasAccess: () => !!this.token,
        hasRefresh: () => !!this.getLatestRefreshToken(),
        refresh: () => $refreshSession(null, { force }),
        onTransient: (t) => { this.retryAt = t.retryAt ?? 0; this.retryBlocked = !!t.blocked; },
      });
      if (state === "ok") { this.retryAt = 0; this.retryBlocked = false; }
      this.sessionTransient = state === "transient";
      if (state === "rejected") this.forceLogout(false);
      return state;
    },

    async ensureToken(): Promise<boolean> {
      return (await this.ensureSession()) === "ok";
    },

    /** Fetch /users/me. Returns true only when the server answered. */
    async fetchUser(): Promise<boolean> {
      if (!(await this.ensureToken())) return false;
      try {
        const { $api } = useNuxtApp();
        const { data } = await $api.get<User>("/users/me");
        this.user = data;
        this.userVerified = true;
        const rt = this.getLatestRefreshToken();
        if (rt) writeSession({ refreshToken: rt, user: data });
        return true;
      } catch {
        return false;
      }
    },

    async logout(redirect = true): Promise<void> {
      const rt = this.getLatestRefreshToken();
      try {
        if (rt && !this.token) await this.ensureToken();
        if (rt && this.token) {
          await teardownPwaSession(true); // unsubscribe push on this device + clear runtime caches (needs the token)
          const { $api } = useNuxtApp();
          await $api.post("/auth/logout", { refreshToken: rt }, { skipAuthRefresh: false });
        }
      } catch {
        /* best effort */
      }
      this.forceLogout(redirect);
    },

    /** Local logout without a server call (refresh failed, logout-all, password change). */
    forceLogout(redirect = true) {
      if (import.meta.client) teardownPwaSession(false); // local-only cleanup (the token is already invalid)
      channel?.postMessage({ type: "logout" });
      this.clearLocal();
      if (redirect) navigateTo("/auth/login");
    },

    clearError(): void {
      this.error = null;
    },
  },
});
