import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGAL_BALLS_PER_OVER,
  deriveCurrentOver,
  findOverCompletingRow,
} from "../src/utils/overUtils.js";
import { formatBallOutcome } from "../src/utils/matchUtils.js";

function makeBall({
  seq,
  innings = 1,
  over = 0,
  ball = 1,
  runs = 0,
  batsmanRuns,
  extras,
  extraType,
  wicketType,
}) {
  const payload = {
    matchId: "demo",
    cycle: 1,
    seq,
    innings,
    over,
    ball,
    runs,
  };
  if (batsmanRuns !== undefined) payload.batsmanRuns = batsmanRuns;
  if (extras !== undefined) payload.extras = extras;
  if (extraType !== undefined) payload.extraType = extraType;
  if (wicketType !== undefined) payload.wicketType = wicketType;
  return payload;
}

/** Builds a newest-first feed for one over from legal ball run values. */
function buildOver({ over = 0, innings = 1, startSeq = 1, values, extras = [] }) {
  const deliveries = [];
  let seq = startSeq;
  let legalBall = 0;

  values.forEach((runs, index) => {
    legalBall += 1;
    const extra = extras.find((item) => item.after === index);
    if (extra) {
      deliveries.push(
        makeBall({
          seq,
          innings,
          over,
          ball: legalBall,
          runs: extra.runs,
          extraType: extra.extraType,
        })
      );
      seq += 1;
    }
    deliveries.push(
      makeBall({
        seq,
        innings,
        over,
        ball: legalBall,
        runs,
        batsmanRuns: runs,
      })
    );
    seq += 1;
  });

  return deliveries.reverse();
}

test("legal balls per over constant is six", () => {
  assert.equal(LEGAL_BALLS_PER_OVER, 6);
});

test("deriveCurrentOver counts runs, legal balls and excludes wides and no-balls from the legal count", () => {
  const feed = [
    makeBall({ seq: 7, over: 3, ball: 3, runs: 1, extraType: "wide" }),
    makeBall({ seq: 6, over: 3, ball: 3, runs: 1, extraType: "no-ball" }),
    makeBall({ seq: 5, over: 3, ball: 3, runs: 4, batsmanRuns: 4 }),
    makeBall({ seq: 4, over: 3, ball: 2, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 3, over: 3, ball: 1, runs: 1, batsmanRuns: 1 }),
    makeBall({ seq: 2, over: 2, ball: 6, runs: 6, batsmanRuns: 6 }),
  ];

  const current = deriveCurrentOver(feed);

  assert.equal(current.innings, 1);
  assert.equal(current.over, 3);
  assert.equal(current.legalBalls, 3);
  assert.equal(current.overRuns, 7);
  assert.equal(current.isComplete, false);
  assert.equal(current.deliveries.length, 5);

  const rowsBySeq = new Map(
    current.deliveries.map((row) => [row.ball.seq, row])
  );
  // newest-first feed is returned oldest-first inside the over
  assert.deepEqual(
    current.deliveries.map((row) => row.ball.seq),
    [3, 4, 5, 6, 7]
  );
  assert.equal(rowsBySeq.get(3).legalNumber, 1);
  assert.equal(rowsBySeq.get(4).legalNumber, 2);
  assert.equal(rowsBySeq.get(5).legalNumber, 3);
  assert.equal(rowsBySeq.get(6).legalNumber, null);
  assert.equal(rowsBySeq.get(7).legalNumber, null);
  assert.equal(rowsBySeq.get(6).outcome.isLegal, false);
  assert.equal(rowsBySeq.get(7).outcome.isLegal, false);
});

