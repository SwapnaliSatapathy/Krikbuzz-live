import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import {
  startMatchSimulator,
  stopMatchSimulator,
  getSimulatorStatus,
} from "../simulator/matchSimulator.js";

// Get all matches
export const getMatches = async (req, res) => {
  try {
    const matches = await Match.find().sort({ createdAt: -1 });

    res.status(200).json(matches);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch matches." });
  }
};

// Get one match by ID
export const getMatchById = async (req, res) => {
  try {
    const match = await Match.findOne({
      matchId: req.params.id,
    });

    if (!match) {
      return res.status(404).json({ message: "Match not found." });
    }

    res.status(200).json(match);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch match." });
  }
};

// Get ball-by-ball history
export const getMatchBalls = async (req, res) => {
  try {
    let since = 0;
    if (req.query.since !== undefined && req.query.since !== "") {
      const parsed = Number(req.query.since);
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
        return res.status(400).json({ message: "Invalid since parameter." });
      }
      since = parsed;
    }

    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since },
    }).sort({ seq: 1 });

    res.status(200).json({ balls });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch ball history." });
  }
};

// Start or ensure the demo simulator is running (admin only)
export const simulateMatch = async (req, res) => {
  try {
    const matchId = req.params.id;

    // This simulator currently supports only the demo match
    if (matchId !== "demo") {
      return res.status(400).json({
        message: "Simulation is only available for the demo match.",
      });
    }

    // Verify that the match exists
    const match = await Match.findOne({ matchId });

    if (!match) {
      return res.status(404).json({
        message: "Match not found.",
      });
    }

    // Get the existing Socket.IO instance
    const io = req.app.get("io");

    if (!io) {
      return res.status(500).json({
        message: "Socket.IO is not available.",
      });
    }

    // Start only if it is not already running
    const currentStatus = getSimulatorStatus();

    if (currentStatus.running) {
      return res.status(200).json({
        message: "Simulator is already running.",
        status: currentStatus,
      });
    }

    const result = await startMatchSimulator(io);

    return res.status(200).json({
      message: result.message,
      status: getSimulatorStatus(),
    });
  } catch (error) {
    console.error("Simulation start failed:", error.message);

    return res.status(500).json({
      message: "Failed to start simulator.",
    });
  }
};

// Get simulator status (admin only)
export const getMatchSimulatorStatus = async (req, res) => {
  try {
    if (req.params.id !== "demo") {
      return res.status(400).json({
        message: "Simulator is only available for the demo match.",
      });
    }

    const match = await Match.findOne({ matchId: "demo" });

    if (!match) {
      return res.status(404).json({
        message: "Match not found.",
      });
    }

    return res.status(200).json({
      status: getSimulatorStatus(),
    });
  } catch (error) {
    console.error("Simulator status error:", error.message);

    return res.status(500).json({
      message: "Failed to get simulator status.",
    });
  }
};

// Stop simulator (admin only)
export const stopMatchSimulation = async (req, res) => {
  try {
    if (req.params.id !== "demo") {
      return res.status(400).json({
        message: "Simulator is only available for the demo match.",
      });
    }

    const match = await Match.findOne({ matchId: "demo" });

    if (!match) {
      return res.status(404).json({
        message: "Match not found.",
      });
    }

    const currentStatus = getSimulatorStatus();

    if (!currentStatus.running) {
      return res.status(200).json({
        message: "Simulator is already stopped.",
        status: currentStatus,
      });
    }

    const result = stopMatchSimulator();

    return res.status(200).json({
      message: result.message,
      status: getSimulatorStatus(),
    });
  } catch (error) {
    console.error("Simulator stop failed:", error.message);

    return res.status(500).json({
      message: "Failed to stop simulator.",
    });
  }
};