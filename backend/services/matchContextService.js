
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";

// Get clean, current-cycle match data for Ask the Match
export const getMatchContext = async (matchId) => {
  // 1. Find the match
  const match = await Match.findOne({ matchId }).lean();

  if (!match) {
    return null;
  }

  let balls = [];

  // 2. Detect whether the simulator is in its reset window
  const isResetWindow =
    match.currentInnings === 1 &&
    match.currentOver === 0 &&
    match.currentBall === 0 &&
    match.lastBallSeq > 0;

  if (!isResetWindow && match.lastBallSeq > 0) {
    // Find the latest first delivery of a match cycle
    const cycleStart = await Ball.findOne({
      matchId,
      innings: 1,
      over: 0,
      ball: 1,
    })
      .sort({ seq: -1 })
      .lean();

    if (cycleStart) {
      // Retrieve only deliveries from the current cycle
      balls = await Ball.find({
        matchId,
        seq: {
          $gte: cycleStart.seq,
          $lte: match.lastBallSeq,
        },
      })
        .sort({ seq: 1 })
        .lean();
    }
  }

  // 3. Prepare statistics for both innings
  const inningsStats = [1, 2].map((inningsNumber) => {
    const inningsBalls = balls.filter(
      (item) => item.innings === inningsNumber
    );

    return {
      innings: inningsNumber,
      runs: inningsBalls.reduce((sum, item) => sum + item.runs, 0),
      wickets: inningsBalls.filter((item) => item.isWicket).length,
      extras: inningsBalls.reduce((sum, item) => sum + item.extras, 0),
      fours: inningsBalls.filter(
        (item) => item.batsmanRuns === 4
      ).length,
      sixes: inningsBalls.filter(
        (item) => item.batsmanRuns === 6
      ).length,
      dotBalls: inningsBalls.filter(
        (item) =>
          item.runs === 0 &&
          !["wide", "no-ball"].includes(item.extraType)
      ).length,
      wicketsDetails: inningsBalls
        .filter((item) => item.isWicket)
        .map((item) => ({
          over: item.over,
          ball: item.ball,
          wicketType: item.wicketType,
        })),
    };
  });

  // 4. Calculate current-over runs
  const currentOverBalls = balls.filter(
    (item) =>
      item.innings === match.currentInnings &&
      item.over === match.currentOver
  );

  const currentOverRuns = currentOverBalls.reduce(
    (sum, item) => sum + item.runs,
    0
  );

  // 5. Keep only the latest 20 deliveries
  const recentBalls = balls.slice(-20).map((item) => ({
    seq: item.seq,
    innings: item.innings,
    over: item.over,
    ball: item.ball,
    runs: item.runs,
    batsmanRuns: item.batsmanRuns,
    extras: item.extras,
    extraType: item.extraType,
    isWicket: item.isWicket,
    wicketType: item.wicketType,
    commentary: item.commentary || null,
  }));

  // 6. Return a compact, sanitized match context
  return {
    matchId: match.matchId,
    status: match.status,

    teamA: {
      name: match.teamA.name,
      score: match.teamA.score,
      wickets: match.teamA.wickets,
      overs: match.teamA.overs,
    },

    teamB: {
      name: match.teamB.name,
      score: match.teamB.score,
      wickets: match.teamB.wickets,
      overs: match.teamB.overs,
    },

    currentInnings: match.currentInnings,
    currentOver: match.currentOver,
    currentBall: match.currentBall,
    lastBallSeq: match.lastBallSeq,

    inningsStats,
    currentOverRuns,
    recentBalls,
  };
};