test("deriveCurrentOver isolates the live over from earlier overs and innings", () => {
  const feed = [
    makeBall({ seq: 30, over: 4, ball: 1, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 29, over: 3, ball: 6, runs: 4, batsmanRuns: 4 }),
    makeBall({ seq: 28, over: 3, ball: 5, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 27, over: 3, ball: 4, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 26, over: 3, ball: 3, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 25, over: 3, ball: 2, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 24, over: 3, ball: 1, runs: 0, batsmanRuns: 0 }),
  ];

  const current = deriveCurrentOver(feed);
  assert.equal(current.over, 4);
  assert.equal(current.legalBalls, 1);
  assert.equal(current.overRuns, 0);
  assert.equal(current.isComplete, false);
  assert.equal(current.deliveries.length, 1);

  const newInnings = deriveCurrentOver([
    makeBall({ seq: 60, innings: 2, over: 0, ball: 1, runs: 1, batsmanRuns: 1 }),
    makeBall({ seq: 59, innings: 1, over: 19, ball: 6, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 58, innings: 1, over: 19, ball: 5, runs: 0, batsmanRuns: 0 }),
  ]);
  assert.equal(newInnings.innings, 2);
  assert.equal(newInnings.over, 0);
  assert.equal(newInnings.legalBalls, 1);
  assert.equal(newInnings.deliveries.length, 1);
});

test("deriveCurrentOver handles empty or missing feeds", () => {
  for (const input of [[], null, undefined]) {
    const current = deriveCurrentOver(input);
    assert.equal(current.legalBalls, 0);
    assert.equal(current.overRuns, 0);
    assert.equal(current.isComplete, false);
    assert.deepEqual(current.deliveries, []);
  }
});

test("deriveCurrentOver completes an over only after six legal deliveries", () => {
  const feed = [
    makeBall({ seq: 6, over: 5, ball: 6, runs: 1, batsmanRuns: 1 }),
    makeBall({ seq: 5, over: 5, ball: 5, runs: 2, batsmanRuns: 2 }),
    makeBall({ seq: 4, over: 5, ball: 4, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 3, over: 5, ball: 3, runs: 6, batsmanRuns: 6 }),
    makeBall({ seq: 2, over: 5, ball: 2, runs: 4, batsmanRuns: 4 }),
    makeBall({ seq: 1, over: 5, ball: 1, runs: 1, batsmanRuns: 1 }),
  ];

  const current = deriveCurrentOver(feed);
  assert.equal(current.legalBalls, 6);
  assert.equal(current.overRuns, 14);
  assert.equal(current.isComplete, true);
  assert.deepEqual(
    current.deliveries.map((row) => row.legalNumber),
    [1, 2, 3, 4, 5, 6]
  );
});

test("wides and no-balls after five legal balls do not complete the over", () => {
  const withWide = [
    makeBall({ seq: 9, over: 7, ball: 5, runs: 1, extraType: "wide" }),
    ...buildOver({ over: 7, startSeq: 3, values: [0, 0, 0, 0, 1] }),
  ];
  const wideCurrent = deriveCurrentOver(withWide);
  assert.equal(wideCurrent.legalBalls, 5);
  assert.equal(wideCurrent.isComplete, false);

  const withNoBall = [
    makeBall({ seq: 10, over: 7, ball: 5, runs: 2, extraType: "no-ball" }),
    ...withWide.slice(0, 6),
  ];
  const noBallCurrent = deriveCurrentOver(withNoBall);
  assert.equal(noBallCurrent.legalBalls, 5);
  assert.equal(noBallCurrent.isComplete, false);
});

