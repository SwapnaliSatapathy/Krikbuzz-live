import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  LogIn,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { MATCHES_API_BASE } from "../config/api";

const API_BASE_URL = MATCHES_API_BASE;
const PREDICTION_OPTIONS = [
  { value: "0-5", label: "0-5", hint: "Quiet over" },
  { value: "6-10", label: "6-10", hint: "Steady scoring" },
  { value: "11+", label: "11+", hint: "Big over" },
];

export default function PredictionCard({
  matchId = "demo",
  matchState,
  onPredictionSuccess,
}) {
  const { token, isAuthenticated, isAuthLoading } = useAuth();

  const currentOver = Number(matchState?.over) || 0;
  const currentBall = Number(matchState?.ball) || 0;
  const targetOver = currentBall === 0 ? currentOver : currentOver + 1;
  const innings = Number(matchState?.innings) || 1;
  const isMatchLive =
    String(matchState?.status || "").toLowerCase() === "live";

  const overKey = `${innings}-${targetOver}`;

  const [selection, setSelection] = useState({ overKey, bucket: null });
  const [submission, setSubmission] = useState({
    overKey: null,
    status: "idle",
    message: null,
  });

  const selectedBucket =
    selection.overKey === overKey ? selection.bucket : null;
  const activeSubmission =
    submission.overKey === overKey
      ? submission
      : { status: "idle", message: null };

  const isSubmitting = activeSubmission.status === "submitting";
  const isLockedForOver =
    activeSubmission.status === "success" ||
    activeSubmission.status === "already_submitted";
  const canSubmit =
    isAuthenticated &&
    isMatchLive &&
    Boolean(selectedBucket) &&
    !isSubmitting &&
    !isLockedForOver;

  const handleSelectBucket = (bucketValue) => {
    if (!isMatchLive || isSubmitting || isLockedForOver) return;
    setSelection({ overKey, bucket: bucketValue });
    if (activeSubmission.status === "error") {
      setSubmission({ overKey, status: "idle", message: null });
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit || !token) return;

    setSubmission({ overKey, status: "submitting", message: null });

    try {
      const response = await axios.post(
        `${API_BASE_URL}/${matchId}/predictions`,
        {
          bucket: selectedBucket,
          innings,
          over: targetOver,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setSubmission({
        overKey,
        status: "success",
        message:
          response.data?.message || "Prediction submitted successfully.",
      });
      onPredictionSuccess?.();
    } catch (error) {
      const httpStatus = error?.response?.status;
      if (httpStatus === 409) {
        setSubmission({
          overKey,
          status: "already_submitted",
          message:
            error?.response?.data?.message ||
            "You have already predicted for this over.",
        });
      } else if (httpStatus === 401) {
        setSubmission({
          overKey,
          status: "error",
          message: "Your login session has expired. Please log in again.",
        });
      } else {
        setSubmission({
          overKey,
          status: "error",
          message:
            error?.response?.data?.message ||
            "Failed to submit prediction. Please try again.",
        });
      }
    }
  };

  return (
    <section aria-label="Over Prediction" className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-bold leading-none text-navy">
            Runs in over {targetOver}
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Innings {innings} · Pick the run range for the next over.
          </p>
        </div>

        <span
          className={`mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold leading-none ${
            isMatchLive
              ? "border-navy/30 text-navy"
              : "border-line bg-paper text-muted"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              isMatchLive ? "bg-success" : "bg-muted"
            }`}
          />
          {isMatchLive ? "Open" : "Closed"}
        </span>
      </div>

      <div className="mt-5">
        {isAuthLoading ? (
          <div
            className="grid grid-cols-3 gap-2.5"
            aria-label="Loading prediction card"
          >
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-[72px] animate-pulse rounded-xl bg-line/50"
              />
            ))}
          </div>
        ) : !isAuthenticated ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-paper/70 px-4 py-7 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-navy">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-bold text-navy">
              Sign in to predict over runs
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
              Log in or create a fan account to submit predictions and climb
              the live leaderboard.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Link to="/login" className="btn btn-primary btn-sm">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Log in
              </Link>
              <Link to="/signup" className="btn btn-secondary btn-sm">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Sign up
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              {PREDICTION_OPTIONS.map((option) => {
                const isSelected = selectedBucket === option.value;
                const isDisabled =
                  !isMatchLive || isSubmitting || isLockedForOver;

                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectBucket(option.value)}
                    aria-pressed={isSelected}
                    className={`flex min-h-[72px] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-colors ${
                      isSelected
                        ? "border-navy bg-navy text-white shadow-[0_14px_26px_-16px_rgba(7,23,46,0.85)]"
                        : "border-navy/25 bg-white text-navy hover:border-navy/70 hover:bg-paper"
                    } disabled:cursor-not-allowed disabled:opacity-55`}
                  >
                    <span className="font-display text-xl font-bold leading-none">
                      {option.label} runs
                    </span>
                    <span
                      className={`mt-1 text-[11px] font-semibold ${
                        isSelected ? "text-flood" : "text-muted"
                      }`}
                    >
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            {!isMatchLive && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-xs font-medium text-muted"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Predictions are available only while the match is live.
                </span>
              </div>
            )}

            {activeSubmission.status === "success" && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/[0.07] px-3.5 py-2.5 text-xs font-semibold text-success"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activeSubmission.message}</span>
              </div>
            )}

            {activeSubmission.status === "already_submitted" && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-extra/30 bg-extra/[0.07] px-3.5 py-2.5 text-xs font-semibold text-extra-ink"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activeSubmission.message}</span>
              </div>
            )}

            {activeSubmission.status === "error" && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-ball/30 bg-ball/[0.06] px-3.5 py-2.5 text-xs font-semibold text-ball-dark"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activeSubmission.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="btn btn-primary h-12 w-full"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Submitting prediction...
                </>
              ) : isLockedForOver ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Prediction locked for over {targetOver}
                </>
              ) : !isMatchLive ? (
                "Predictions closed"
              ) : (
                "Lock in prediction"
              )}
            </button>
          </form>
        )}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted">
        One prediction per over. It can&apos;t be changed once sent.
      </p>
    </section>
  );
}
