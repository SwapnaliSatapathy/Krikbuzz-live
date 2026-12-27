
import { io } from "socket.io-client";
import { SOCKET_URL } from "./config/api";

export const connectToMatch = (matchId, since = 0) => {
  const socket = io(SOCKET_URL, {
    path: "/ws",
    query: {
      matchId,
      since,
    },
  });

  return socket;
};
