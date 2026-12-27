import test from "node:test";
import assert from "node:assert/strict";
import { formatBallOutcome } from "../src/utils/matchUtils.js";

test("FOUR is awarded only when the batter scores all four runs with no extras", () => {
  const four = formatBallOutcome({ runs: 4, batsmanRuns: 4, extras: 0 });
  assert.equal(four.kind, "four");
  assert.equal(four.isFour, true);
  assert.equal(four.isBoundary, true);
  assert.equal(four.isLegal, true);
  assert.equal(four.isExtra, false);
  assert.equal(four.shortLabel, "4");

  // Runs with no extras fields at all still classify as a clean boundary
  const bareFour = formatBallOutcome({ runs: 4, extraType: "none" });
  assert.equal(bareFour.kind, "four");

  // Explicit extras without batsmanRuns is kept conservative (not a boundary)
  const ambiguousFour = formatBallOutcome({ runs: 4, extras: 0 });
  assert.equal(ambiguousFour.kind, "runs");
  assert.equal(ambiguousFour.isBoundary, false);

  // Four byes are extras, not a boundary
  const fourByes = formatBallOutcome({ runs: 4, extras: 4, extraType: "bye" });
  assert.equal(fourByes.kind, "bye");
  assert.equal(fourByes.isFour, false);
  assert.equal(fourByes.isBoundary, false);
  assert.equal(fourByes.isExtra, true);
  assert.equal(fourByes.isLegal, true);
  assert.equal(fourByes.shortLabel, "4B");

  // Boundary plus overthrows recorded as extras is not a pure four
  const fourWithExtra = formatBallOutcome({
    runs: 5,
    batsmanRuns: 4,
    extras: 1,
    extraType: "leg-bye",
  });
  assert.equal(fourWithExtra.kind, "leg-bye");
  assert.equal(fourWithExtra.isFour, false);

  // A four scored off a no-ball is a no-ball, not a boundary
  const fourOffNoBall = formatBallOutcome({
    runs: 4,
    batsmanRuns: 4,
    extraType: "no-ball",
  });
  assert.equal(fourOffNoBall.kind, "no-ball");
  assert.equal(fourOffNoBall.isFour, false);
  assert.equal(fourOffNoBall.isBoundary, false);
  assert.equal(fourOffNoBall.isLegal, false);
  assert.equal(fourOffNoBall.isExtra, true);
});

test("SIX is awarded only when the batter scores all six runs with no extras", () => {
  const six = formatBallOutcome({ runs: 6, batsmanRuns: 6, extras: 0 });
  assert.equal(six.kind, "six");
  assert.equal(six.isSix, true);
  assert.equal(six.isBoundary, true);
  assert.equal(six.isLegal, true);
  assert.equal(six.isExtra, false);
  assert.equal(six.shortLabel, "6");

  const sixOffNoBall = formatBallOutcome({
    runs: 6,
    batsmanRuns: 6,
    extras: 1,
    extraType: "no-ball",
  });
  assert.equal(sixOffNoBall.kind, "no-ball");
  assert.equal(sixOffNoBall.isSix, false);
  assert.equal(sixOffNoBall.isBoundary, false);

  // runs alone without batsmanRuns, with explicit nonzero extras, is not a six
  const sixWithByes = formatBallOutcome({ runs: 6, extras: 2, extraType: "bye" });
  assert.equal(sixWithByes.kind, "bye");
  assert.equal(sixWithByes.isSix, false);
});

test("wides and no-balls are never legal and carry gold extra labels", () => {
  const wide = formatBallOutcome({ runs: 1, extraType: "wide" });
  assert.equal(wide.kind, "wide");
  assert.equal(wide.isLegal, false);
  assert.equal(wide.isExtra, true);
  assert.equal(wide.shortLabel, "Wd");
  assert.equal(wide.isDot, false);

  const wideWithRuns = formatBallOutcome({ runs: 5, extraType: "wide" });
  assert.equal(wideWithRuns.isLegal, false);
  assert.equal(wideWithRuns.shortLabel, "5Wd");

  const noBall = formatBallOutcome({ runs: 1, extraType: "no-ball" });
  assert.equal(noBall.kind, "no-ball");
  assert.equal(noBall.isLegal, false);
  assert.equal(noBall.isExtra, true);
  assert.equal(noBall.shortLabel, "Nb");
  assert.equal(noBall.isDot, false);

  const noBallWithRuns = formatBallOutcome({ runs: 2, extraType: "no-ball" });
  assert.equal(noBallWithRuns.shortLabel, "2Nb");

  // Alias and flag forms still resolve to the same illegal extras
  assert.equal(formatBallOutcome({ runs: 1, extraType: "wd" }).kind, "wide");
  assert.equal(formatBallOutcome({ runs: 1, extraType: "nb" }).kind, "no-ball");
  assert.equal(formatBallOutcome({ runs: 1, isWide: true }).kind, "wide");
  assert.equal(formatBallOutcome({ runs: 1, isNoBall: true }).kind, "no-ball");
});

test("dots, runs and wickets map to neutral beads and WICKET", () => {
  const dot = formatBallOutcome({ runs: 0, batsmanRuns: 0 });
  assert.equal(dot.kind, "dot");
  assert.equal(dot.shortLabel, "0");
  assert.equal(dot.isDot, true);
  assert.equal(dot.isLegal, true);

  for (const runs of [1, 2, 3]) {
    const single = formatBallOutcome({ runs, batsmanRuns: runs });
    assert.equal(single.kind, "runs");
    assert.equal(single.shortLabel, String(runs));
    assert.equal(single.runs, runs);
    assert.equal(single.isBoundary, false);
    assert.equal(single.isLegal, true);
    assert.equal(single.isExtra, false);
  }

  const wicket = formatBallOutcome({ runs: 0, isWicket: true, wicketType: "bowled" });
  assert.equal(wicket.kind, "wicket");
  assert.equal(wicket.isWicket, true);
  assert.equal(wicket.shortLabel, "W");
  assert.equal(wicket.subtitle, "Bowled — batter dismissed");
  // A wicketType without any wicket flag is not treated as a dismissal
  assert.equal(formatBallOutcome({ runs: 0, wicketType: "bowled" }).isWicket, false);

  // A wicket delivery with runs off it stays a wicket, never a boundary
  const wicketWithRuns = formatBallOutcome({ runs: 4, runsOffBat: 4, isWicket: true });
  assert.equal(wicketWithRuns.kind, "wicket");
  assert.equal(wicketWithRuns.isFour, false);

  // Missing dismissal type never invents one
  const genericWicket = formatBallOutcome({ runs: 0, isWicket: true });
  assert.equal(genericWicket.kind, "wicket");
  assert.equal(genericWicket.subtitle, "Batter dismissed");
});

test("extras without a recognised type still present as gold extras", () => {
  const oddExtra = formatBallOutcome({ runs: 2, extraType: "penalty" });
  assert.equal(oddExtra.kind, "extra");
  assert.equal(oddExtra.isExtra, true);
  assert.equal(oddExtra.isLegal, true);
  assert.equal(oddExtra.shortLabel, "2PE");
});
