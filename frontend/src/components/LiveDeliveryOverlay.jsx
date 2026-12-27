import { useEffect, useState } from "react";
import { formatBallOutcome, formatDeliveryOver } from "../utils/matchUtils";
import {
  getDeliveryDuration,
  getWicketSceneMeta,
  isBowledWicket,
  isMajorKind,
  nowMs,
} from "../utils/deliveryDisplay";
import OutcomeBadge from "./OutcomeBadge";

const EXTRA_KINDS = new Set(["wide", "no-ball", "bye", "leg-bye", "extra"]);

function FourScene({ overLabel }) {
  return (
    <>
      <div className="delivery-scene delivery-scene--four" aria-hidden="true">
        <div className="four-wash" />
        <div className="four-pitch" />
        <div className="four-pitch__crease" />
        <div className="four-sweep" />
        <div className="four-ball">
          <img
            src="/animations/cricket-ball-motion.svg"
            alt=""
            width="420"
            height="200"
            draggable="false"
          />
        </div>
        <div className="four-rope" />
      </div>
      <div className="scene-mark four-mark">
        <span className="four-mark__slab" aria-hidden="true" />
        <span className="scene-mark__eyebrow">Boundary</span>
        <span className="scene-mark__word">FOUR</span>
        <span className="scene-mark__meta">
          4 runs off the bat
          <span aria-hidden="true">·</span>
          Over {overLabel}
        </span>
      </div>
    </>
  );
}

function SixScene({ overLabel }) {
  return (
    <>
      <div className="delivery-scene delivery-scene--six" aria-hidden="true">
        <div className="six-wash" />
        <div className="six-arc six-arc--a" />
        <div className="six-arc six-arc--b" />
        <div className="six-beam six-beam--l" />
        <div className="six-beam six-beam--r" />
        <div className="six-flight">
          <img
            className="six-flight__trail"
            src="/animations/cricket-ball-motion.svg"
            alt=""
            draggable="false"
          />
          <img
            className="six-flight__ball"
            src="/animations/cricket-ball.svg"
            alt=""
            draggable="false"
          />
        </div>
        <img
          className="six-particles"
          src="/animations/impact-particles.svg"
          alt=""
          draggable="false"
        />
      </div>
      <div className="scene-mark six-mark">
        <span className="six-mark__slab" aria-hidden="true" />
        <span className="scene-mark__eyebrow">Maximum</span>
        <span className="scene-mark__word">SIX</span>
        <span className="scene-mark__meta">
          <span className="six-mark__dot" aria-hidden="true" />6 runs
          <span aria-hidden="true">·</span>
          Over {overLabel}
        </span>
      </div>
    </>
  );
}

function BowledScene({ overLabel, ball }) {
  return (
    <>
      <div className="delivery-scene delivery-scene--wicket" aria-hidden="true">
        <div className="wicket-wash" />
        <div className="wicket-stumps">
          <img
            className="wicket-stumps__intact"
            src="/animations/cricket-stumps.svg"
            alt=""
            width="200"
            height="300"
            draggable="false"
          />
          <img
            className="wicket-stumps__bare"
            src="/animations/cricket-stumps-bare.svg"
            alt=""
            width="200"
            height="300"
            draggable="false"
          />
          <img
            className="wicket-bails"
            src="/animations/cricket-bails.svg"
            alt=""
            width="200"
            height="300"
            draggable="false"
          />
        </div>
        <div className="wicket-ball">
          <img
            src="/animations/cricket-ball-motion.svg"
            alt=""
            width="420"
            height="200"
            draggable="false"
          />
        </div>
        <img
          className="wicket-particles"
          src="/animations/impact-particles.svg"
          alt=""
          draggable="false"
        />
      </div>
      <div className="scene-mark wicket-mark">
        <span className="wicket-mark__slab" aria-hidden="true" />
        <span className="scene-mark__eyebrow">Wicket falls</span>
        <span className="scene-mark__word">WICKET</span>
        <span className="scene-mark__meta">
          {getWicketSceneMeta(ball, overLabel)}
        </span>
      </div>
    </>
  );
}

function RestrainedWicketScene({ overLabel, ball }) {
  return (
    <>
      <div className="delivery-scene delivery-scene--wicket" aria-hidden="true">
        <div className="wicket-wash" />
        <div className="wicket-restrained">
          <span className="wicket-ring" />
          <span className="wicket-ring wicket-ring--two" />
          <img
            className="wicket-particles wicket-particles--soft"
            src="/animations/impact-particles.svg"
            alt=""
            draggable="false"
          />
        </div>
      </div>
      <div className="scene-mark wicket-mark">
        <span className="wicket-mark__slab" aria-hidden="true" />
        <span className="scene-mark__eyebrow">Wicket falls</span>
        <span className="scene-mark__word">WICKET</span>
        <span className="scene-mark__meta">
          {getWicketSceneMeta(ball, overLabel)}
        </span>
      </div>
    </>
  );
}

