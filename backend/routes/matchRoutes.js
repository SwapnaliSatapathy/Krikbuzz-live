
import express from "express";

import {
  getMatches,
  getMatchById,
  getMatchBalls,
  simulateMatch,
  getMatchSimulatorStatus,
  stopMatchSimulation,
} from "../controllers/matchController.js";

import {
  protect,
  adminOnly,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", getMatches);

router.get("/:id", getMatchById);

router.get("/:id/balls", getMatchBalls);

// Admin-only simulator controls
router.post("/:id/simulate", protect, adminOnly, simulateMatch);

router.get(
  "/:id/simulator-status",
  protect,
  adminOnly,
  getMatchSimulatorStatus
);

router.post(
  "/:id/stop-simulator",
  protect,
  adminOnly,
  stopMatchSimulation
);

export default router;
