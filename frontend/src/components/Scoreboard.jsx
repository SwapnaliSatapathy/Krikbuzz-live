import { useEffect, useRef, useState } from "react";
import {
  TEAM_META,
  calculateRunRate,
  formatBallOutcome,
} from "../utils/matchUtils";
import { getDeliveryDuration, nowMs } from "../utils/deliveryDisplay";
import OverTracker from "./OverTracker";

function AnimatedNumber({ value }) {
  const target = Math.max(0, Number(value) || 0);
  const [displayValue, setDisplayValue] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    const from = displayRef.current;
    if (from === target) return undefined;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (
      prefersReducedMotion ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      displayRef.current = target;
      const timer = window.setTimeout(() => setDisplayValue(target), 0);
      return () => window.clearTimeout(timer);
    }

    let frameId = 0;
    const duration = 460;
    const startedAt = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / duration));
      const eased = 1 - (1 - progress) ** 3;
      const nextValue = Math.round(from + (target - from) * eased);

      displayRef.current = nextValue;
      setDisplayValue(nextValue);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        displayRef.current = target;
        setDisplayValue(target);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [target]);

  return (
    <span key={target} className="score-tick tabular">
      {displayValue}
    </span>
  );
}

const BAND_STATUS = {
  connected: { label: "Connected", dot: "bg-flood", animate: true, text: "text-white/80" },
  connecting: { label: "Connecting", dot: "bg-flood/70", animate: true, text: "text-white/70" },
  reconnecting: { label: "Reconnecting", dot: "bg-extra-light", animate: true, text: "text-extra-light" },
  disconnected: { label: "Disconnected", dot: "bg-ball", animate: false, text: "text-white" },
};

