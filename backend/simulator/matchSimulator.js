
import { randomUUID } from "node:crypto";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import {
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastMatchReset,
} from "../sockets/broadcast.js";
import { scorePredictionsForOver } from "../services/predictionScoring.js";
import {
  generateLocalCommentary,
  queueCommentary,
} from "../services/commentaryService.js";
import {
  acquireSimulatorLease,
  isDuplicateKeyError,
  releaseSimulatorLease,
} from "./simulatorLock.js";

// Simulator lifecycle state
let simulatorTimer = null;
let simulatorIO = null;
let simulatorProcessing = false;
let simulatorStartPromise = null;
let simulatorActive = false;
let simulatorRunId = 0;
let simulatorLeaseStatus = "idle";

const SIMULATOR_INTERVAL = 2500;
const SIMULATOR_INSTANCE_ID = randomUUID();

// Each simulator run uses its own lease owner so that a stale in-flight run
// can never release (or be mistaken for) a newer run in the same process.
const getRunOwner = (runId) => `${SIMULATOR_INSTANCE_ID}:${runId}`;

const releaseRunLease = (runId) => {
  releaseSimulatorLease({
    matchId: "demo",
    owner: getRunOwner(runId),
  }).catch((error) => {
    console.error("Simulator lease release failed:", error.message);
  });
};

// Highest sequence actually stored for a match. Uses the existing
// { matchId, seq } index, so no new index or collection is required.
export const getLatestPersistedSeq = async (
  matchId = "demo",
  BallModel = Ball
) => {
  const latestBall = await BallModel.findOne({ matchId })
    .sort({ seq: -1 })
    .select("seq")
    .lean();

  return Number(latestBall?.seq) || 0;
};

// The next sequence is always strictly greater than both the stored counter
// and every delivery that already exists for the match.
export const computeNextSequence = (lastBallSeq, latestPersistedSeq) =>
  Math.max(Number(lastBallSeq) || 0, Number(latestPersistedSeq) || 0) + 1;

/**
 * Insert a delivery. If the sequence was already taken by another writer
 * (rolling deploy overlap, crash recovery, manual/legacy writer), never retry
 * the same sequence: raise lastBallSeq past the persisted maximum with $max
 * (so it can never move backwards) and let the next tick continue from there.
 */
export const insertBallSafely = async ({
  ball,
  matchId = "demo",
  BallModel = Ball,
  MatchModel = Match,
}) => {
  try {
    await BallModel.create(ball);
    return { inserted: true, seq: ball.seq };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const latestPersistedSeq = await getLatestPersistedSeq(matchId, BallModel);
    const resyncedSeq = Math.max(Number(ball.seq) || 0, latestPersistedSeq);

    await MatchModel.updateOne(
      { matchId },
      { $max: { lastBallSeq: resyncedSeq } }
    );

    console.warn(
      `Simulator skipped duplicate sequence ${ball.seq} for match ${matchId}; lastBallSeq resynced to ${resyncedSeq}.`
    );

    return { inserted: false, seq: ball.seq, resyncedSeq };
  }
};

const generateDelivery = () => {
  const random = Math.random();

  if (random < 0.06) {
    return {
      runs: 0,
      batsmanRuns: 0,
      extras: 0,
      extraType: "none",
      isWicket: true,
      wicketType: "bowled",
    };
  }

  if (random < 0.10) {
    return {
      runs: 1,
      batsmanRuns: 0,
      extras: 1,
      extraType: "wide",
      isWicket: false,
      wicketType: null,
    };
  }

  if (random < 0.12) {
    return {
      runs: 1,
      batsmanRuns: 0,
      extras: 1,
      extraType: "no-ball",
      isWicket: false,
      wicketType: null,
    };
  }

  const outcomes = [
    { runs: 0, probability: 0.25 },
    { runs: 1, probability: 0.30 },
    { runs: 2, probability: 0.15 },
    { runs: 3, probability: 0.03 },
    { runs: 4, probability: 0.17 },
    { runs: 6, probability: 0.10 },
  ];

  const value = Math.random();
  let cumulative = 0;

  for (const outcome of outcomes) {
    cumulative += outcome.probability;

    if (value < cumulative) {
      return {
        runs: outcome.runs,
        batsmanRuns: outcome.runs,
        extras: 0,
        extraType: "none",
        isWicket: false,
        wicketType: null,
      };
    }
  }
};

const initializeMatch = async () => {
  let match = await Match.findOne({ matchId: "demo" });

  if (!match) {
    try {
      match = await Match.create({
        matchId: "demo",
        teamA: {
          name: "India",
          shortName: "IND",
        },
        teamB: {
          name: "Australia",
          shortName: "AUS",
        },
        status: "live",
      });

      console.log("Demo match created!");
    } catch (error) {
      // Another instance booting at the same time created the demo match.
      if (!isDuplicateKeyError(error)) throw error;
      match = await Match.findOne({ matchId: "demo" });
    }
  }

  // Reconcile the stored counter with the deliveries that actually exist, so
  // a crash/restart between the ball insert and the match save cannot leave
  // lastBallSeq pointing at a sequence that is already stored (which would
  // otherwise repeat E11000 on every tick).
  const latestPersistedSeq = await getLatestPersistedSeq("demo");

  if (match && latestPersistedSeq > (Number(match.lastBallSeq) || 0)) {
    match = await Match.findOneAndUpdate(
      { matchId: "demo" },
      { $max: { lastBallSeq: latestPersistedSeq } },
      { new: true }
    );

    console.log(
      `Simulator sequence resynced from persisted deliveries: lastBallSeq=${latestPersistedSeq}`
    );
  }

  return match;
};

