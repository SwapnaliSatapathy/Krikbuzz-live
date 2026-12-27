/**
 * Presentation helpers shared by the delivery overlay, over tracker, feed,
 * latest-delivery card and over-completion toast. Pure functions only so they
 * can be unit tested with node:test.
 */

export const MAJOR_KINDS = new Set(["six", "four", "wicket"]);

/** How long each overlay scene/chip stays on screen (ms). */
export const DELIVERY_DURATION_MS = {
  six: 1800,
  four: 1120,
  wicket: 1600,
  wide: 1150,
  "no-ball": 1150,
  bye: 950,
  "leg-bye": 950,
  extra: 950,
  dot: 800,
  runs: 950,
};

/** Delay after a live 6th-legal-ball before the subtle over-complete pill shows. */
export const OVER_COMPLETE_DELAY_MS = {
  six: 1950,
  four: 1200,
  wicket: 1680,
  wide: 1050,
  "no-ball": 1050,
  bye: 950,
  "leg-bye": 950,
  extra: 950,
  dot: 800,
  runs: 950,
};

export const OVER_TOAST_DURATION_MS = 2400;

/** Tiny clock wrapper so components can capture a mount timestamp without
 * calling impure globals directly during render. */
export function nowMs() {
  return Date.now();
}

export function getDeliveryDuration(kind) {
  return DELIVERY_DURATION_MS[kind] || 950;
}

export function getOverCompleteDelay(kind) {
  const delay = OVER_COMPLETE_DELAY_MS[kind];
  return delay === undefined ? 1000 : delay;
}

export function isMajorKind(kind) {
  return MAJOR_KINDS.has(kind);
}

/** Badge colour/outline variant for an outcome. */
export function getBadgeVariant(outcome) {
  switch (outcome?.kind) {
    case "four":
      return "four";
    case "six":
      return "six";
    case "wicket":
      return "wicket";
    case "wide":
    case "no-ball":
    case "bye":
    case "leg-bye":
    case "extra":
      return "extra";
    default:
      return "neutral";
  }
}

/** Short noun used in headings such as "15.4 Wicket" or "Wicket, 15.4". */
export function getOutcomeLabel(outcome) {
  if (!outcome) return "Delivery";
  switch (outcome.kind) {
    case "six":
      return "Six";
    case "four":
      return "Four";
    case "wicket":
      return "Wicket";
    case "dot":
      return "Dot ball";
    case "wide":
      return "Wide";
    case "no-ball":
      return "No ball";
    case "bye":
      return outcome.runs === 1 ? "Bye" : "Byes";
    case "leg-bye":
      return outcome.runs === 1 ? "Leg bye" : "Leg byes";
    case "extra":
      return "Extra";
    default:
      return `${outcome.runs} ${outcome.runs === 1 ? "run" : "runs"}`;
  }
}

/** "15.4 Wicket" style feed heading. */
export function formatFeedHeading(overLabel, outcome) {
  return `${overLabel} ${getOutcomeLabel(outcome)}`;
}

/** "Wicket, 15.4" style heading for the latest-delivery card and overlay. */
export function formatDeliveryTitle(overLabel, outcome) {
  return `${getOutcomeLabel(outcome)}, ${overLabel}`;
}

/** Clean dismissal text straight from the payload; never invents a type. */
export function getWicketTypeLabel(ball) {
  const raw = ball?.wicketType;
  if (typeof raw !== "string") return null;
  const clean = raw.trim().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  if (!clean) return null;
  return clean.replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Only an explicit `bowled` dismissal gets the stumps/bails scene. */
export function isBowledWicket(ball, outcome) {
  if (!outcome?.isWicket) return false;
  const raw = typeof ball?.wicketType === "string" ? ball.wicketType : "";
  return raw.trim().toLowerCase().replace(/[-_\s]+/g, "") === "bowled";
}

/** Subtitle for the WICKET mark: dismissal type only when the data has one. */
export function getWicketSceneMeta(ball, overLabel) {
  const typeLabel = getWicketTypeLabel(ball);
  return typeLabel ? `${typeLabel} · Over ${overLabel}` : `Over ${overLabel}`;
}
