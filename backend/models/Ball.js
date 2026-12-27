
import mongoose from "mongoose";

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
    },

    cycle: {
      type: Number,
      default: 1,
      index: true,
    },

    seq: {
      type: Number,
      required: true,
    },

    innings: {
      type: Number,
      required: true,
    },

    over: {
      type: Number,
      required: true,
    },

    ball: {
      type: Number,
      required: true,
    },

    runs: {
      type: Number,
      default: 0,
    },

    batsmanRuns: {
      type: Number,
      default: 0,
    },

    extras: {
      type: Number,
      default: 0,
    },

    extraType: {
      type: String,
      enum: ["none", "wide", "no-ball", "bye", "leg-bye"],
      default: "none",
    },

    isWicket: {
      type: Boolean,
      default: false,
    },

    wicketType: {
      type: String,
      default: null,
    },

    batsman: {
      type: String,
      default: null,
    },

    bowler: {
      type: String,
      default: null,
    },

    commentary: { type: String, default: "" },
    
  },
  { timestamps: true }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;
