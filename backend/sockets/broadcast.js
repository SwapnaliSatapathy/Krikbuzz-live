const nativeClientsByMatch = new Map();

export const registerNativeClient = (matchId, ws, since = 0) => {
  const entry = {
    ws,
    isReplaying: true,
    pendingBalls: [],
    pendingCommentary: [],
    lastSentSeq: since,
  };

  let clients = nativeClientsByMatch.get(matchId);
  if (!clients) {
    clients = new Set();
    nativeClientsByMatch.set(matchId, clients);
  }
  clients.add(entry);

  return entry;
};

export const unregisterNativeClient = (matchId, entry) => {
  if (!entry) return;
  entry.pendingBalls = [];
  entry.pendingCommentary = [];
  entry.isReplaying = false;

  const clients = nativeClientsByMatch.get(matchId);
  if (!clients) return;

  clients.delete(entry);
  if (clients.size === 0) {
    nativeClientsByMatch.delete(matchId);
  }
};

export const broadcastBall = (io, matchId, data) => {
  const room = `match:${matchId}`;
  const socketIds = io?.sockets?.adapter?.rooms?.get(room);
  const payloadSeq = Number(data?.seq);

  if (socketIds) {
    for (const socketId of socketIds) {
      const socket = io.sockets.sockets.get(socketId);

      if (!socket) continue;

      if (socket.data?.isReplaying) {
        if (!Array.isArray(socket.data.pendingBalls)) {
          socket.data.pendingBalls = [];
        }
        socket.data.pendingBalls.push(data);
      } else if (
        !Number.isFinite(payloadSeq) ||
        !Number.isFinite(Number(socket.data?.lastSentSeq)) ||
        payloadSeq > Number(socket.data.lastSentSeq)
      ) {
        if (Number.isFinite(payloadSeq)) {
          socket.data.lastSentSeq = payloadSeq;
        }
        socket.emit("ball", data);
      }
    }
  }

  const nativeClients = nativeClientsByMatch.get(matchId);
  if (!nativeClients || nativeClients.size === 0) return;

  const serialized = JSON.stringify(data);

  for (const entry of nativeClients) {
    if (!entry.ws || entry.ws.readyState !== 1) continue;

    if (entry.isReplaying) {
      entry.pendingBalls.push(data);
    } else if (!Number.isFinite(payloadSeq) || payloadSeq > entry.lastSentSeq) {
      if (Number.isFinite(payloadSeq)) {
        entry.lastSentSeq = payloadSeq;
      }
      entry.ws.send(serialized);
    }
  }
};

export const broadcastMatchReset = (io, matchId, data) => {
  const room = `match:${matchId}`;
  const socketIds = io?.sockets?.adapter?.rooms?.get(room);
  const resetSeq = Number(data?.lastBallSeq) || 0;

  if (socketIds) {
    for (const socketId of socketIds) {
      const socket = io.sockets.sockets.get(socketId);
      if (!socket) continue;

      if (socket.data?.isReplaying) {
        socket.data.pendingBalls = [];
        socket.data.pendingCommentary = [];
      }
      if (data?.currentCycle !== undefined) {
        socket.data.replayCycle = Number(data.currentCycle);
      }
      socket.data.lastSentSeq = resetSeq;
      socket.emit("match_reset", data);
    }
  }

  const nativeClients = nativeClientsByMatch.get(matchId);
  if (!nativeClients || nativeClients.size === 0) return;

  const payload = JSON.stringify({
    type: "match_reset",
    ...data,
  });

  for (const entry of nativeClients) {
    if (!entry.ws || entry.ws.readyState !== 1) continue;

    if (entry.isReplaying) {
      entry.pendingBalls = [];
      entry.pendingCommentary = [];
    }
    if (data?.currentCycle !== undefined) {
      entry.replayCycle = Number(data.currentCycle);
    }
    entry.lastSentSeq = resetSeq;
    entry.ws.send(payload);
  }
};

export const broadcastCommentaryUpdate = (io, matchId, data) => {
  const room = `match:${matchId}`;
  const socketIds = io?.sockets?.adapter?.rooms?.get(room);

  if (socketIds) {
    for (const socketId of socketIds) {
      const socket = io.sockets.sockets.get(socketId);

      if (!socket) continue;

      if (socket.data?.isReplaying) {
        if (!Array.isArray(socket.data.pendingCommentary)) {
          socket.data.pendingCommentary = [];
        }
        socket.data.pendingCommentary.push(data);
      } else {
        socket.emit("commentary", data);
      }
    }
  }

  const nativeClients = nativeClientsByMatch.get(matchId);
  if (!nativeClients || nativeClients.size === 0) return;

  const serialized = JSON.stringify(data);

  for (const entry of nativeClients) {
    if (!entry.ws || entry.ws.readyState !== 1) continue;

    if (entry.isReplaying) {
      if (!Array.isArray(entry.pendingCommentary)) {
        entry.pendingCommentary = [];
      }
      entry.pendingCommentary.push(data);
    } else {
      entry.ws.send(serialized);
    }
  }
};