function TeamPlate({ code, team }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold leading-none shadow-[0_10px_24px_-12px_rgba(0,0,0,0.7)] sm:h-14 sm:w-14 sm:text-xl ${
        team?.plate || "bg-white/10 text-white"
      }`}
    >
      {code}
    </span>
  );
}

export default function Scoreboard({
  matchState,
  balls = [],
  liveDelivery = null,
  catchUpActiveSeq = null,
  connectionStatus = "connected",
}) {
  const [mountedAt] = useState(nowMs);
  const {
    teams = {},
    battingTeam,
    innings,
    oversDisplay,
    target,
    status,
    simulated = true,
  } = matchState || {};

  const activeCode = battingTeam === "AUS" ? "AUS" : "IND";
  const otherCode = activeCode === "IND" ? "AUS" : "IND";
  const activeTeam = teams[activeCode] || TEAM_META[activeCode];
  const otherTeam = teams[otherCode] || TEAM_META[otherCode];

  const overs = oversDisplay || activeTeam?.overs || "0.0";
  const crr = calculateRunRate(activeTeam?.runs || 0, overs);
  const inningsLabel =
    innings === 1
      ? "1st innings"
      : innings === 2
        ? "2nd innings"
        : `Innings ${innings || 1}`;
  const statusLabel = String(status || "live").replace(/_/g, " ");
  const isLiveStatus = String(status || "live").toLowerCase() === "live";

  const hasOtherBatted =
    Number(innings) === 2 ||
    (Number(otherTeam?.runs) || 0) > 0 ||
    (Number(otherTeam?.wickets) || 0) > 0 ||
    parseFloat(otherTeam?.overs) > 0;

  // Freshness is derived from `receivedAt` so navigating away and back never
  // replays a stale bead pop or scoreboard emphasis.
  const liveOutcome = liveDelivery?.ball
    ? formatBallOutcome(liveDelivery.ball)
    : null;
  const liveReceivedAt = Number(liveDelivery?.receivedAt);
  const hasLiveSeq =
    liveDelivery?.seq !== null && liveDelivery?.seq !== undefined;
  const liveIsFresh =
    hasLiveSeq &&
    Boolean(liveOutcome) &&
    (!Number.isFinite(liveReceivedAt) ||
      mountedAt - liveReceivedAt <
        getDeliveryDuration(liveOutcome.kind) + 350);
  const liveDeliverySeq = liveIsFresh ? Number(liveDelivery.seq) : null;

  // Scoreboard emphasis only for a fresh, genuinely live boundary/wicket.
  let emphasisClass = "";
  let emphasisKey = "score";
  if (
    liveIsFresh &&
    (liveOutcome.kind === "four" ||
      liveOutcome.kind === "six" ||
      liveOutcome.kind === "wicket")
  ) {
    emphasisClass = `score-emphasis--${liveOutcome.kind}`;
    emphasisKey = `emphasis-${liveDelivery.seq}`;
  }

  const bandStatus = BAND_STATUS[connectionStatus] || BAND_STATUS.connecting;

  const scoreBlock = (
    <div className="flex flex-col items-center">
      <div
        key={emphasisKey}
        className={`score-emphasis ${emphasisClass} flex items-baseline justify-center font-display font-bold leading-[0.82] tracking-tight text-white`}
      >
        <span className="sr-only">
          {activeTeam?.name || activeCode} {Number(activeTeam?.runs) || 0} runs
          for {Number(activeTeam?.wickets) || 0} wickets, {overs} overs.
        </span>
        <span
          aria-hidden="true"
          className="tabular text-[clamp(3.25rem,13.5vw,4.75rem)] lg:text-[clamp(4.5rem,8vw,6.75rem)]"
        >
          <AnimatedNumber value={activeTeam?.runs} />
        </span>
        <span
          aria-hidden="true"
          className="mx-0.5 text-[clamp(2rem,8.5vw,3rem)] text-white/45 lg:mx-1 lg:text-[clamp(2.75rem,5vw,4.25rem)]"
        >
          /
        </span>
        <span
          aria-hidden="true"
          className="tabular text-[clamp(3.25rem,13.5vw,4.75rem)] text-flood lg:text-[clamp(4.5rem,8vw,6.75rem)]"
        >
          <AnimatedNumber value={activeTeam?.wickets} />
        </span>
      </div>
      <p className="mt-2 hidden text-sm font-semibold text-white/65 lg:block">
        <span className="tabular text-white/85">{overs} overs</span>
        <span aria-hidden="true" className="mx-2 text-white/25">
          ·
        </span>
        CRR <span className="tabular text-white/85">{crr}</span>
      </p>
    </div>
  );

  const renderTeam = (code, align) => {
    const team = teams[code] || TEAM_META[code] || { code, name: code };
    const isBattingTeam = code === activeCode;
    const hasBatted = isBattingTeam || hasOtherBatted;
    const isRight = align === "right";

    return (
      <div
        className={`flex min-w-0 items-center gap-3 sm:gap-4 ${
          isRight ? "justify-end text-right" : ""
        }`}
      >
        {!isRight && <TeamPlate code={code} team={team} />}
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-bold leading-none text-white sm:text-[1.9rem]">
            {team.name || code}
          </p>
          {isBattingTeam ? (
            <p className="mt-1.5 text-sm font-semibold text-flood">Batting</p>
          ) : hasBatted ? (
            <p className="mt-1.5 text-sm font-semibold text-white/80 tabular">
              {Number(team.runs) || 0}/{Number(team.wickets) || 0}{" "}
              <span className="font-medium text-white/50">
                ({team.overs || "0.0"} ov)
              </span>
            </p>
          ) : (
            <p className="mt-1.5 text-sm font-medium text-white/60">Bowling</p>
          )}
        </div>
        {isRight && <TeamPlate code={code} team={team} />}
      </div>
    );
  };

  return (
    <section
      aria-label="Match Scoreboard"
      className="surface-navy relative overflow-hidden bg-navy text-white"
    >
      <div className="stadium-arcs" aria-hidden="true">
        <span className="stadium-arc stadium-arc--a" />
        <span className="stadium-arc stadium-arc--b" />
        <span className="stadium-arc stadium-arc--c" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
        {/* Meta strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {simulated && (
              <span className="inline-flex items-center rounded-md border border-flood/70 px-2.5 py-1 text-xs font-bold leading-none text-flood">
                Simulated match
              </span>
            )}
            <span className="hidden items-center rounded-md border border-white/15 px-2.5 py-1 text-xs font-semibold leading-none text-white/70 lg:inline-flex">
              {inningsLabel}
            </span>
            {target !== null && target !== undefined && (
              <span className="hidden items-center rounded-md border border-flood/40 bg-flood/10 px-2.5 py-1 text-xs font-bold leading-none text-flood tabular lg:inline-flex">
                Target {target}
              </span>
            )}
            {!isLiveStatus && (
              <span className="inline-flex items-center rounded-md border border-white/15 px-2.5 py-1 text-xs font-semibold capitalize leading-none text-white/75">
                {statusLabel}
              </span>
            )}
          </div>

          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 text-xs font-semibold lg:hidden ${bandStatus.text}`}
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {bandStatus.animate && (
                <span
                  className={`animate-live-beacon absolute inline-flex h-full w-full rounded-full ${bandStatus.dot}`}
                />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${bandStatus.dot}`}
              />
            </span>
            {bandStatus.label}
          </span>
        </div>

        {/* Desktop score row */}
        <div className="relative mt-6 hidden items-center gap-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          {renderTeam("IND", "left")}
          {scoreBlock}
          {renderTeam("AUS", "right")}
        </div>

        {/* Mobile score row */}
        <div className="relative mt-5 lg:hidden">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="min-w-0">
              <p className="truncate font-display text-2xl font-bold leading-none text-white">
                {activeTeam?.name || activeCode}
              </p>
              <p className="mt-1.5 text-xs font-semibold text-flood">Batting</p>
            </div>

            {scoreBlock}

            <div className="text-right">
              <p className="font-display text-xl font-bold leading-none text-white tabular">
                {overs}{" "}
                <span className="font-sans text-xs font-semibold text-white/60">
                  ov
                </span>
              </p>
              <p className="mt-1.5 text-xs font-medium text-white/60">
                CRR <span className="tabular text-white/85">{crr}</span>
              </p>
            </div>
          </div>

          {hasOtherBatted && otherTeam && (
            <p className="mt-3 text-center text-xs font-semibold text-white/65 tabular">
              {otherTeam.name || otherCode}{" "}
              <span className="text-white/85">
                {Number(otherTeam.runs) || 0}/{Number(otherTeam.wickets) || 0}
              </span>{" "}
              ({otherTeam.overs || "0.0"} ov)
            </p>
          )}
        </div>

        {/* Integrated over tracker */}
        <OverTracker
          className="relative mt-4 border-t border-white/10 pt-4 sm:mt-5 sm:pt-5"
          matchState={matchState}
          balls={balls}
          liveDeliverySeq={liveDeliverySeq}
          catchUpActiveSeq={catchUpActiveSeq}
        />
      </div>
    </section>
  );
}
