import { formatBallOutcome } from "./matchUtils.js";

export const LEGAL_BALLS_PER_OVER = 6;

/**
 * Derive the live over from the newest-first `balls` feed.
 *
 * The live over is the newest contiguous run of deliveries from the same
 * innings and over, which also isolates a new innings/over or demo cycle
 * from earlier history. Wides and no-balls never count as legal deliveries.
 */
export function deriveCurrentOver(balls) {
  if (!Array.isArray(balls) || balls.length === 0) {
    return {
      deliveries: [],
      innings: null,
      over: null,
      legalBalls: 0,
      overRuns: 0,
      isComplete: false,
    };
  }

  const newest = balls[0];
  const innings = Number(newest.innings) || 1;
  const over = Number.isFinite(Number(newest.over)) ? Number(newest.over) : 0;

  const currentDeliveries = [];
  for (const ball of balls) {
    const ballInnings = Number(ball?.innings) || 1;
    const ballOver = Number.isFinite(Number(ball?.over))
      ? Number(ball.over)
      : 0;
    if (ballInnings !== innings || ballOver !== over) break;
    currentDeliveries.push(ball);
  }

  currentDeliveries.sort((a, b) => Number(a.seq) - Number(b.seq));

  let legalBalls = 0;
  let overRuns = 0;
  const deliveryRows = currentDeliveries.map((ball) => {
    const outcome = formatBallOutcome(ball);
    let legalNumber = null;
    if (outcome.isLegal) {
      legalBalls += 1;
      legalNumber = legalBalls;
    }
    overRuns += Number(ball?.runs) || 0;
    return { ball, outcome, legalNumber };
  });

  return {
    deliveries: deliveryRows,
    innings,
    over,
    legalBalls,
    overRuns,
    isComplete: legalBalls >= LEGAL_BALLS_PER_OVER,
  };
}

/**
 * Returns the live-over row when `seq` is the sixth legal delivery of an over,
 * otherwise null. Used to show a subtle over-complete cue for live balls only.
 */
export function findOverCompletingRow(balls, seq) {
  if (!Array.isArray(balls) || balls.length === 0) return null;
  const newest = balls[0];
  if (!newest || Number(newest.seq) !== Number(seq)) return null;

  const current = deriveCurrentOver(balls);
  const row = current.deliveries.find(
    (item) => Number(item.ball?.seq) === Number(seq)
  );
  if (!row || !row.outcome.isLegal) return null;
  if (row.legalNumber !== LEGAL_BALLS_PER_OVER) return null;

  return { current, row };
}
