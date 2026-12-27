import test from "node:test";
import assert from "node:assert/strict";
import { persistAndBroadcastCommentaryUpdate } from "../simulator/matchSimulator.js";
import {
  broadcastCommentaryUpdate,
  registerNativeClient,
  unregisterNativeClient,
} from "../sockets/broadcast.js";
import { generateLocalCommentary } from "../services/commentaryService.js";

function createMockModels({ currentCycle = 1, balls = [] } = {}) {
  const ballStore = new Map(
    balls.map((b) => [`${b.matchId}:${b.cycle}:${b.seq}`, { ...b }])
  );
  const updateCalls = [];

  const MatchModel = {
    findOne: ({ matchId }) => ({
      select: () => ({
        lean: async () =>
          matchId === "demo" ? { matchId, currentCycle } : null,
      }),
    }),
  };

  const BallModel = {
    updateOne: async (filter, update) => {
      updateCalls.push({ filter, update });
      const key = `${filter.matchId}:${filter.cycle}:${filter.seq}`;
      const existing = ballStore.get(key);
      if (!existing) {
        return { matchedCount: 0, modifiedCount: 0 };
      }
      ballStore.set(key, { ...existing, ...update.$set });
      return { matchedCount: 1, modifiedCount: 1 };
    },
  };

  return { MatchModel, BallModel, ballStore, updateCalls };
}

test("delayed Ball 10 Gemini commentary updates only Ball 10, leaving Ball 12 untouched", async () => {
  const { MatchModel, BallModel, ballStore, updateCalls } = createMockModels({
    currentCycle: 1,
    balls: [
      { matchId: "demo", cycle: 1, seq: 10, commentary: "FOUR! Boundary." },
      { matchId: "demo", cycle: 1, seq: 11, commentary: "Quick single taken." },
      { matchId: "demo", cycle: 1, seq: 12, commentary: "SIX! Massive hit." },
    ],
  });

  const broadcasts = [];
  const fakeIo = { id: "io" };

  const result = await persistAndBroadcastCommentaryUpdate({
    io: fakeIo,
    matchId: "demo",
    cycle: 1,
    seq: 10,
    commentary: "Cracking cover drive races to the fence!",
    MatchModel,
    BallModel,
    broadcaster: (_io, matchId, payload) => broadcasts.push({ matchId, payload }),
  });

  assert.deepEqual(result, { updated: true });
  assert.equal(updateCalls.length, 1);
  assert.deepEqual(updateCalls[0].filter, {
    matchId: "demo",
    cycle: 1,
    seq: 10,
  });
  assert.equal(
    ballStore.get("demo:1:10").commentary,
    "Cracking cover drive races to the fence!"
  );
  assert.equal(ballStore.get("demo:1:12").commentary, "SIX! Massive hit.");
  assert.deepEqual(broadcasts, [
    {
      matchId: "demo",
      payload: {
        type: "commentary",
        matchId: "demo",
        cycle: 1,
        seq: 10,
        commentary: "Cracking cover drive races to the fence!",
      },
    },
  ]);
});

test("out-of-order Gemini responses (Ball 12 then Ball 10) update their own balls", async () => {
  const { MatchModel, BallModel, ballStore } = createMockModels({
    currentCycle: 1,
    balls: [
      { matchId: "demo", cycle: 1, seq: 10, commentary: "Fallback 10" },
      { matchId: "demo", cycle: 1, seq: 12, commentary: "Fallback 12" },
    ],
  });

  const broadcasts = [];
  const broadcaster = (_io, _matchId, payload) => broadcasts.push(payload);

  await persistAndBroadcastCommentaryUpdate({
    io: {},
    matchId: "demo",
    cycle: 1,
    seq: 12,
    commentary: "AI commentary for 12",
    MatchModel,
    BallModel,
    broadcaster,
  });

  await persistAndBroadcastCommentaryUpdate({
    io: {},
    matchId: "demo",
    cycle: 1,
    seq: 10,
    commentary: "AI commentary for 10",
    MatchModel,
    BallModel,
    broadcaster,
  });

  assert.equal(ballStore.get("demo:1:10").commentary, "AI commentary for 10");
  assert.equal(ballStore.get("demo:1:12").commentary, "AI commentary for 12");
  assert.equal(broadcasts.length, 2);
  assert.equal(broadcasts[0].seq, 12);
  assert.equal(broadcasts[1].seq, 10);
});

