import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import {
  registerNativeClient,
  unregisterNativeClient,
} from "./broadcast.js";

function toPlainBall(ball) {
  if (!ball) return null;
  return typeof ball.toObject === "function" ? ball.toObject() : { ...ball };
}

function buildMatchStatePayload(match) {
  return {
    type: "match_state",
    matchId: match.matchId,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    currentInnings: match.currentInnings,
    currentOver: match.currentOver,
    currentBall: match.currentBall,
    lastBallSeq: match.lastBallSeq,
    currentCycle: match.currentCycle || 1,
  };
}

function collectPendingBalls(pendingBalls, minSeq, currentCycle) {
  const seen = new Set();
  return (Array.isArray(pendingBalls) ? pendingBalls : [])
    .filter((ball) => {
      const seq = Number(ball?.seq);
      if (!Number.isFinite(seq) || seq <= minSeq || seen.has(seq)) {
        return false;
      }
      if (
        ball?.cycle !== undefined &&
        ball?.cycle !== null &&
        Number(ball.cycle) !== currentCycle
      ) {
        return false;
      }
      seen.add(seq);
      return true;
    })
    .sort((a, b) => Number(a.seq) - Number(b.seq));
}

function collectPendingCommentary(pendingCommentary, currentCycle) {
  return (Array.isArray(pendingCommentary) ? pendingCommentary : []).filter(
    (entry) => {
      if (entry?.cycle === undefined || entry?.cycle === null) {
        return true;
      }
      return Number(entry.cycle) === currentCycle;
    }
  );
}

export async function handleNativeWsConnection(
  ws,
  _req,
  url,
  { MatchModel = Match, BallModel = Ball, wsOpenState = 1 } = {}
) {
  const rawMatchId = url.searchParams.get("matchId");
  const matchId = (rawMatchId || "demo").trim() || "demo";

  let since = 0;
  const rawSinceParam = url.searchParams.get("since");
  if (rawSinceParam !== null && rawSinceParam !== "") {
    const parsedSince = Number(rawSinceParam);
    if (
      !Number.isFinite(parsedSince) ||
      !Number.isInteger(parsedSince) ||
      parsedSince < 0
    ) {
      ws.close(1008, "Invalid since parameter.");
      return;
    }
    since = parsedSince;
  }

  // Register before querying DB so any live deliveries during replay are buffered.
  const clientEntry = registerNativeClient(matchId, ws, since);

  const cleanup = () => {
    unregisterNativeClient(matchId, clientEntry);
  };
  ws.on("close", cleanup);
  ws.on("error", cleanup);

  try {
    const match = await MatchModel.findOne({ matchId });
    if (ws.readyState !== wsOpenState) {
      cleanup();
      return;
    }

    if (!match) {
      ws.close(1008, "Match not found.");
      cleanup();
      return;
    }

    const throughSeq = match.lastBallSeq || 0;
    const currentCycle = match.currentCycle || 1;
    clientEntry.replayCycle = currentCycle;

    ws.send(JSON.stringify(buildMatchStatePayload(match)));

    const missedBalls = await BallModel.find({
      matchId,
      cycle: currentCycle,
      seq: {
        $gt: since,
        $lte: throughSeq,
      },
    }).sort({ seq: 1 });

    if (ws.readyState !== wsOpenState) {
      cleanup();
      return;
    }

    if (clientEntry.replayCycle !== currentCycle) {
      clientEntry.isReplaying = false;
      return;
    }

    ws.send(
      JSON.stringify({
        type: "replay_start",
        matchId,
        since,
        throughSeq,
        currentCycle,
        count: missedBalls.length,
      })
    );

    for (const ball of missedBalls) {
      if (ws.readyState !== wsOpenState) {
        cleanup();
        return;
      }
      const payload = {
        ...toPlainBall(ball),
        type: "ball",
        isReplay: true,
      };
      if (Number.isFinite(Number(payload.seq))) {
        clientEntry.lastSentSeq = Math.max(
          clientEntry.lastSentSeq,
          Number(payload.seq)
        );
      }
      ws.send(JSON.stringify(payload));
    }

    if (ws.readyState !== wsOpenState) {
      cleanup();
      return;
    }

    ws.send(
      JSON.stringify({
        type: "replay_complete",
        matchId,
        since,
        throughSeq,
        currentCycle,
        replayedCount: missedBalls.length,
      })
    );

    const minPendingSeq = Math.max(throughSeq, clientEntry.lastSentSeq);
    const pendingBalls = collectPendingBalls(
      clientEntry.pendingBalls,
      minPendingSeq,
      currentCycle
    );

    for (const ball of pendingBalls) {
      if (ws.readyState !== wsOpenState) break;
      clientEntry.lastSentSeq = Math.max(
        clientEntry.lastSentSeq,
        Number(ball.seq)
      );
      ws.send(
        JSON.stringify({
          ...ball,
          type: "ball",
          isReplay: false,
        })
      );
    }

    const pendingCommentary = collectPendingCommentary(
      clientEntry.pendingCommentary,
      currentCycle
    );
    for (const commentaryUpdate of pendingCommentary) {
      if (ws.readyState !== wsOpenState) break;
      ws.send(JSON.stringify(commentaryUpdate));
    }

    clientEntry.isReplaying = false;
    clientEntry.pendingBalls = [];
    clientEntry.pendingCommentary = [];
  } catch (error) {
    console.error("Native WebSocket connection error:", error.message);
    cleanup();
    if (ws.readyState === wsOpenState) {
      ws.close(1011, "Internal server error.");
    }
  }
}

