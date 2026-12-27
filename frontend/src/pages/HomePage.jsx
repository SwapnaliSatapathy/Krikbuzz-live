import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, RotateCcw } from "lucide-react";
import { TEAM_META, formatBallOutcome } from "../utils/matchUtils";
import { getDeliveryDuration, nowMs } from "../utils/deliveryDisplay";
import OverTracker from "../components/OverTracker";

const FEATURES = [
  {
    title: "AI commentary",
    description: "Short broadcast-style lines for the deliveries.",
  },
  {
    title: "Ask the Match",
    description: "Answers drawn only from stored match data.",
  },
  {
    title: "Predict and climb",
    description: "Pick a run range and earn leaderboard points.",
  },
];

function LivePreviewCard({
  matchState,
  balls,
  isLoading,
  errorMessage,
  onRetry,
  liveDelivery,
}) {
  const [mountedAt] = useState(nowMs);
  const teams = matchState?.teams || {};
  const activeCode = matchState?.battingTeam === "AUS" ? "AUS" : "IND";
  const otherCode = activeCode === "IND" ? "AUS" : "IND";
  const activeTeam = teams[activeCode] || TEAM_META[activeCode];
  const otherTeam = teams[otherCode] || TEAM_META[otherCode];
  const overs = matchState?.oversDisplay || activeTeam?.overs || "0.0";
  const hasOtherBatted =
    Number(matchState?.innings) === 2 ||
    (Number(otherTeam?.runs) || 0) > 0 ||
    (Number(otherTeam?.wickets) || 0) > 0 ||
    parseFloat(otherTeam?.overs) > 0;

  const liveOutcome = liveDelivery?.ball
    ? formatBallOutcome(liveDelivery.ball)
    : null;
  const receivedAt = Number(liveDelivery?.receivedAt);
  const hasLiveSeq =
    liveDelivery?.seq !== null && liveDelivery?.seq !== undefined;
  const liveIsFresh =
    hasLiveSeq &&
    Boolean(liveOutcome) &&
    (!Number.isFinite(receivedAt) ||
      mountedAt - receivedAt < getDeliveryDuration(liveOutcome.kind) + 350);
  const liveDeliverySeq = liveIsFresh ? Number(liveDelivery.seq) : null;

  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-4 shadow-[0_30px_70px_-40px_rgba(0,0,0,0.9)] backdrop-blur-sm sm:p-6">
      <div
        role="status"
        className="flex items-center rounded-md border border-flood/70 px-3 py-1.5 text-xs font-bold leading-none text-flood"
      >
        Simulated match
      </div>

      {isLoading ? (
        <div
          aria-label="Loading live match preview"
          aria-busy="true"
          className="mt-5 animate-pulse"
        >
          <span className="sr-only">Loading live match preview…</span>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="space-y-2">
              <div className="h-6 w-24 rounded-lg bg-white/10" />
              <div className="h-4 w-16 rounded bg-white/10" />
            </div>
            <div className="mx-auto h-14 w-32 rounded-xl bg-white/10 sm:h-16 sm:w-40" />
            <div className="flex flex-col items-end space-y-2">
              <div className="h-6 w-24 rounded-lg bg-white/10" />
              <div className="h-4 w-16 rounded bg-white/10" />
            </div>
          </div>
          <div className="mt-6 flex items-center gap-2.5">
            <div className="mr-1 h-4 w-16 rounded bg-white/10" />
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="h-11 w-11 rounded-full bg-white/10 sm:h-14 sm:w-14"
              />
            ))}
          </div>
        </div>
      ) : errorMessage ? (
        <div role="alert" className="mt-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-extra-light"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-white">
                Live preview unavailable
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                {errorMessage}
              </p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="btn btn-on-navy btn-sm min-h-11 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-4">
            <div className="min-w-0">
              <p className="truncate font-display text-2xl font-bold leading-none text-white sm:text-[1.75rem]">
                {activeTeam?.name || activeCode}
              </p>
              <p className="mt-1.5 text-sm font-semibold text-flood">Batting</p>
            </div>

            <div className="text-center">
              <p className="flex items-baseline justify-center font-display font-bold leading-[0.85] tracking-tight">
                <span className="sr-only">
                  {activeTeam?.name || activeCode}{" "}
                  {Number(activeTeam?.runs) || 0} runs for{" "}
                  {Number(activeTeam?.wickets) || 0} wickets, {overs} overs.
                </span>
                <span
                  aria-hidden="true"
                  className="tabular text-[clamp(2.75rem,12vw,3.6rem)] text-white sm:text-[3.6rem]"
                >
                  {Number(activeTeam?.runs) || 0}
                </span>
                <span
                  aria-hidden="true"
                  className="mx-0.5 text-[clamp(1.75rem,7vw,2.25rem)] text-white/40 sm:text-[2.25rem]"
                >
                  /
                </span>
                <span
                  aria-hidden="true"
                  className="tabular text-[clamp(2.75rem,12vw,3.6rem)] text-flood sm:text-[3.6rem]"
                >
                  {Number(activeTeam?.wickets) || 0}
                </span>
              </p>
              <p className="mt-2 text-sm font-semibold text-white/65">
                <span className="tabular text-white/85">{overs} overs</span>
              </p>
            </div>

            <div className="min-w-0 text-right">
              <p className="truncate font-display text-2xl font-bold leading-none text-white sm:text-[1.75rem]">
                {otherTeam?.name || otherCode}
              </p>
              {hasOtherBatted ? (
                <p className="mt-1.5 text-sm font-semibold text-white/80 tabular">
                  {Number(otherTeam?.runs) || 0}/{Number(otherTeam?.wickets) || 0}{" "}
                  <span className="font-medium text-white/50">
                    ({otherTeam?.overs || "0.0"})
                  </span>
                </p>
              ) : (
                <p className="mt-1.5 text-sm font-medium text-white/60">
                  Bowling
                </p>
              )}
            </div>
          </div>

          <OverTracker
            className="mt-5 border-t border-white/10 pt-4"
            matchState={matchState}
            balls={balls}
            liveDeliverySeq={liveDeliverySeq}
            showMeta={false}
          />
        </>
      )}
    </div>
  );
}

export default function HomePage({
  matchState,
  balls,
  isLoading,
  errorMessage,
  onRetry,
  liveDelivery,
}) {
  return (
    <div className="bg-paper">
      {/* Navy hero */}
      <section className="surface-navy relative overflow-hidden bg-navy text-white">
        <div className="stadium-arcs" aria-hidden="true">
          <span className="stadium-arc stadium-arc--a" />
          <span className="stadium-arc stadium-arc--b" />
          <span className="stadium-arc stadium-arc--c" />
        </div>

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pb-16 sm:pt-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pb-24 lg:pt-20">
          <div>
            <h1 className="font-display text-[2.75rem] font-bold leading-[0.98] tracking-tight text-white sm:text-6xl lg:text-[4.5rem]">
              Every ball. Call the next over.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/70 sm:text-lg">
              Follow a simulated match, predict runs, chat with fans and ask AI
              what just happened.
            </p>
            <Link
              to="/"
              className="btn btn-primary btn-lg mt-7 h-13 min-h-[52px] px-7"
            >
              Enter the match
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>

          <LivePreviewCard
            matchState={matchState}
            balls={balls}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onRetry={onRetry}
            liveDelivery={liveDelivery}
          />
        </div>
      </section>

      {/* Features */}
      <section aria-label="What you can do" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-8 md:grid-cols-3 md:gap-10">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="border-t-2 border-navy pt-4">
              <h2 className="font-display text-2xl font-bold leading-none text-navy">
                {feature.title}
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
