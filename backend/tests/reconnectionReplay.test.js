import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { Server } from "socket.io";
import { WebSocketServer, WebSocket } from "ws";
import {
  handleNativeWsConnection,
  handleSocketIOConnection,
} from "../sockets/replayHandler.js";
import {
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastMatchReset,
} from "../sockets/broadcast.js";

const require = createRequire(import.meta.url);
const { io: ioClient } = require("../../frontend/node_modules/socket.io-client");

function createInMemoryMatchStore(initialMatch = {}, initialBalls = []) {
  const match = {
    matchId: "demo",
    teamA: { name: "India", shortName: "IND", score: 0, wickets: 0, overs: 0 },
    teamB: { name: "Australia", shortName: "AUS", score: 0, wickets: 0, overs: 0 },
    status: "live",
    currentInnings: 1,
    currentOver: 0,
    currentBall: 0,
    lastBallSeq: 0,
    currentCycle: 1,
    ...initialMatch,
  };

  const balls = [...initialBalls];
  let findDelayMs = 0;
  let onBallFindStarted = null;

  const MatchModel = {
    findOne: async ({ matchId }) => (matchId === match.matchId ? { ...match } : null),
  };

  const BallModel = {
    find: (filter) => ({
      sort: async () => {
        if (onBallFindStarted) {
          const cb = onBallFindStarted;
          onBallFindStarted = null;
          await cb();
        }
        if (findDelayMs > 0) {
          await new Promise((r) => setTimeout(r, findDelayMs));
        }
        return balls
          .filter((b) => {
            if (b.matchId !== filter.matchId) return false;
            if (filter.cycle !== undefined && b.cycle !== filter.cycle) return false;
            if (filter.seq?.$gt !== undefined && !(b.seq > filter.seq.$gt)) return false;
            if (filter.seq?.$lte !== undefined && !(b.seq <= filter.seq.$lte)) return false;
            return true;
          })
          .sort((a, b) => a.seq - b.seq)
          .map((b) => ({ ...b }));
      },
    }),
  };

  return {
    match,
    balls,
    MatchModel,
    BallModel,
    setFindDelay: (ms) => {
      findDelayMs = ms;
    },
    setOnBallFindStarted: (cb) => {
      onBallFindStarted = cb;
    },
    addBall: (seq, extra = {}) => {
      const ball = {
        matchId: match.matchId,
        cycle: match.currentCycle,
        seq,
        innings: match.currentInnings,
        over: Math.floor((seq - 1) / 6),
        ball: ((seq - 1) % 6) + 1,
        runs: 1,
        batsmanRuns: 1,
        extras: 0,
        extraType: "none",
        isWicket: false,
        wicketType: null,
        commentary: `Ball ${seq} commentary`,
        ...extra,
      };
      balls.push(ball);
      match.lastBallSeq = seq;
      match.teamA.score += ball.runs;
      return ball;
    },
  };
}

async function startTestServer(store) {
  const httpServer = createServer();
  const io = new Server(httpServer, {
    path: "/ws",
    cors: { origin: "*" },
  });
  const wss = new WebSocketServer({ noServer: true });
  const ioUpgradeListeners = httpServer.listeners("upgrade").slice();
  httpServer.removeAllListeners("upgrade");

  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname === "/ws" && !url.searchParams.has("EIO")) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, url));
      return;
    }
    for (const listener of ioUpgradeListeners) {
      listener.call(httpServer, req, socket, head);
    }
  });

  wss.on("connection", (ws, req, url) =>
    handleNativeWsConnection(ws, req, url, {
      MatchModel: store.MatchModel,
      BallModel: store.BallModel,
      wsOpenState: WebSocket.OPEN,
    })
  );

  io.on("connection", (socket) =>
    handleSocketIOConnection(socket, {
      MatchModel: store.MatchModel,
      BallModel: store.BallModel,
    })
  );

  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const { port } = httpServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  const close = async () => {
    io.close();
    wss.close();
    await new Promise((resolve) => httpServer.close(resolve));
  };

  return { io, baseUrl, wsUrl, close };
}

