const DEFAULT_BACKEND_URL = "http://localhost:5000";

function normalizeOrigin(rawUrl, fallback) {
  const value = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!value) return fallback;
  return value.replace(/\/+$/, "");
}

export const API_ORIGIN = normalizeOrigin(
  import.meta.env.VITE_API_URL,
  DEFAULT_BACKEND_URL
);

export const SOCKET_URL = normalizeOrigin(
  import.meta.env.VITE_SOCKET_URL,
  API_ORIGIN
);

export const MATCHES_API_BASE = `${API_ORIGIN}/api/matches`;
export const AUTH_API_BASE = `${API_ORIGIN}/api/auth`;