export const persistAndBroadcastCommentaryUpdate = async ({
  io,
  matchId,
  cycle,
  seq,
  commentary,
  MatchModel = Match,
  BallModel = Ball,
  broadcaster = broadcastCommentaryUpdate,
}) => {
  const trimmedCommentary =
    typeof commentary === "string" ? commentary.trim() : "";

  if (
    !matchId ||
    !Number.isFinite(Number(cycle)) ||
    !Number.isFinite(Number(seq)) ||
    !trimmedCommentary
  ) {
    return { updated: false, reason: "invalid" };
  }

  const currentMatch = await MatchModel.findOne({ matchId })
    .select("currentCycle")
    .lean();

  if (!currentMatch || (currentMatch.currentCycle || 1) !== Number(cycle)) {
    return { updated: false, reason: "stale_cycle" };
  }

  const updateResult = await BallModel.updateOne(
    { matchId, cycle: Number(cycle), seq: Number(seq) },
    { $set: { commentary: trimmedCommentary } }
  );

  if (!updateResult || updateResult.matchedCount === 0) {
    return { updated: false, reason: "not_found" };
  }

  if (io) {
    broadcaster(io, matchId, {
      type: "commentary",
      matchId,
      cycle: Number(cycle),
      seq: Number(seq),
      commentary: trimmedCommentary,
    });
  }

  return { updated: true };
};

const isRunCurrent = (runId) =>
  runId === undefined || (simulatorActive && runId === simulatorRunId);

const startNextDelivery = async (io, runId) => {
  if (!isRunCurrent(runId)) return;

  const match = await Match.findOne({ matchId: "demo" });

  if (!match || !isRunCurrent(runId)) return;

  // Restart the demo after both innings finish, advancing the cycle
  if (match.status === "completed") {
    match.teamA.score = 0;
    match.teamA.wickets = 0;
    match.teamA.overs = 0;

    match.teamB.score = 0;
    match.teamB.wickets = 0;
    match.teamB.overs = 0;

    match.currentInnings = 1;
    match.currentOver = 0;
    match.currentBall = 0;
    match.status = "live";
    match.currentCycle = (match.currentCycle || 1) + 1;

    // Keep lastBallSeq increasing across restarts
    await match.save();

    if (!isRunCurrent(runId)) return;

    broadcastMatchReset(io, "demo", {
      type: "match_reset",
      matchId: "demo",
      lastBallSeq: match.lastBallSeq,
      currentCycle: match.currentCycle,
    });
  }

  const cycle = match.currentCycle || 1;
  const innings = match.currentInnings;
  const battingTeam = innings === 1 ? match.teamA : match.teamB;

  const delivery = generateDelivery();
  const fallbackCommentary = generateLocalCommentary(delivery);

  // Derive the next sequence from both the stored counter and the highest
  // sequence actually persisted for this match, so a stale counter (crash,
  // restart, overlapped deploy) can never make us reuse an existing seq.
  const persistedSeq = await getLatestPersistedSeq("demo");
  const seq = computeNextSequence(match.lastBallSeq, persistedSeq);
  const over = match.currentOver;
  const ball = match.currentBall + 1;

  if (!isRunCurrent(runId)) return;

  // Save the delivery and fallback commentary immediately. If another writer
  // already claimed this sequence, the helper resyncs lastBallSeq instead of
  // retrying the same sequence.
  const insertResult = await insertBallSafely({
    ball: {
      matchId: "demo",
      cycle,
      seq,
      innings,
      over,
      ball,
      ...delivery,
      commentary: fallbackCommentary,
    },
  });

  if (!insertResult.inserted) return;

  // Update the score
  battingTeam.score += delivery.runs;

  if (delivery.isWicket) {
    battingTeam.wickets += 1;
  }

  const isLegal = !["wide", "no-ball"].includes(delivery.extraType);

  if (isLegal) {
    match.currentBall += 1;
  }

  // Check whether the over is complete
  const overCompleted = match.currentBall === 6;

  if (overCompleted) {
    match.currentOver++;
    match.currentBall = 0;
  }

  battingTeam.overs =
    match.currentOver + match.currentBall / 10;

  match.lastBallSeq = seq;

  // Check innings completion
  const inningsFinished =
    battingTeam.wickets >= 10 ||
    match.currentOver >= 20 ||
    (innings === 2 && battingTeam.score > match.teamA.score);

  if (inningsFinished) {
    if (innings === 1) {
      match.currentInnings = 2;
      match.currentOver = 0;
      match.currentBall = 0;
    } else {
      match.status = "completed";
    }
  }

  await match.save();

  // Broadcast the delivery immediately with fallback commentary
  broadcastBall(io, "demo", {
    type: "ball",
    matchId: "demo",
    cycle,
    seq,
    innings,
    over,
    ball,
    ...delivery,
    commentary: fallbackCommentary,
    score: {
      teamA: match.teamA,
      teamB: match.teamB,
    },
  });

  // Score predictions in the background
  if (overCompleted) {
    scorePredictionsForOver("demo", innings, over, cycle)
      .catch((error) => {
        console.error("Prediction scoring failed:", error.message);
      });
  }

  // Generate AI commentary in the background
  queueCommentary(
    {
      matchId: "demo",
      cycle,
      seq,
      innings,
      over,
      ball,
      ...delivery,
    },
    async (commentary) => {
      try {
        await persistAndBroadcastCommentaryUpdate({
          io,
          matchId: "demo",
          cycle,
          seq,
          commentary,
        });
      } catch (error) {
        console.error(
          `Failed to save commentary for ball ${seq}:`,
          error.message
        );
      }
    }
  );


  console.log(
    `Ball ${seq}: ${delivery.runs} runs${
      delivery.isWicket ? " - WICKET!" : ""
    }`
  );
};

