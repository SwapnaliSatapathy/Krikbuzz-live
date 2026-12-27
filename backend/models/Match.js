import mongoose from "mongoose";

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      default: "demo",
    },

    teamA: {
      name: { type: String, required: true },
      shortName: { type: String, required: true },
      score: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      overs: { type: Number, default: 0 },
    },

    teamB: {
      name: { type: String, required: true },
      shortName: { type: String, required: true },
      score: { type: Number, default: 0 },
      wickets: { type: Number, default: 0 },
      overs: { type: Number, default: 0 },
    },

    status: {
      type: String,
      enum: ["upcoming", "live", "completed"],
      default: "upcoming",
    },

    currentInnings: {
      type: Number,
      default: 1,
    },

    currentOver: {
      type: Number,
      default: 0,
    },

    currentBall: {
      type: Number,
      default: 0,
    },

    lastBallSeq: {
      type: Number,
      default: 0,
    },

    currentCycle: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

const Match = mongoose.model("Match", matchSchema);

export default Match;