
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";

// Submit a prediction for an over
export const submitPrediction = async (req, res) => {
  try {
    const { bucket, innings, over } = req.body;
    const { id: matchId } = req.params;

    // Validate prediction bucket
    const validBuckets = ["0-5", "6-10", "11+"];

    if (!validBuckets.includes(bucket)) {
      return res.status(400).json({
        message: "Invalid prediction bucket.",
      });
    }

    if (
      !Number.isInteger(innings) ||
      !Number.isInteger(over) ||
      innings < 1 ||
      over < 0
    ) {
      return res.status(400).json({
        message: "Invalid innings or over.",
      });
    }

    // Find the match
    const match = await Match.findOne({ matchId });

    if (!match) {
      return res.status(404).json({
        message: "Match not found.",
      });
    }

    if (match.status !== "live") {
      return res.status(400).json({
        message: "Predictions are available only during a live match.",
      });
    }

    if (innings !== match.currentInnings) {
      return res.status(400).json({
        message: "You can only predict the current innings.",
      });
    }

    const cycle = match.currentCycle || 1;

    // Determine which over is open for predictions (lock as soon as any ball, including wide/no-ball, starts the over)
    const hasOverStarted =
      match.currentBall > 0 ||
      Boolean(
        await Ball.exists({
          matchId,
          cycle,
          innings: match.currentInnings,
          over: match.currentOver,
        })
      );

    const targetOver = hasOverStarted
      ? match.currentOver + 1
      : match.currentOver;

    if (over !== targetOver) {
      return res.status(400).json({
        message: "Predictions for this over are closed.",
      });
    }

    // Save prediction scoped to the active match cycle
    const prediction = await Prediction.create({
      matchId,
      cycle,
      userId: req.user._id,
      innings,
      over,
      predictedBucket: bucket,
    });

    return res.status(201).json({
      message: "Prediction submitted successfully.",
      prediction,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already predicted for this over.",
      });
    }

    console.error("Prediction error:", error.message);

    return res.status(500).json({
      message: "Failed to submit prediction.",
    });
  }
};