export async function handleSocketIOConnection(
  socket,
  { MatchModel = Match, BallModel = Ball } = {}
) {
  const cleanupSocket = () => {
    socket.data.isReplaying = false;
    socket.data.pendingBalls = [];
    socket.data.pendingCommentary = [];
  };

  socket.on("disconnect", cleanupSocket);

  try {
    const rawMatchId = socket.handshake.query.matchId;
    const matchId =
      (typeof rawMatchId === "string" ? rawMatchId : "demo").trim() || "demo";

    const parsedSince = Number(socket.handshake.query.since);
    const since =
      Number.isFinite(parsedSince) && parsedSince >= 0
        ? Math.floor(parsedSince)
        : 0;

    // Mark this client as replaying and join room BEFORE querying DB so any
    // concurrent live deliveries are buffered rather than lost.
    socket.data.isReplaying = true;
    socket.data.pendingBalls = [];
    socket.data.pendingCommentary = [];
    socket.data.lastSentSeq = since;

    await socket.join(`match:${matchId}`);
    if (!socket.connected) {
      cleanupSocket();
      return;
    }

    const match = await MatchModel.findOne({ matchId });
    if (!socket.connected) {
      cleanupSocket();
      return;
    }

    if (!match) {
      cleanupSocket();
      socket.disconnect();
      return;
    }

    const throughSeq = match.lastBallSeq || 0;
    const currentCycle = match.currentCycle || 1;
    socket.data.replayCycle = currentCycle;

    socket.emit("match_state", buildMatchStatePayload(match));

    const missedBalls = await BallModel.find({
      matchId,
      cycle: currentCycle,
      seq: {
        $gt: since,
        $lte: throughSeq,
      },
    }).sort({ seq: 1 });

    if (!socket.connected) {
      cleanupSocket();
      return;
    }

    if (socket.data.replayCycle !== currentCycle) {
      socket.data.isReplaying = false;
      return;
    }

    socket.emit("replay_start", {
      type: "replay_start",
      matchId,
      since,
      throughSeq,
      currentCycle,
      count: missedBalls.length,
    });

    for (const ball of missedBalls) {
      if (!socket.connected) {
        cleanupSocket();
        return;
      }
      const payload = {
        ...toPlainBall(ball),
        type: "ball",
        isReplay: true,
      };
      if (Number.isFinite(Number(payload.seq))) {
        socket.data.lastSentSeq = Math.max(
          socket.data.lastSentSeq,
          Number(payload.seq)
        );
      }
      socket.emit("ball", payload);
    }

    if (!socket.connected) {
      cleanupSocket();
      return;
    }

    socket.emit("replay_complete", {
      type: "replay_complete",
      matchId,
      since,
      throughSeq,
      currentCycle,
      replayedCount: missedBalls.length,
    });

    const minPendingSeq = Math.max(throughSeq, socket.data.lastSentSeq);
    const pendingBalls = collectPendingBalls(
      socket.data.pendingBalls,
      minPendingSeq,
      currentCycle
    );

    for (const ball of pendingBalls) {
      if (!socket.connected) break;
      socket.data.lastSentSeq = Math.max(
        socket.data.lastSentSeq,
        Number(ball.seq)
      );
      socket.emit("ball", {
        ...ball,
        type: "ball",
        isReplay: false,
      });
    }

    const pendingCommentary = collectPendingCommentary(
      socket.data.pendingCommentary,
      currentCycle
    );
    for (const commentaryUpdate of pendingCommentary) {
      if (!socket.connected) break;
      socket.emit("commentary", commentaryUpdate);
    }

    socket.data.isReplaying = false;
    socket.data.pendingBalls = [];
    socket.data.pendingCommentary = [];
  } catch (error) {
    console.error("Socket connection error:", error.message);
    cleanupSocket();
    socket.disconnect();
  }
}