const scheduleNextTick = (runId, delay = SIMULATOR_INTERVAL) => {
  if (!isRunCurrent(runId)) return;

  simulatorTimer = setTimeout(async () => {
    simulatorTimer = null;
    if (!isRunCurrent(runId) || simulatorProcessing) return;

    simulatorProcessing = true;
    const startedAt = Date.now();

    try {
      // Only the process holding the live lease for this match generates
      // deliveries. Every tick renews the lease, so a crashed or redeployed
      // instance hands over automatically once its lease expires.
      const hasLease = await acquireSimulatorLease({
        matchId: "demo",
        owner: getRunOwner(runId),
      });

      if (!isRunCurrent(runId)) return;

      if (!hasLease) {
        if (simulatorLeaseStatus !== "standby") {
          simulatorLeaseStatus = "standby";
          console.log(
            "Simulator standby: another instance holds the active lease for match demo."
          );
        }
        return;
      }

      if (simulatorLeaseStatus === "standby") {
        console.log(
          "Simulator acquired the match lease for demo; resuming deliveries."
        );
      }
      simulatorLeaseStatus = "leader";

      await startNextDelivery(simulatorIO, runId);
    } catch (error) {
      console.error("Simulator error:", error.message);
    } finally {
      simulatorProcessing = false;
      if (isRunCurrent(runId)) {
        const elapsed = Date.now() - startedAt;
        scheduleNextTick(runId, Math.max(0, SIMULATOR_INTERVAL - elapsed));
      } else {
        // Stopped while this tick was in flight: drop this run's lease.
        releaseRunLease(runId);
      }
    }
  }, delay);
};

// Start the simulator (singleton per process; one leader per match across processes)
export const startMatchSimulator = async (io) => {
  if (simulatorActive && (simulatorTimer || simulatorProcessing)) {
    return {
      running: true,
      message: "Simulator is already running.",
    };
  }

  if (simulatorStartPromise) {
    return simulatorStartPromise;
  }

  simulatorIO = io;
  simulatorActive = true;
  simulatorLeaseStatus = "idle";
  const runId = ++simulatorRunId;

  simulatorStartPromise = (async () => {
    try {
      await initializeMatch();

      // Check again before creating the timer (in case stopMatchSimulator was called)
      if (!isRunCurrent(runId)) {
        return {
          running: false,
          message: "Simulator was stopped before startup completed.",
        };
      }

      if (simulatorTimer) {
        return {
          running: true,
          message: "Simulator is already running.",
        };
      }

      console.log("Cricket simulator started!");
      scheduleNextTick(runId, SIMULATOR_INTERVAL);

      return {
        running: true,
        message: "Simulator started successfully.",
      };
    } finally {
      simulatorStartPromise = null;
    }
  })();

  return simulatorStartPromise;
};

// Stop the simulator
export const stopMatchSimulator = () => {
  const previousRunId = simulatorRunId;

  simulatorActive = false;
  simulatorRunId += 1;
  simulatorLeaseStatus = "idle";

  if (simulatorTimer) {
    clearTimeout(simulatorTimer);
    simulatorTimer = null;
  }

  simulatorIO = null;

  // Release immediately only when no delivery is in progress.
  // Otherwise, the in-flight tick releases its own lease in finally.
  if (!simulatorProcessing) {
    releaseRunLease(previousRunId);
  }

  console.log("Cricket simulator stopped!");

  return {
    running: false,
    message: "Simulator stopped successfully.",
  };
};

// Get simulator status
export const getSimulatorStatus = () => {
  return {
    running: Boolean(simulatorActive && (simulatorTimer || simulatorProcessing)),
    interval: SIMULATOR_INTERVAL,
    processing: simulatorProcessing,
  };
};