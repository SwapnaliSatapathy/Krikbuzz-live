import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { AUTH_TOKEN_KEY, AuthContext } from "./useAuth";

const AUTH_API_BASE = "http://localhost:5000/api/auth";

function normalizeUser(rawUser) {
  if (!rawUser || typeof rawUser !== "object") return null;
  return {
    id: rawUser.id || rawUser._id || null,
    name: rawUser.name || "",
    email: rawUser.email || "",
    role: rawUser.role || "fan",
  };
}

function readStoredToken() {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(AUTH_TOKEN_KEY);
  return stored && stored.trim() ? stored.trim() : null;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken);
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(() => Boolean(readStoredToken()));

  const clearSession = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
    setToken(null);
    setUser(null);
    setIsAuthLoading(false);
  }, []);

  const persistSession = useCallback((nextToken, rawUser) => {
    if (typeof window !== "undefined" && nextToken) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, nextToken);
    }
    setToken(nextToken || null);
    setUser(normalizeUser(rawUser));
    setIsAuthLoading(false);
  }, []);

  // Restore and validate session on page refresh via GET /api/auth/me
  useEffect(() => {
    if (!token || user) {
      return undefined;
    }

    let active = true;
    const controller = new AbortController();

    const validateSession = async () => {
      try {
        const response = await axios.get(`${AUTH_API_BASE}/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });
        if (!active) return;

        const validatedUser = normalizeUser(response.data?.user);
        if (!validatedUser) {
          clearSession();
        } else {
          setUser(validatedUser);
        }
      } catch (error) {
        if (!active || axios.isCancel(error)) return;
        clearSession();
      } finally {
        if (active) {
          setIsAuthLoading(false);
        }
      }
    };

    validateSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [token, user, clearSession]);

  const login = useCallback(
    async ({ email, password }) => {
      const response = await axios.post(`${AUTH_API_BASE}/login`, {
        email,
        password,
      });
      const { token: nextToken, user: rawUser } = response.data || {};
      persistSession(nextToken, rawUser);
      return normalizeUser(rawUser);
    },
    [persistSession]
  );

  const signup = useCallback(
    async ({ name, email, password }) => {
      const response = await axios.post(`${AUTH_API_BASE}/signup`, {
        name,
        email,
        password,
      });
      const { token: nextToken, user: rawUser } = response.data || {};
      persistSession(nextToken, rawUser);
      return normalizeUser(rawUser);
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token && user),
      isAuthLoading,
      login,
      signup,
      logout,
    }),
    [token, user, isAuthLoading, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
