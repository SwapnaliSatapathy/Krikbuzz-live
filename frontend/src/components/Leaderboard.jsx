import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { AlertCircle, RefreshCw, Trophy } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { MATCHES_API_BASE } from "../config/api";

const API_BASE_URL = MATCHES_API_BASE;

export default function Leaderboard({
  matchId = "demo",
  innings,
  targetOver,
  refreshTrigger = 0,
}) {
  const { user } = useAuth();
  const [entries, setEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const currentUserId = user?.id ? String(user.id) : null;
  const isCurrentUser = (entry) => {
    if (entry?.userId && currentUserId) {
      return String(entry.userId) === currentUserId;
    }
    return Boolean(user?.name && entry?.name && entry.name === user.name);
  };

  const loadLeaderboard = useCallback(
    async ({ signal } = {}) => {
      try {
        const response = await axios.get(
          `${API_BASE_URL}/${matchId}/leaderboard`,
          { signal }
        );
        const list = Array.isArray(response.data?.leaderboard)
          ? response.data.leaderboard
          : [];
        setEntries(list);
        setErrorMessage(null);
      } catch (error) {
        if (axios.isCancel(error)) return;
        setErrorMessage(
          error?.response?.data?.message || "Failed to load leaderboard."
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [matchId]
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const runFetch = async () => {
      try {
        const response = await axios.get(
          `${API_BASE_URL}/${matchId}/leaderboard`,
          { signal: controller.signal }
        );
        if (!active) return;
        const list = Array.isArray(response.data?.leaderboard)
          ? response.data.leaderboard
          : [];
        setEntries(list);
        setErrorMessage(null);
      } catch (error) {
        if (!active || axios.isCancel(error)) return;
        setErrorMessage(
          error?.response?.data?.message || "Failed to load leaderboard."
        );
      } finally {
        if (active) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    runFetch();

    return () => {
      active = false;
      controller.abort();
    };
  }, [matchId, innings, targetOver, refreshTrigger]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setErrorMessage(null);
    loadLeaderboard();
  };

  return (
    <section aria-label="Prediction Leaderboard" className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold leading-none text-navy">
            Leaderboard
          </h2>
          <p className="mt-1.5 text-sm text-muted">Top match predictors</p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={isLoading || isRefreshing}
          aria-label="Refresh leaderboard"
          title="Refresh leaderboard"
          className="icon-btn min-h-11 min-w-11 border border-line bg-white text-navy hover:bg-paper disabled:cursor-not-allowed disabled:opacity-55"
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <div className="space-y-4" aria-label="Loading leaderboard">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="flex animate-pulse items-center justify-between gap-4 border-t border-line pt-4"
              >
                <div className="h-4 w-32 rounded bg-line/70" />
                <div className="h-4 w-24 rounded bg-line/60" />
              </div>
            ))}
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-ball/25 bg-ball/[0.05] px-4 py-7 text-center"
          >
            <AlertCircle className="h-5 w-5 text-ball" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-ball-dark">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="btn btn-secondary btn-sm mt-3"
            >
              Try again
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-paper/60 px-4 py-9 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-extra">
              <Trophy className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-navy">
              No predictions yet
            </p>
            <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-muted">
              Submit a prediction to appear on the match leaderboard.
            </p>
          </div>
        ) : (
          <ol className="max-h-[360px] divide-y divide-line overflow-y-auto border-t border-line">
            {entries.map((entry, idx) => {
              const rank = idx + 1;
              const isLeader = rank === 1;
              const highlighted = isCurrentUser(entry);
              const picks = Number(entry.predictionsMade) || 0;

              return (
                <li
                  key={entry.userId || `${entry.name}-${rank}`}
                  className={`flex items-center justify-between gap-3 py-3.5 ${
                    highlighted
                      ? "-mx-2 rounded-lg bg-flood/20 px-2"
                      : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="w-6 shrink-0 text-sm font-bold text-navy tabular">
                      {rank}.
                    </span>
                    <span className="truncate text-[15px] font-bold text-navy">
                      {entry.name || "Fan"}
                    </span>
                    {isLeader && (
                      <Trophy
                        className="h-3.5 w-3.5 shrink-0 text-extra"
                        aria-label="Top predictor"
                      />
                    )}
                    {highlighted && (
                      <span className="shrink-0 rounded-full bg-navy px-2 py-0.5 text-[10px] font-extrabold uppercase leading-none tracking-wider text-flood">
                        You
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 text-sm text-navy tabular">
                    <strong className="font-bold">
                      {Number(entry.totalPoints) || 0}
                    </strong>{" "}
                    pts, {picks} {picks === 1 ? "pick" : "picks"}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
