import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { setAuthTokenGetter } from "@workspace/api-client-react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type UserTier = "none" | "free" | "standard" | "pro" | "lifetime";

export interface AuthUser {
  email: string;
  tier: UserTier;
  tierExpiresAt: string | null;
  tierExpired: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string) => Promise<{ ok: boolean; error?: string; expired?: boolean; expiredTier?: UserTier }>;
  logout: () => Promise<void>;
}

// ─── Storage keys ─────────────────────────────────────────────────────────────

const TOKEN_KEY = "bdt_session_token";

function getStoredToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function storeToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token); } catch {}
}
function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  login: async () => ({ ok: false }),
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setAuthTokenGetter(() => getStoredToken());
    return () => { setAuthTokenGetter(null); };
  }, []);

  const refreshUser = useCallback(async (showLoading = false) => {
    const token = getStoredToken();
    if (!token) { setIsLoading(false); return; }
    if (showLoading) setIsLoading(true);

    try {
      const res = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) { clearToken(); setUser(null); return; }
      const data = await res.json() as {
        email: string;
        tier: UserTier;
        tierExpiresAt: string | null;
        tierExpired: boolean;
      };
      if (data?.email) {
        setUser(prev => {
          // Only update if tier actually changed (prevents unnecessary re-renders)
          if (prev?.tier === data.tier && prev?.tierExpiresAt === data.tierExpiresAt) return prev;
          return {
            email: data.email,
            tier: data.tier,
            tierExpiresAt: data.tierExpiresAt,
            tierExpired: data.tierExpired ?? false,
          };
        });
      } else {
        clearToken();
        setUser(null);
      }
    } catch {
      // Network error — keep existing state, don't log out
    } finally {
      setIsLoading(false);
    }
  }, []);

  // On mount: load session
  useEffect(() => {
    refreshUser(true);
  }, [refreshUser]);

  // On window focus: silently re-check tier so upgrades apply immediately
  // (e.g. user buys 2-year plan in another tab — switching back auto-upgrades them)
  useEffect(() => {
    const handleFocus = () => {
      if (getStoredToken()) refreshUser(false);
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") handleFocus();
    });
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshUser]);

  const login = useCallback(async (email: string): Promise<{ ok: boolean; error?: string; expired?: boolean; expiredTier?: UserTier }> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim() }),
      });
      const data = await res.json() as {
        token?: string;
        email?: string;
        tier?: UserTier;
        tierExpiresAt?: string | null;
        error?: string;
        expired?: boolean;
        expiredTier?: UserTier;
      };

      if (!res.ok || !data.token) {
        return { ok: false, error: data.error ?? "Login failed", expired: data.expired, expiredTier: data.expiredTier };
      }

      storeToken(data.token);
      setUser({
        email: data.email!,
        tier: data.tier!,
        tierExpiresAt: data.tierExpiresAt ?? null,
        tierExpired: false,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error — please try again" };
    }
  }, []);

  const logout = useCallback(async () => {
    const token = getStoredToken();
    if (token) {
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

// ─── Convenience hooks ────────────────────────────────────────────────────────

/** True for pro + lifetime (VIP features unlocked) */
export function useIsVip(): boolean {
  const { user } = useAuth();
  return user?.tier === "pro" || user?.tier === "lifetime";
}

/** True for standard + pro + lifetime (all tickers unlocked) */
export function useHasFullAccess(): boolean {
  const { user } = useAuth();
  return user?.tier === "standard" || user?.tier === "pro" || user?.tier === "lifetime";
}

/** True for any active user (free, standard, pro, lifetime) */
export function useHasAccess(): boolean {
  const { user } = useAuth();
  return !!user && user.tier !== "none";
}

/** Days remaining on free trial, or null if not on free tier */
export function useTrialDaysLeft(): number | null {
  const { user } = useAuth();
  if (user?.tier !== "free" || !user.tierExpiresAt) return null;
  const diff = new Date(user.tierExpiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}
