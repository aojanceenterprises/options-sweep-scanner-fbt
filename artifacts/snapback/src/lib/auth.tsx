import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { setAuthTokenGetter } from "@workspace/api-client-react";

// ─── Types ────────────────────────────────────────────────────────────────────

export type UserTier = "none" | "signals" | "pro";

export interface AuthUser {
  email: string;
  tier: UserTier;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string) => Promise<{ ok: boolean; error?: string }>;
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

  // Register the token getter so every API call sends Authorization: Bearer <token>
  useEffect(() => {
    setAuthTokenGetter(() => getStoredToken());
    return () => { setAuthTokenGetter(null); };
  }, []);

  // Restore session on mount
  useEffect(() => {
    const token = getStoredToken();
    if (!token) { setIsLoading(false); return; }

    fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.ok ? r.json() : null)
      .then((data: { email: string; tier: UserTier } | null) => {
        if (data?.email) setUser({ email: data.email, tier: data.tier });
        else clearToken();
      })
      .catch(() => clearToken())
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim() }),
      });
      const data = await res.json() as { token?: string; email?: string; tier?: UserTier; error?: string };

      if (!res.ok || !data.token) {
        return { ok: false, error: data.error ?? "Login failed" };
      }

      storeToken(data.token);
      setUser({ email: data.email!, tier: data.tier! });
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

// Convenience hook — isPro is true for 'pro' tier
export function useIsPro(): boolean {
  const { user } = useAuth();
  return user?.tier === "pro";
}

// Whether user has ANY active purchase (signals or pro)
export function useHasAccess(): boolean {
  const { user } = useAuth();
  return user?.tier === "signals" || user?.tier === "pro";
}