test("delayed commentary from an older cycle cannot update or broadcast after match reset", async () => {
  const { MatchModel, BallModel, ballStore, updateCalls } = createMockModels({
    currentCycle: 2,
    balls: [
      { matchId: "demo", cycle: 1, seq: 10, commentary: "Old cycle fallback" },
      { matchId: "demo", cycle: 2, seq: 11, commentary: "New cycle fallback" },
    ],
  });

  const broadcasts = [];

  const result = await persistAndBroadcastCommentaryUpdate({
    io: {},
    matchId: "demo",
    cycle: 1,
    seq: 10,
    commentary: "Late AI commentary from cycle 1",
    MatchModel,
    BallModel,
    broadcaster: (_io, _matchId, payload) => broadcasts.push(payload),
  });

  assert.deepEqual(result, { updated: false, reason: "stale_cycle" });
  assert.equal(updateCalls.length, 0);
  assert.equal(ballStore.get("demo:1:10").commentary, "Old cycle fallback");
  assert.equal(broadcasts.length, 0);
});

test("broadcastCommentaryUpdate delivers to both Socket.IO and native WebSocket clients (including older seq)", () => {
  const socketEmits = [];
  const replayingSocket = {
    data: { isReplaying: true, pendingCommentary: [] },
    emit: (event, payload) => socketEmits.push({ target: "replaying", event, payload }),
  };
  const liveSocket = {
    data: { isReplaying: false, pendingCommentary: [] },
    emit: (event, payload) => socketEmits.push({ target: "live", event, payload }),
  };

  const fakeIo = {
    sockets: {
      adapter: {
        rooms: new Map([["match:demo", new Set(["s1", "s2"])]]),
      },
      sockets: new Map([
        ["s1", replayingSocket],
        ["s2", liveSocket],
      ]),
    },
  };

  const nativeMessages = [];
  const liveWs = {
    readyState: 1,
    send: (msg) => nativeMessages.push(JSON.parse(msg)),
  };
  const replayingWs = {
    readyState: 1,
    send: (msg) => nativeMessages.push(JSON.parse(msg)),
  };

  const liveEntry = registerNativeClient("demo", liveWs, 12);
  liveEntry.isReplaying = false;
  const replayingEntry = registerNativeClient("demo", replayingWs, 5);

  const payload = {
    type: "commentary",
    matchId: "demo",
    cycle: 1,
    seq: 10,
    commentary: "Late AI commentary for ball 10",
  };

  try {
    broadcastCommentaryUpdate(fakeIo, "demo", payload);

    assert.deepEqual(socketEmits, [
      { target: "live", event: "commentary", payload },
    ]);
    assert.deepEqual(replayingSocket.data.pendingCommentary, [payload]);

    // Native WS client with lastSentSeq=12 still receives update for seq=10
    assert.deepEqual(nativeMessages, [payload]);
    assert.deepEqual(replayingEntry.pendingCommentary, [payload]);
  } finally {
    unregisterNativeClient("demo", liveEntry);
    unregisterNativeClient("demo", replayingEntry);
  }
});

test("generateLocalCommentary provides immediate fallback commentary for deliveries", () => {
  assert.match(
    generateLocalCommentary({ isWicket: true, batsmanRuns: 0 }),
    /WICKET/i
  );
  assert.match(
    generateLocalCommentary({ isWicket: false, batsmanRuns: 4 }),
    /FOUR/i
  );
  assert.match(
    generateLocalCommentary({ isWicket: false, batsmanRuns: 6 }),
    /SIX/i
  );
  assert.match(
    generateLocalCommentary({ isWicket: false, extraType: "wide", batsmanRuns: 0 }),
    /Wide/i
  );
});
