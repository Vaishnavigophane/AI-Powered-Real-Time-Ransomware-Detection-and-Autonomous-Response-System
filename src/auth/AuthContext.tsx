import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { logout as logoutSession, me } from "../services/auth";
import type { AuthUser } from "../services/auth";

const TOKEN_KEY = "sentra_access_token";
const USER_KEY = "sentra_user";
const REFRESH_KEY = "sentra_refresh_token";

function readStoredUser(): AuthUser | null {
  try {
    const stored = localStorage.getItem(USER_KEY);
    if (!stored) return null;
    const user = JSON.parse(stored) as Partial<AuthUser>;
    if (typeof user.id !== "string" || typeof user.displayName !== "string" || typeof user.username !== "string" || !["Admin", "Security Analyst", "Viewer"].includes(user.role ?? "")) return null;
    return user as AuthUser;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  setSession: (token: string, refreshToken: string, user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AuthUser | null>(readStoredUser);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const currentUser = await me(token);
        if (!cancelled) {
          const renewedToken = localStorage.getItem(TOKEN_KEY);
          if (renewedToken && renewedToken !== token) setToken(renewedToken);
          setUser(currentUser);
          localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
        }
      } catch {
        if (!cancelled) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(REFRESH_KEY);
          localStorage.removeItem(USER_KEY);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    verifySession();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    const expireSession = () => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
      localStorage.removeItem(USER_KEY);
      setToken(null);
      setUser(null);
    };
    window.addEventListener("sentra:session-expired", expireSession);
    return () => window.removeEventListener("sentra:session-expired", expireSession);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: !!token && !!user,
      setSession: (nextToken, nextRefreshToken, nextUser) => {
        localStorage.setItem(TOKEN_KEY, nextToken);
        localStorage.setItem(REFRESH_KEY, nextRefreshToken);
        localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
        setToken(nextToken);
        setUser(nextUser);
      },
      logout: () => {
        const activeToken = localStorage.getItem(TOKEN_KEY);
        if (activeToken) void logoutSession(activeToken).catch(() => undefined);
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_KEY);
        localStorage.removeItem(USER_KEY);
        setToken(null);
        setUser(null);
      },
    }),
    [loading, token, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
