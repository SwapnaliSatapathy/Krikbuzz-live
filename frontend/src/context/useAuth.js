import { createContext, useContext } from "react";

export const AUTH_TOKEN_KEY = "krikbuzz_auth_token";
export const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