function collectSocketIOEvents(socket) {
  const events = [];
  for (const name of ["match_state", "replay_start", "ball", "replay_complete", "commentary", "match_reset"]) {
    socket.on(name, (payload) => events.push({ event: name, payload }));
  }
  return events;
}

function connectNativeWs(wsUrl, matchId, since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}?matchId=${matchId}&since=${since}`);
    const messages = [];
    ws.on("message", (raw) => {
      messages.push(JSON.parse(raw.toString()));
    });
    ws.on("open", () => resolve({ ws, messages }));
    ws.on("error", reject);
  });
}

async function waitFor(predicate, timeoutMs = 2000) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

test("Socket.IO: disconnect at 10, replay 11-14, buffer live 15 during replay, and resume live 16", async () => {
  const store = createInMemoryMatchStore();
  for (let s = 1; s <= 10; s++) store.addBall(s);

  const server = await startTestServer(store);
  try {
    const client = ioClient(server.baseUrl, {
      path: "/ws",
      query: { matchId: "demo", since: 10 },
      autoConnect: true,
      reconnection: false,
    });
    const events = collectSocketIOEvents(client);
    await waitFor(() => events.some((e) => e.event === "replay_complete"));

    // Disconnect after receiving ball 10
    client.disconnect();

    // Generate balls 11-14 while disconnected (including FOUR, SIX, WICKET)
    store.addBall(11, { runs: 4, batsmanRuns: 4 });
    store.addBall(12, { runs: 6, batsmanRuns: 6 });
    store.addBall(13, { runs: 0, batsmanRuns: 0, isWicket: true, wicketType: "bowled" });
    store.addBall(14, { runs: 1, batsmanRuns: 1 });

    // While replay is in progress, ball 15 + late commentary for ball 12 arrive
    store.setOnBallFindStarted(async () => {
      const ball15 = store.addBall(15, { runs: 6, batsmanRuns: 6 });
      broadcastBall(server.io, "demo", { type: "ball", ...ball15 });
      broadcastCommentaryUpdate(server.io, "demo", {
        type: "commentary",
        matchId: "demo",
        cycle: 1,
        seq: 12,
        commentary: "Late AI commentary for ball 12",
      });
    });

    // Reconnect with since=10
    events.length = 0;
    client.io.opts.query = { matchId: "demo", since: 10 };
    client.connect();

    await waitFor(
      () =>
        events.some((e) => e.event === "ball" && e.payload.seq === 15) &&
        events.some((e) => e.event === "commentary" && e.payload.seq === 12)
    );

    const replayStartIdx = events.findIndex((e) => e.event === "replay_start");
    const replayCompleteIdx = events.findIndex((e) => e.event === "replay_complete");
    assert.ok(replayStartIdx >= 0 && replayCompleteIdx > replayStartIdx);

    const ballEvents = events.filter((e) => e.event === "ball");
    assert.deepEqual(
      ballEvents.map((e) => e.payload.seq),
      [11, 12, 13, 14, 15]
    );
    // Replayed balls 11-14 have isReplay: true; buffered live ball 15 has isReplay: false
    for (const b of ballEvents.slice(0, 4)) {
      assert.equal(b.payload.isReplay, true);
    }
    assert.equal(ballEvents[4].payload.isReplay, false);
    assert.ok(events.findIndex((e) => e.event === "ball" && e.payload.seq === 15) > replayCompleteIdx);

    // Normal live ball 16 after replay completes
    const ball16 = store.addBall(16, { runs: 2, batsmanRuns: 2 });
    broadcastBall(server.io, "demo", { type: "ball", ...ball16 });
    await waitFor(() => events.some((e) => e.event === "ball" && e.payload.seq === 16));
    assert.equal(events.find((e) => e.event === "ball" && e.payload.seq === 16).payload.isReplay, undefined);

    client.disconnect();
  } finally {
    await server.close();
  }
});

test("Socket.IO: multiple disconnect/reconnect cycles and cycle reset while disconnected", async () => {
  const store = createInMemoryMatchStore();
  for (let s = 1; s <= 10; s++) store.addBall(s);

  const server = await startTestServer(store);
  try {
    const client = ioClient(server.baseUrl, {
      path: "/ws",
      query: { matchId: "demo", since: 10 },
      reconnection: false,
    });
    const events = collectSocketIOEvents(client);
    await waitFor(() => events.some((e) => e.event === "replay_complete"));

    // Cycle 1: disconnect at 10, miss 11-12
    client.disconnect();
    store.addBall(11);
    store.addBall(12);

    events.length = 0;
    client.io.opts.query = { matchId: "demo", since: 10 };
    client.connect();
    await waitFor(() => events.some((e) => e.event === "replay_complete"));
    assert.deepEqual(
      events.filter((e) => e.event === "ball").map((e) => e.payload.seq),
      [11, 12]
    );

    // Cycle 2: disconnect at 12, match resets to cycle 2, balls 13-14 generated in cycle 2
    client.disconnect();
    store.addBall(13, { cycle: 1 }); // stale cycle ball before reset
    store.match.currentCycle = 2;
    store.match.teamA.score = 0;
    store.addBall(14, { cycle: 2 });
    store.addBall(15, { cycle: 2 });

    events.length = 0;
    client.io.opts.query = { matchId: "demo", since: 12 };
    client.connect();
    await waitFor(() => events.some((e) => e.event === "replay_complete"));

    const stateEvent = events.find((e) => e.event === "match_state");
    assert.equal(stateEvent.payload.currentCycle, 2);
    // Only cycle 2 balls (14, 15) are replayed, NOT stale cycle 1 ball 13
    assert.deepEqual(
      events.filter((e) => e.event === "ball").map((e) => e.payload.seq),
      [14, 15]
    );

    // Connected match_reset broadcast reaches client
    store.match.currentCycle = 3;
    broadcastMatchReset(server.io, "demo", {
      type: "match_reset",
      matchId: "demo",
      lastBallSeq: store.match.lastBallSeq,
      currentCycle: 3,
    });
    await waitFor(() => events.some((e) => e.event === "match_reset"));

    client.disconnect();
  } finally {
    await server.close();
  }
});

test("Native WebSocket: replay 11-14, buffer live 15, late commentary, and match_reset", async () => {
  const store = createInMemoryMatchStore();
  for (let s = 1; s <= 10; s++) store.addBall(s);
  for (let s = 11; s <= 14; s++) store.addBall(s);

  const server = await startTestServer(store);
  try {
    store.setOnBallFindStarted(async () => {
      const ball15 = store.addBall(15, { runs: 4, batsmanRuns: 4 });
      broadcastBall(server.io, "demo", { type: "ball", ...ball15 });
      broadcastCommentaryUpdate(server.io, "demo", {
        type: "commentary",
        matchId: "demo",
        cycle: 1,
        seq: 11,
        commentary: "Native WS late commentary",
      });
    });

    const { ws, messages } = await connectNativeWs(server.wsUrl, "demo", 10);

    await waitFor(
      () =>
        messages.some((m) => m.type === "ball" && m.seq === 15) &&
        messages.some((m) => m.type === "commentary" && m.seq === 11)
    );

    assert.equal(messages[0].type, "match_state");
    assert.equal(messages[1].type, "replay_start");
    const completeIdx = messages.findIndex((m) => m.type === "replay_complete");
    assert.ok(completeIdx > 1);

    const ballMsgs = messages.filter((m) => m.type === "ball");
    assert.deepEqual(
      ballMsgs.map((m) => m.seq),
      [11, 12, 13, 14, 15]
    );
    for (const b of ballMsgs.slice(0, 4)) {
      assert.equal(b.isReplay, true);
    }
    assert.equal(ballMsgs[4].isReplay, false);

    // Broadcast match_reset reaches native WS client too
    broadcastMatchReset(server.io, "demo", {
      type: "match_reset",
      matchId: "demo",
      lastBallSeq: 15,
      currentCycle: 2,
    });
    await waitFor(() => messages.some((m) => m.type === "match_reset"));

    ws.close();
  } finally {
    await server.close();
  }
});
