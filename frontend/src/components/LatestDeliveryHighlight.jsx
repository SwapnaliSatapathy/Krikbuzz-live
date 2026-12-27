import { Sparkles, Zap } from "lucide-react";
import OutcomeBadge from "./OutcomeBadge";
import {
  formatBallOutcome,
  formatDeliveryOver,
} from "../utils/matchUtils";
import { formatDeliveryTitle } from "../utils/deliveryDisplay";

export default function LatestDeliveryHighlight({
  latestBall,
  liveDeliverySeq = null,
}) {
  if (!latestBall) {
    return (
      <section
        aria-label="Latest Delivery"
        className="relative overflow-hidden rounded-2xl bg-navy p-5 text-white shadow-float sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(29,95,209,0.28),transparent_58%)]"
        />
        <div className="relative flex items-center justify-between gap-2">
          <h2 className="eyebrow flex items-center gap-1.5 text-flood">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Latest delivery
          </h2>
          <span className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">
            Standby
          </span>
        </div>
        <p className="relative mt-3 text-sm leading-relaxed text-white/70">
          Connected to the broadcast stream. Waiting for the next delivery...
        </p>
      </section>
    );
  }

  const outcome = formatBallOutcome(latestBall);
  const overLabel = formatDeliveryOver(latestBall);
  const rawCommentary =
    typeof latestBall.commentary === "string"
      ? latestBall.commentary.trim()
      : typeof latestBall.text === "string"
        ? latestBall.text.trim()
        : "";
  const hasCommentary = rawCommentary.length > 0;
  const commentary = hasCommentary ? rawCommentary : outcome.subtitle;
  const isLiveLatest =
    liveDeliverySeq !== null &&
    liveDeliverySeq !== undefined &&
    Number(latestBall.seq) === Number(liveDeliverySeq);
  const title = formatDeliveryTitle(overLabel, outcome);
  const batterName = latestBall.batsman || latestBall.batter;

  return (
    <section
      key={latestBall.seq}
      aria-label="Latest Delivery"
      className={`relative overflow-hidden rounded-2xl bg-navy p-5 text-white shadow-float sm:p-6 ${
        isLiveLatest ? "animate-highlight-flash" : ""
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(29,95,209,0.3),transparent_58%)]"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <h2 className="eyebrow flex items-center gap-1.5 text-flood">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          Latest delivery
        </h2>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/65">
          {isLiveLatest && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-flood/15 px-2.5 py-1 font-extrabold uppercase tracking-[0.14em] text-flood">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-flood"
              />
              Live
            </span>
          )}
          <span className="rounded-md bg-white/10 px-2 py-1 tabular text-white/85">
            Over {overLabel}
          </span>
          <span className="rounded-md bg-white/10 px-2 py-1 tabular">
            #{latestBall.seq}
          </span>
        </div>
      </div>

      <div className="relative mt-4 flex items-center gap-4 sm:gap-5">
        <OutcomeBadge
          outcome={outcome}
          size="lg"
          className="shadow-[0_16px_30px_-16px_rgba(0,0,0,0.8)]"
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-display text-[1.7rem] font-bold leading-none text-white sm:text-[1.85rem]">
            {title}
            <span className="font-sans text-xs font-semibold text-white/55">
              {outcome.runs} {outcome.runs === 1 ? "run" : "runs"}
            </span>
          </h3>

          <p className="mt-1.5 break-words text-sm leading-relaxed text-white/75">
            {hasCommentary && (
              <Sparkles
                className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-flood"
                aria-label="AI commentary"
              />
            )}
            {commentary}
          </p>

          {(latestBall.bowler || batterName) && (
            <p className="mt-1.5 text-xs text-white/55">
              {latestBall.bowler && (
                <span>
                  Bowler:{" "}
                  <strong className="font-semibold text-white/85">
                    {latestBall.bowler}
                  </strong>
                </span>
              )}
              {latestBall.bowler && batterName && (
                <span aria-hidden="true" className="mx-2 text-white/25">
                  ·
                </span>
              )}
              {batterName && (
                <span>
                  Batter:{" "}
                  <strong className="font-semibold text-white/85">
                    {batterName}
                  </strong>
                </span>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
