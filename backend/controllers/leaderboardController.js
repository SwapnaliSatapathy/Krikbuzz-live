
import Match from "../models/Match.js";
import Prediction from "../models/Prediction.js";

export const getLeaderboard = async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const match = await Match.findOne({ matchId }).select("currentCycle").lean();
    const cycleFilter = match ? { matchId, cycle: match.currentCycle || 1 } : { matchId };

    const leaderboard = await Prediction.aggregate([
      { $match: cycleFilter },

      {
        $group: {
          _id: "$userId",
          totalPoints: { $sum: "$points" },
          predictionsMade: { $sum: 1 },
        },
      },

      { $sort: { totalPoints: -1 } },

      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },

      { $unwind: "$user" },

      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          totalPoints: 1,
          predictionsMade: 1,
        },
      },
    ]);

    res.status(200).json({ leaderboard });
  } catch (error) {
    console.error("Leaderboard error:", error.message);
    res.status(500).json({ message: "Failed to fetch leaderboard." });
  }
};
