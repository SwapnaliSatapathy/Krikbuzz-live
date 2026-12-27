import test from "node:test";
import assert from "node:assert/strict";
import {
  applyBallToMatchState,
  applyCommentaryToBall,
  createInitialMatchState,
  parseCommentaryPayload,
} from "../src/utils/matchUtils.js";

test("Ball 10 Gemini commentary arriving after Ball 12 updates Ball 10 while main live commentary stays on Ball 12", () => {
  const initialBalls = [
    { matchId: "demo", cycle: 1, seq: 12, runs: 1, commentary: "Quick single taken." },
    { matchId: "demo", cycle: 1, seq: 11, runs: 0, commentary: "No run. The bowler keeps it tight." },
    { matchId: "demo", cycle: 1, seq: 10, runs: 4, commentary: "FOUR! Beautifully played to the boundary." },
  ];

  const payload = parseCommentaryPayload(
    {
      type: "commentary",
      matchId: "demo",
      cycle: 1,
      seq: 10,
      commentary: "  Whipped through mid-wicket for four!  ",
    },
    { matchId: "demo", currentCycle: 1 }
  );

  assert.ok(payload);
  const updatedBalls = applyCommentaryToBall(
    initialBalls,
    payload,
    payload.commentary
  );

  // Latest ball (main live commentary) remains Ball 12 with its own commentary
  assert.equal(updatedBalls[0].seq, 12);
  assert.equal(updatedBalls[0].commentary, "Quick single taken.");

  // Ball 10 is updated in place without reordering or inserting
  assert.equal(updatedBalls.length, 3);
  assert.equal(updatedBalls[2].seq, 10);
  assert.equal(updatedBalls[2].commentary, "Whipped through mid-wicket for four!");
});

test("out-of-order Gemini responses update only their matching balls and do not alter score or overs", () => {
  let state = createInitialMatchState();
  const ball10 = {
    matchId: "demo",
    cycle: 1,
    seq: 10,
    innings: 1,
    over: 1,
    ball: 4,
    runs: 4,
    batsmanRuns: 4,
    commentary: "Fallback 10",
  };
  const ball12 = {
    matchId: "demo",
    cycle: 1,
    seq: 12,
    innings: 1,
    over: 1,
    ball: 6,
    runs: 6,
    batsmanRuns: 6,
    commentary: "Fallback 12",
  };

  state = applyBallToMatchState(state, ball10);
  state = applyBallToMatchState(state, ball12);
  const scoreBefore = state.teams.IND.runs;
  const oversBefore = state.oversDisplay;

  let feed = [ball12, ball10];
  feed = applyCommentaryToBall(
    feed,
    { matchId: "demo", cycle: 1, seq: 12 },
    "Slogged over deep mid-wicket for six!"
  );
  feed = applyCommentaryToBall(
    feed,
    { matchId: "demo", cycle: 1, seq: 10 },
    "Crisp drive through covers for four!"
  );

  assert.equal(feed[0].seq, 12);
  assert.equal(feed[0].commentary, "Slogged over deep mid-wicket for six!");
  assert.equal(feed[1].seq, 10);
  assert.equal(feed[1].commentary, "Crisp drive through covers for four!");
  assert.equal(state.teams.IND.runs, scoreBefore);
  assert.equal(state.oversDisplay, oversBefore);
});

test("delayed commentary from an older cycle is rejected after match reset", () => {
  const stalePayload = parseCommentaryPayload(
    {
      matchId: "demo",
      cycle: 1,
      seq: 10,
      commentary: "Late cycle 1 commentary",
    },
    { matchId: "demo", currentCycle: 2 }
  );
  assert.equal(stalePayload, null);

  const cycle2Balls = [
    { matchId: "demo", cycle: 2, seq: 10, runs: 0, commentary: "Cycle 2 fallback" },
  ];
  const result = applyCommentaryToBall(
    cycle2Balls,
    { matchId: "demo", cycle: 1, seq: 10 },
    "Late cycle 1 commentary"
  );
  assert.equal(result, cycle2Balls);
  assert.equal(result[0].commentary, "Cycle 2 fallback");
});

test("commentary update for an older ball not in the visible feed does not insert a new delivery", () => {
  const feed = [
    { matchId: "demo", cycle: 1, seq: 102, runs: 1, commentary: "Fallback 102" },
    { matchId: "demo", cycle: 1, seq: 101, runs: 0, commentary: "Fallback 101" },
  ];

  const result = applyCommentaryToBall(
    feed,
    { matchId: "demo", cycle: 1, seq: 10 },
    "Old ball commentary"
  );

  assert.equal(result, feed);
  assert.equal(result.length, 2);
});