test("byes and leg-byes are legal deliveries and can complete an over", () => {
  const feed = [
    makeBall({ seq: 16, over: 2, ball: 6, runs: 2, extraType: "leg-bye" }),
    makeBall({ seq: 15, over: 2, ball: 5, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 14, over: 2, ball: 4, runs: 1, batsmanRuns: 1 }),
    makeBall({ seq: 13, over: 2, ball: 3, runs: 0, batsmanRuns: 0 }),
    makeBall({ seq: 12, over: 2, ball: 2, runs: 1, extraType: "bye" }),
    makeBall({ seq: 11, over: 2, ball: 1, runs: 0, batsmanRuns: 0 }),
  ];

  const current = deriveCurrentOver(feed);
  assert.equal(current.legalBalls, 6);
  assert.equal(current.overRuns, 4);
  assert.equal(current.isComplete, true);
  assert.ok(
    current.deliveries.every((row) => row.outcome.isLegal === true)
  );
  // Deliveries carrying a bye/leg-bye are legal but still flagged as extras
  const extraRows = current.deliveries.filter((row) => row.outcome.isExtra);
  assert.equal(extraRows.length, 2);
  assert.equal(extraRows[0].outcome.kind, "bye");
  assert.equal(extraRows[1].outcome.kind, "leg-bye");

  // The bye on the 6th legal ball is the over-completing delivery
  const found = findOverCompletingRow(feed, 16);
  assert.ok(found);
  assert.equal(found.row.outcome.kind, "leg-bye");
  assert.equal(found.current.overRuns, 4);
  // An illegal extra as the newest ball never completes the over
  assert.equal(findOverCompletingRow(feed, 12), null);
});

test("findOverCompletingRow returns the live-over row only for the sixth legal ball", () => {
  const fiveLegal = buildOver({ over: 1, startSeq: 1, values: [1, 0, 4, 0, 2] });
  assert.equal(findOverCompletingRow(fiveLegal, 5), null);

  const sixLegal = buildOver({
    over: 1,
    startSeq: 1,
    values: [1, 0, 4, 0, 2, 1],
  });
  const found = findOverCompletingRow(sixLegal, 6);
  assert.ok(found);
  assert.equal(found.current.over, 1);
  assert.equal(found.row.ball.seq, 6);
  assert.equal(found.row.legalNumber, 6);
  assert.equal(found.current.overRuns, 8);

  // Only the newest delivery can trigger the cue
  assert.equal(findOverCompletingRow(sixLegal, 5), null);
  assert.equal(findOverCompletingRow(sixLegal, 6) !== null, true);
  assert.equal(findOverCompletingRow(sixLegal, 99), null);
});

test("findOverCompletingRow does not fire for a wide as the newest delivery", () => {
  const fiveLegalThenWide = [
    makeBall({ seq: 6, over: 1, ball: 5, runs: 1, extraType: "wide" }),
    ...buildOver({ over: 1, startSeq: 1, values: [1, 0, 4, 0, 2] }),
  ];
  assert.equal(findOverCompletingRow(fiveLegalThenWide, 6), null);

  // A wide following a completed six-ball over is a new over at ball 1
  const completedThenWide = [
    makeBall({ seq: 7, over: 2, ball: 1, runs: 1, extraType: "wide" }),
    ...buildOver({ over: 1, startSeq: 1, values: [1, 0, 4, 0, 2, 1] }),
  ];
  assert.equal(findOverCompletingRow(completedThenWide, 7), null);
  const current = deriveCurrentOver(completedThenWide);
  assert.equal(current.over, 2);
  assert.equal(current.legalBalls, 0);
  assert.equal(current.overRuns, 1);
});

test("findOverCompletingRow handles empty feeds and missing rows", () => {
  assert.equal(findOverCompletingRow([], 1), null);
  assert.equal(findOverCompletingRow(null, 1), null);
  assert.equal(
    findOverCompletingRow(buildOver({ values: [0, 0, 0, 0, 0, 0] }), 100),
    null
  );
});

test("formatBallOutcome exposes isExtra and non-legal flags used by the tracker", () => {
  const wide = formatBallOutcome(
    makeBall({ seq: 1, over: 0, ball: 1, runs: 1, extraType: "wide" })
  );
  assert.equal(wide.kind, "wide");
  assert.equal(wide.isLegal, false);
  assert.equal(wide.isExtra, true);
  assert.equal(wide.isDot, false);

  const dot = formatBallOutcome(
    makeBall({ seq: 2, over: 0, ball: 1, runs: 0, batsmanRuns: 0 })
  );
  assert.equal(dot.kind, "dot");
  assert.equal(dot.isLegal, true);
  assert.equal(dot.isExtra, false);
  assert.equal(dot.isDot, true);
});
