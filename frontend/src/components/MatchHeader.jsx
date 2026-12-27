import { Link, NavLink, useLocation } from "react-router-dom";
import {
  LogOut,
  RefreshCw,
  User,
  WifiOff,
} from "lucide-react";
import { useAuth } from "../context/useAuth";

const CONNECTION_CONFIG = {
  connected: {
    label: "Connected",
    textClass: "text-white/80",
    dotClass: "bg-flood",
    animate: true,
    Icon: null,
  },
  connecting: {
    label: "Connecting",
    textClass: "text-white/70",
    dotClass: "bg-flood/70",
    animate: true,
    Icon: RefreshCw,
  },
  reconnecting: {
    label: "Reconnecting",
    textClass: "text-extra-light",
    dotClass: "bg-extra-light",
    animate: true,
    Icon: RefreshCw,
  },
  disconnected: {
    label: "Disconnected",
    textClass: "text-white",
    dotClass: "bg-ball",
    animate: false,
    Icon: WifiOff,
  },
};

const NAV_LINK_BASE =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold transition-colors";
const NAV_LINK_ACTIVE =
  "text-white underline decoration-flood decoration-2 underline-offset-[10px]";
const NAV_LINK_IDLE = "text-white/60 hover:bg-white/5 hover:text-white";

export default function MatchHeader({
  connectionStatus,
  showConnectionStatus = true,
}) {
  const { user, isAuthenticated, isAuthLoading, logout } = useAuth();
  const location = useLocation();
  const isHome = location.pathname === "/home";
  const status =
    CONNECTION_CONFIG[connectionStatus] || CONNECTION_CONFIG.connecting;
  const StatusIcon = status.Icon;

  return (
    <header className="surface-navy sticky top-0 z-40 border-b border-white/10 bg-navy text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-5 lg:gap-9">
          <Link
            to="/home"
            aria-label="Krikbuzz Live — home"
            className="flex shrink-0 items-baseline gap-1.5 rounded-md font-display text-[1.6rem] font-bold leading-none tracking-tight sm:text-[1.75rem]"
          >
            <span className="text-white">Krikbuzz</span>
            <span className="text-flood">Live</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            <NavLink
              to="/home"
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${isActive ? NAV_LINK_ACTIVE : NAV_LINK_IDLE}`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `${NAV_LINK_BASE} ${isActive ? NAV_LINK_ACTIVE : NAV_LINK_IDLE}`
              }
            >
              Match centre
            </NavLink>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {showConnectionStatus && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-2 text-xs font-semibold sm:text-sm ${status.textClass}`}
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {status.animate && (
                  <span
                    className={`animate-live-beacon absolute inline-flex h-full w-full rounded-full ${status.dotClass}`}
                  />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${status.dotClass}`}
                />
              </span>
              <span className="sr-only sm:not-sr-only">{status.label}</span>
              {StatusIcon && (
                <StatusIcon
                  aria-hidden="true"
                  className={`hidden h-3.5 w-3.5 sm:block ${
                    connectionStatus === "reconnecting" ||
                    connectionStatus === "connecting"
                      ? "animate-spin"
                      : ""
                  }`}
                />
              )}
            </span>
          )}

          {isAuthLoading ? (
            <span
              aria-hidden="true"
              className="h-11 w-24 animate-pulse rounded-xl bg-white/10"
            />
          ) : isAuthenticated && user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-navy">
                <User className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="max-w-[84px] truncate text-sm font-bold sm:max-w-[140px]">
                  {user.name || "Fan"}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase leading-none tracking-wider ${
                    user.role === "admin"
                      ? "bg-flood text-navy"
                      : "bg-paper text-muted"
                  }`}
                >
                  {user.role || "fan"}
                </span>
              </div>
              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                title="Log out"
                className="icon-btn min-h-11 min-w-11 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="btn btn-on-navy h-11 min-h-11 rounded-xl px-4 text-sm"
              >
                Log in
              </Link>
              {isHome && (
                <Link
                  to="/signup"
                  className="btn btn-primary h-11 min-h-11 rounded-xl px-4 text-sm"
                >
                  Sign up
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
