
import { io } from "socket.io-client";

export const connectToMatch = (matchId, since = 0) => {
  const socket = io("http://localhost:5000", {
    path: "/ws",
    query: {
      matchId,
      since,
    },
  });

  return socket;
};
