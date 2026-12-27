import { useMemo } from "react";
import { CheckCircle2 } from "lucide-react";
import OutcomeBadge from "./OutcomeBadge";
import {
  LEGAL_BALLS_PER_OVER,
  deriveCurrentOver,
} from "../utils/overUtils";

export default function OverTracker({
  matchState,
  balls,
  liveDeliverySeq = null,
  catchUpActiveSeq = null,
  showMeta = true,
  className = "",
}) {
  const current = useMemo(() => deriveCurrentOver(balls), [balls]);
  const hasDeliveries = current.deliveries.length > 0;

  const fallbackOver = Number(matchState?.over) || 0;
  const fallbackInnings = Number(matchState?.innings) || 1;
  const overNumber = hasDeliveries ? current.over : fallbackOver;
  const inningsNumber = hasDeliveries ? current.innings : fallbackInnings;

  const highlightedSeq =
    catchUpActiveSeq !== null && catchUpActiveSeq !== undefined
      ? Number(catchUpActiveSeq)
      : liveDeliverySeq !== null && liveDeliverySeq !== undefined
        ? Number(liveDeliverySeq)
        : null;

  const remainingPlaceholders = Math.max(
    0,
    LEGAL_BALLS_PER_OVER - current.legalBalls
  );

  return (
    <div
      role="group"
      aria-label="Current over tracker"
      className={className}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-4">
          <span className="shrink-0 text-sm font-semibold text-white/65 sm:text-[15px]">
            This over
          </span>

          <ol
            className="flex flex-wrap items-center gap-2 sm:gap-2.5"
            aria-label={
              hasDeliveries
                ? `Deliveries in over ${overNumber}`
                : "Waiting for the first delivery of the over"
            }
          >
            {current.deliveries.map(({ ball, outcome }) => {
              const seq = Number(ball.seq);
              const isHighlighted =
                highlightedSeq !== null && seq === highlightedSeq;
              const overLabel = `${Number(ball.over) || 0}.${
                Number(ball.ball) || 0
              }`;
              const runWord = outcome.runs === 1 ? "run" : "runs";

              return (
                <li key={ball.seq ?? overLabel} className="flex">
                  <OutcomeBadge
                    outcome={outcome}
                    size="tracker"
                    aria-hidden="true"
                    className={`over-bead ${isHighlighted ? "over-bead--new" : ""}`}
                  />
                  <span className="sr-only">
                    Over {overLabel}: {outcome.title}, {outcome.runs} {runWord}
                    {outcome.isLegal ? "" : ", not a legal ball"}
                  </span>
                </li>
              );
            })}

            {Array.from({ length: remainingPlaceholders }).map((_, index) => (
              <li
                key={`upcoming-legal-${current.legalBalls + index}`}
                aria-hidden="true"
                className="flex"
              >
                <span className="over-bead__placeholder" />
              </li>
            ))}
          </ol>
        </div>

        {showMeta && (
          <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1.5 text-xs font-semibold text-white/60 sm:ml-auto sm:w-auto sm:text-[13px]">
            <span className="tabular">
              {current.legalBalls}/{LEGAL_BALLS_PER_OVER} balls
            </span>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <span className="tabular">
              {current.overRuns} {current.overRuns === 1 ? "run" : "runs"}
            </span>
            {current.isComplete && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-flood/15 px-2.5 py-1 text-[11px] font-bold text-flood">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Over complete
              </span>
            )}
          </div>
        )}
      </div>

      <span className="sr-only">
        Innings {inningsNumber}, over {overNumber}. Wides and no-balls are not
        legal deliveries.
      </span>
    </div>
  );
}
