import mongoose from "mongoose";

// Short-lived lease used to make sure only one backend process generates
// deliveries for a match at a time (for example during a rolling Render
// deploy or when more than one instance is running). The document _id is the
// lock key (for example "simulator:demo"), so uniqueness is guaranteed by
// MongoDB's built-in _id index without touching any existing collection.
const simulatorLockSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },

    owner: {
      type: String,
      required: true,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true, versionKey: false }
);

const SimulatorLock = mongoose.model("SimulatorLock", simulatorLockSchema);

export default SimulatorLock;
