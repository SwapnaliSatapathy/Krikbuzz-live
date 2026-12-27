import test from "node:test";
import assert from "node:assert/strict";
import {
  DELIVERY_DURATION_MS,
  OVER_TOAST_DURATION_MS,
  getBadgeVariant,
  getDeliveryDuration,
  getOutcomeLabel,
  getOverCompleteDelay,
  getWicketSceneMeta,
  getWicketTypeLabel,
  formatDeliveryTitle,
  formatFeedHeading,
  isBowledWicket,
  isMajorKind,
} from "../src/utils/deliveryDisplay.js";
import { formatBallOutcome } from "../src/utils/matchUtils.js";

test("delivery durations match the animation brief", () => {
  assert.ok(
    DELIVERY_DURATION_MS.four >= 900 && DELIVERY_DURATION_MS.four <= 1200,
    "FOUR should last about one second"
  );
  assert.ok(
    DELIVERY_DURATION_MS.six >= 1500 && DELIVERY_DURATION_MS.six <= 2000,
    "SIX should last 1.5-2 seconds"
  );
  assert.equal(DELIVERY_DURATION_MS.wicket, 1600);
  assert.ok(DELIVERY_DURATION_MS.dot < DELIVERY_DURATION_MS.four);
  assert.equal(getDeliveryDuration("six"), 1800);
  assert.equal(getDeliveryDuration("unknown-kind"), 950);
  assert.equal(OVER_TOAST_DURATION_MS, 2400);
  assert.ok(getOverCompleteDelay("six") > DELIVERY_DURATION_MS.six);
  assert.ok(getOverCompleteDelay("four") > DELIVERY_DURATION_MS.four);
  assert.ok(getOverCompleteDelay("wicket") > DELIVERY_DURATION_MS.wicket);
  assert.equal(getOverCompleteDelay("unknown-kind"), 1000);
});

test("isMajorKind marks only FOUR, SIX and WICKET as full-screen scenes", () => {
  assert.equal(isMajorKind("four"), true);
  assert.equal(isMajorKind("six"), true);
  assert.equal(isMajorKind("wicket"), true);
  for (const kind of ["dot", "runs", "wide", "no-ball", "bye", "leg-bye", "extra"]) {
    assert.equal(isMajorKind(kind), false, kind);
  }
});

test("getBadgeVariant maps outcome kinds to palette variants", () => {
  assert.equal(getBadgeVariant({ kind: "four" }), "four");
  assert.equal(getBadgeVariant({ kind: "six" }), "six");
  assert.equal(getBadgeVariant({ kind: "wicket" }), "wicket");
  for (const kind of ["wide", "no-ball", "bye", "leg-bye", "extra"]) {
    assert.equal(getBadgeVariant({ kind }), "extra", kind);
  }
  assert.equal(getBadgeVariant({ kind: "dot" }), "neutral");
  assert.equal(getBadgeVariant({ kind: "runs" }), "neutral");
  assert.equal(getBadgeVariant(null), "neutral");
});

test("outcome labels and headings stay readable for every delivery type", () => {
  assert.equal(getOutcomeLabel({ kind: "four", runs: 4 }), "Four");
  assert.equal(getOutcomeLabel({ kind: "six", runs: 6 }), "Six");
  assert.equal(getOutcomeLabel({ kind: "wicket", runs: 0 }), "Wicket");
  assert.equal(getOutcomeLabel({ kind: "dot", runs: 0 }), "Dot ball");
  assert.equal(getOutcomeLabel({ kind: "wide", runs: 1 }), "Wide");
  assert.equal(getOutcomeLabel({ kind: "no-ball", runs: 1 }), "No ball");
  assert.equal(getOutcomeLabel({ kind: "bye", runs: 1 }), "Bye");
  assert.equal(getOutcomeLabel({ kind: "bye", runs: 2 }), "Byes");
  assert.equal(getOutcomeLabel({ kind: "leg-bye", runs: 1 }), "Leg bye");
  assert.equal(getOutcomeLabel({ kind: "leg-bye", runs: 3 }), "Leg byes");
  assert.equal(getOutcomeLabel({ kind: "extra", runs: 1 }), "Extra");
  assert.equal(getOutcomeLabel({ kind: "runs", runs: 1 }), "1 run");
  assert.equal(getOutcomeLabel({ kind: "runs", runs: 2 }), "2 runs");
  assert.equal(getOutcomeLabel(null), "Delivery");

  assert.equal(
    formatFeedHeading("15.4", { kind: "wicket", runs: 0 }),
    "15.4 Wicket"
  );
  assert.equal(
    formatFeedHeading("15.2", { kind: "dot", runs: 0 }),
    "15.2 Dot ball"
  );
  assert.equal(
    formatDeliveryTitle("15.4", { kind: "wicket", runs: 0 }),
    "Wicket, 15.4"
  );
  assert.equal(
    formatDeliveryTitle("2.1", { kind: "six", runs: 6 }),
    "Six, 2.1"
  );
});

test("getWicketTypeLabel cleans payload text and never invents a dismissal", () => {
  assert.equal(getWicketTypeLabel({ wicketType: "bowled" }), "Bowled");
  assert.equal(
    getWicketTypeLabel({ wicketType: "caught-behind" }),
    "Caught Behind"
  );
  assert.equal(
    getWicketTypeLabel({ wicketType: "  run_out " }),
    "Run Out"
  );
  assert.equal(getWicketTypeLabel({ wicketType: "" }), null);
  assert.equal(getWicketTypeLabel({ wicketType: "   " }), null);
  assert.equal(getWicketTypeLabel({}), null);
  assert.equal(getWicketTypeLabel(null), null);
});

test("isBowledWicket is true only for an explicit bowled dismissal", () => {
  const wicketOutcome = formatBallOutcome({ runs: 0, isWicket: true });
  const runOutcome = formatBallOutcome({ runs: 1, batsmanRuns: 1 });

  assert.equal(isBowledWicket({ wicketType: "bowled" }, wicketOutcome), true);
  assert.equal(isBowledWicket({ wicketType: "  Bowled " }, wicketOutcome), true);

  for (const type of ["caught", "run-out", "run_out", "stumped", "lbw", "caught and bowled", ""]) {
    assert.equal(
      isBowledWicket({ wicketType: type }, wicketOutcome),
      false,
      `wicketType=${JSON.stringify(type)}`
    );
  }
  assert.equal(isBowledWicket({}, wicketOutcome), false);
  assert.equal(isBowledWicket({ wicketType: "bowled" }, runOutcome), false);
  assert.equal(isBowledWicket({ wicketType: "bowled" }, null), false);
});

test("getWicketSceneMeta only shows a dismissal type that exists in the payload", () => {
  assert.equal(
    getWicketSceneMeta({ wicketType: "bowled" }, "15.4"),
    "Bowled · Over 15.4"
  );
  assert.equal(
    getWicketSceneMeta({ wicketType: "caught" }, "15.4"),
    "Caught · Over 15.4"
  );
  assert.equal(getWicketSceneMeta({}, "15.4"), "Over 15.4");
  assert.equal(getWicketSceneMeta(null, "15.4"), "Over 15.4");
});