export default function LiveDeliveryOverlay({ liveDelivery }) {
  const seq =
    liveDelivery?.seq !== null && liveDelivery?.seq !== undefined
      ? Number(liveDelivery.seq)
      : null;
  const ball = liveDelivery?.ball || null;
  const outcome = ball ? formatBallOutcome(ball) : null;
  const kind = outcome?.kind || "runs";
  const isMajor = isMajorKind(kind);
  const duration = getDeliveryDuration(kind);
  const receivedAt = Number(liveDelivery?.receivedAt);
  const hasReceivedAt = Number.isFinite(receivedAt) && receivedAt > 0;

  // `mountedAt` is captured once: a delivery that arrived long before this
  // mount (e.g. after navigating back from /home) is stale and never plays.
  const [mountedAt] = useState(nowMs);
  const [hiddenKey, setHiddenKey] = useState(null);

  // Unique per live delivery, even if seq restarts after a match reset.
  const deliveryKey =
    seq === null || Number.isNaN(seq)
      ? null
      : `${ball?.cycle ?? ""}:${seq}:${hasReceivedAt ? receivedAt : 0}`;

  useEffect(() => {
    if (deliveryKey === null) return undefined;

    // If the overlay was mounted mid-delivery, the scene has already been
    // playing for (now - receivedAt); keep only the remaining window.
    const startedAt = hasReceivedAt ? receivedAt : Date.now();
    const remaining = duration - (Date.now() - startedAt);

    const timer = window.setTimeout(
      () => setHiddenKey(deliveryKey),
      Math.max(0, remaining) + 20
    );

    return () => window.clearTimeout(timer);
  }, [deliveryKey, duration, receivedAt, hasReceivedAt]);

  if (!ball || !outcome || seq === null || Number.isNaN(seq)) {
    return null;
  }

  const alreadyExpiredOnMount =
    hasReceivedAt && mountedAt - receivedAt >= duration;
  if (hiddenKey === deliveryKey || alreadyExpiredOnMount) {
    return null;
  }

  const overLabel = formatDeliveryOver(ball);
  const ageOnMount = hasReceivedAt ? Math.max(0, mountedAt - receivedAt) : 0;
  const remainingMs = Math.max(
    250,
    duration - Math.min(ageOnMount, duration - 250)
  );

  if (isMajor) {
    const bowled = kind === "wicket" && isBowledWicket(ball, outcome);
    return (
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="delivery-stage"
      >
        <div
          key={seq}
          className="absolute inset-0"
          style={{ "--scene-duration": `${duration}ms` }}
        >
          {kind === "four" && <FourScene overLabel={overLabel} />}
          {kind === "six" && <SixScene overLabel={overLabel} />}
          {kind === "wicket" &&
            (bowled ? (
              <BowledScene overLabel={overLabel} ball={ball} />
            ) : (
              <RestrainedWicketScene overLabel={overLabel} ball={ball} />
            ))}
          <span className="sr-only">
            {kind === "wicket"
              ? `${outcome.subtitle}, over ${overLabel}`
              : `${outcome.title} Over ${overLabel}, ${outcome.runs} runs`}
          </span>
        </div>
      </div>
    );
  }

  const isExtraChip = EXTRA_KINDS.has(kind);

  return (
    <div className="live-chip-stage">
      <div
        key={seq}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        style={{ "--chip-duration": `${remainingMs}ms` }}
        className={`live-chip ${isExtraChip ? "live-chip--extra" : ""}`}
      >
        <img
          className={
            isExtraChip ? "live-chip__extra-ball" : "live-chip__ball"
          }
          src="/animations/cricket-ball.svg"
          alt=""
          draggable="false"
        />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 font-display text-lg font-bold leading-none text-white">
            {outcome.title}
            <span className="font-sans text-[11px] font-semibold text-white/55">
              Over {overLabel}
            </span>
          </p>
          <p className="mt-1 truncate text-xs text-white/65">
            {outcome.subtitle}
          </p>
        </div>
        <OutcomeBadge outcome={outcome} size="sm" aria-hidden="true" />
      </div>
    </div>
  );
}
