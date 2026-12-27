import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Wifi, X } from "lucide-react";
import OutcomeBadge from "./OutcomeBadge";
import {
  formatBallOutcome,
  formatDeliveryOver,
} from "../utils/matchUtils";

const STEP_DURATION_MS = 750;
const CAUGHT_UP_HOLD_MS = 2600;

export default function CatchUpBanner({
  catchUpSession,
  onActiveSeqChange,
  onDismiss,
  fullBleed = false,
}) {
  const deliveries = useMemo(
    () => catchUpSession?.deliveries || [],
    [catchUpSession]
  );
  const sessionId = catchUpSession?.id ?? 0;

  // Progress is tagged with the session id so a brand-new session starts at
  // step 0 / "stepping" during render without resetting state inside an effect.
  const [progress, setProgress] = useState({
    sessionId: 0,
    stepIndex: 0,
    phase: "stepping",
  });
  const matchesSession = progress.sessionId === sessionId;
  const stepIndex = matchesSession ? progress.stepIndex : 0;
  const phase = matchesSession ? progress.phase : "stepping";

  useEffect(() => {
    if (!sessionId || deliveries.length === 0) return undefined;

    let stepTimer = null;
    let dismissTimer = null;
    let current = 0;

    onActiveSeqChange?.(Number(deliveries[0].seq));

    const advanceStep = () => {
      current += 1;
      if (current < deliveries.length) {
        setProgress({ sessionId, stepIndex: current, phase: "stepping" });
        onActiveSeqChange?.(Number(deliveries[current].seq));
        stepTimer = window.setTimeout(advanceStep, STEP_DURATION_MS);
      } else {
        setProgress({
          sessionId,
          stepIndex: Math.max(0, deliveries.length - 1),
          phase: "caught_up",
        });
        onActiveSeqChange?.(null);
        dismissTimer = window.setTimeout(() => {
          onDismiss?.();
        }, CAUGHT_UP_HOLD_MS);
      }
    };

    stepTimer = window.setTimeout(advanceStep, STEP_DURATION_MS);

    return () => {
      if (stepTimer) window.clearTimeout(stepTimer);
      if (dismissTimer) window.clearTimeout(dismissTimer);
      onActiveSeqChange?.(null);
    };
  }, [sessionId, deliveries, onActiveSeqChange, onDismiss]);

  if (!catchUpSession || deliveries.length === 0) {
    return null;
  }

  const totalMissed = deliveries.length;
  const activeDelivery =
    phase === "stepping"
      ? deliveries[Math.min(stepIndex, totalMissed - 1)]
      : null;
  const activeOutcome = activeDelivery
    ? formatBallOutcome(activeDelivery)
    : null;
  const deliveryWord = totalMissed === 1 ? "delivery" : "deliveries";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-ball-in flex items-center justify-between gap-3 bg-flood py-3 text-navy ${
        fullBleed
          ? "border-y border-navy/10 px-4 sm:px-6"
          : "rounded-2xl px-4 shadow-[0_16px_36px_-22px_rgba(7,23,46,0.55)] sm:px-5"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-flood">
          {phase === "caught_up" ? (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Wifi className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0">
          <p className="text-sm font-extrabold leading-snug sm:text-[15px]">
            {phase === "caught_up" ? (
              <>You&apos;re all caught up!</>
            ) : (
              <>
                Back online. Catching up:{" "}
                <span className="tabular">
                  {stepIndex + 1} of {totalMissed}
                </span>
              </>
            )}
            <span className="ml-2 rounded-full bg-navy/10 px-2 py-0.5 text-[11px] font-bold tabular">
              {totalMissed} missed {deliveryWord}
            </span>
          </p>

          {phase === "stepping" && activeDelivery && activeOutcome ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
              <OutcomeBadge
                outcome={activeOutcome}
                size="sm"
                aria-hidden="true"
              />
              <span className="tabular">
                Over {formatDeliveryOver(activeDelivery)}
              </span>
              <span aria-hidden="true" className="text-navy/35">
                ·
              </span>
              <span>{activeOutcome.title}</span>
            </div>
          ) : (
            <p className="mt-0.5 text-xs font-medium text-navy/75">
              Live broadcast stream is up to date. Missed deliveries were
              replayed without celebrations.
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss catch-up notification"
        className="icon-btn min-h-11 min-w-11 shrink-0 text-navy hover:bg-navy/10"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
