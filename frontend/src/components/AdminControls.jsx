import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  Shield,
  Square,
} from "lucide-react";
import { AUTH_TOKEN_KEY, useAuth } from "../context/useAuth";
import { MATCHES_API_BASE } from "../config/api";

const SIMULATOR_API_BASE = `${MATCHES_API_BASE}/demo`;
const POLL_INTERVAL_MS = 5000;

function getAdminToken(contextToken) {
  if (contextToken) return contextToken;
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(AUTH_TOKEN_KEY);
  return stored && stored.trim() ? stored.trim() : null;
}

function getAdminErrorMessage(error, fallback) {
  const status = error?.response?.status;
  if (status === 401) {
    return "Session expired or unauthorized. Please log in again.";
  }
  if (status === 403) {
    return "Admin access required to manage the simulator.";
  }
  return error?.response?.data?.message || fallback;
}

export default function AdminControls() {
  const { token, user, isAuthenticated, isAuthLoading } = useAuth();
  const isAdmin =
    !isAuthLoading && isAuthenticated && user?.role === "admin";

  const [isRunning, setIsRunning] = useState(null);
  const [isStatusLoading, setIsStatusLoading] = useState(true);
  const [activeAction, setActiveAction] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const refreshStatus = useCallback(
    async ({ signal } = {}) => {
      const authToken = getAdminToken(token);
      if (!authToken) return;

      try {
        const response = await axios.get(
          `${SIMULATOR_API_BASE}/simulator-status`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
            signal,
          }
        );
        const running = Boolean(response.data?.status?.running);
        setIsRunning(running);
      } catch (error) {
        if (axios.isCancel(error)) return;
        setFeedback({
          type: "error",
          message: getAdminErrorMessage(
            error,
            "Failed to fetch simulator status."
          ),
        });
      } finally {
        setIsStatusLoading(false);
      }
    },
    [token]
  );

  // Initial fetch + 5-second periodic refresh for admin users only
  useEffect(() => {
    if (!isAdmin) return undefined;

    let active = true;
    const controller = new AbortController();

    const fetchInEffect = async () => {
      const authToken = getAdminToken(token);
      if (!authToken) {
        if (active) setIsStatusLoading(false);
        return;
      }

      try {
        const response = await axios.get(
          `${SIMULATOR_API_BASE}/simulator-status`,
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
            signal: controller.signal,
          }
        );
        if (!active) return;
        setIsRunning(Boolean(response.data?.status?.running));
      } catch (error) {
        if (!active || axios.isCancel(error)) return;
        setFeedback({
          type: "error",
          message: getAdminErrorMessage(
            error,
            "Failed to fetch simulator status."
          ),
        });
      } finally {
        if (active) {
          setIsStatusLoading(false);
        }
      }
    };

    fetchInEffect();

    const intervalId = window.setInterval(() => {
      fetchInEffect();
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [isAdmin, token]);

  if (!isAdmin) {
    return null;
  }

  const handleSimulatorAction = async (action) => {
    if (activeAction) return;
    const authToken = getAdminToken(token);
    if (!authToken) {
      setFeedback({
        type: "error",
        message: "Session expired or unauthorized. Please log in again.",
      });
      return;
    }

    const isStart = action === "start";
    const endpoint = isStart ? "simulate" : "stop-simulator";

    setActiveAction(action);
    setFeedback(null);

    try {
      const response = await axios.post(
        `${SIMULATOR_API_BASE}/${endpoint}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      if (response.data?.status && typeof response.data.status.running === "boolean") {
        setIsRunning(response.data.status.running);
      }

      setFeedback({
        type: "success",
        message:
          response.data?.message ||
          (isStart ? "Simulator started." : "Simulator stopped."),
      });

      await refreshStatus();
    } catch (error) {
      setFeedback({
        type: "error",
        message: getAdminErrorMessage(
          error,
          isStart ? "Failed to start simulator." : "Failed to stop simulator."
        ),
      });
    } finally {
      setActiveAction(null);
    }
  };

  const isBusy = activeAction !== null;

  return (
    <section
      aria-label="Admin Simulator Controls"
      className="card relative overflow-hidden p-4 sm:px-5 sm:py-4"
    >
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1 bg-navy"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Title & status */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-flood">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold leading-none text-navy">
                Admin
              </h2>
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none ${
                  isStatusLoading
                    ? "border-line bg-paper text-muted"
                    : isRunning
                      ? "border-success/40 bg-success/[0.06] text-success"
                      : "border-line bg-paper text-muted"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    isStatusLoading
                      ? "animate-pulse bg-muted"
                      : isRunning
                        ? "animate-live-beacon bg-success"
                        : "bg-muted"
                  }`}
                />
                {isStatusLoading
                  ? "Checking..."
                  : isRunning
                    ? "Simulator running"
                    : "Simulator stopped"}
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-muted">
              Manage the live demo match delivery simulator
            </p>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy || isStatusLoading || isRunning === true}
            onClick={() => handleSimulatorAction("start")}
            className="btn btn-secondary h-11 min-h-11 flex-1 px-4 text-sm sm:flex-initial"
          >
            {activeAction === "start" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {activeAction === "start" ? "Starting..." : "Start simulator"}
            </span>
          </button>

          <button
            type="button"
            disabled={isBusy || isStatusLoading || isRunning === false}
            onClick={() => handleSimulatorAction("stop")}
            className="btn btn-primary h-11 min-h-11 flex-1 px-4 text-sm sm:flex-initial"
          >
            {activeAction === "stop" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {activeAction === "stop" ? "Stopping..." : "Stop simulator"}
            </span>
          </button>
        </div>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            feedback.type === "error"
              ? "border-ball/25 bg-ball/[0.06] text-ball-dark"
              : "border-success/30 bg-success/[0.06] text-success"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-ball" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}
    </section>
  );
}
