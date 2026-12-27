import mongoose from "mongoose";

const predictionSchema = new mongoose.Schema(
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

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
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

    predictedBucket: {
      type: String,
      enum: ["0-5", "6-10", "11+"],
      required: true,
    },

    points: {
      type: Number,
      default: 0,
    },

    isScored: {
      type: Boolean,
      default: false,
    },
    
  },
  { timestamps: true }
);

predictionSchema.index(
  { matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 },
  { unique: true }
);

const Prediction = mongoose.model("Prediction", predictionSchema);

export default Prediction;