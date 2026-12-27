import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createServer } from "http";
import { Server } from "socket.io";
import { WebSocketServer, WebSocket } from "ws";
import connectDB from "./config/db.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import matchRoutes from "./routes/matchRoutes.js";
import { startMatchSimulator } from "./simulator/matchSimulator.js";
import predictionRoutes from "./routes/predictionRoutes.js";
import leaderboardRoutes from "./routes/leaderboardRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import askMatchRoutes from "./routes/askMatchRoutes.js";
import {
  handleNativeWsConnection,
  handleSocketIOConnection,
} from "./sockets/replayHandler.js";


dotenv.config();

const app = express();
const httpServer = createServer(app);

const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  })
);

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", leaderboardRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", askMatchRoutes);

const io = new Server(httpServer, {
  path: "/ws",
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

const wss = new WebSocketServer({ noServer: true });
const ioUpgradeListeners = httpServer.listeners("upgrade").slice();
httpServer.removeAllListeners("upgrade");

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(
    req.url || "/",
    `http://${req.headers.host || "localhost"}`
  );
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  if (pathname === "/ws" && !url.searchParams.has("EIO")) {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req, url);
    });
    return;
  }

  for (const listener of ioUpgradeListeners) {
    listener.call(httpServer, req, socket, head);
  }
});

wss.on("connection", (ws, req, url) =>
  handleNativeWsConnection(ws, req, url, { wsOpenState: WebSocket.OPEN })
);

app.set("io", io);

io.on("connection", (socket) => handleSocketIOConnection(socket));

// Health check endpoint
app.use("/api/health", healthRoutes);

const startServer = async () => {
  await connectDB();

  httpServer.listen(PORT, () => {
    console.log(`Krikbuzz Live backend running on port ${PORT}`);

    startMatchSimulator(io);
  });
};

startServer();
