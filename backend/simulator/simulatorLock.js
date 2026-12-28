import SimulatorLock from "../models/SimulatorLock.js";

// The lease is renewed on every simulator tick (every 2.5s). It only expires
// when the owning process stops renewing, so a crashed or redeployed instance
// hand-overs to a standby instance within a few seconds.
export const SIMULATOR_LEASE_TTL_MS = 10000;

export const getSimulatorLockId = (matchId = "demo") => `simulator:${matchId}`;

export const isDuplicateKeyError = (error) => {
  const codes = [error?.code, error?.cause?.code];
  return codes.includes(11000) || codes.includes(11001);
};

/**
 * Acquire or renew the simulator lease for a match.
 *
 * The update is a single atomic findOneAndUpdate:
 * - no lease document yet -> upsert creates one for this owner;
 * - lease exists and belongs to this owner -> extended;
 * - lease exists, belongs to someone else, and is expired -> taken over;
 * - lease exists, belongs to someone else, and is still live -> the upsert
 *   hits the _id unique index (E11000), which simply means "not acquired".
 */
export const acquireSimulatorLease = async ({
  matchId = "demo",
  owner,
  now = new Date(),
  ttlMs = SIMULATOR_LEASE_TTL_MS,
  LockModel = SimulatorLock,
}) => {
  if (!owner) return false;

  const lockId = getSimulatorLockId(matchId);
  const expiresAt = new Date(now.getTime() + ttlMs);

  try {
    const lock = await LockModel.findOneAndUpdate(
      {
        _id: lockId,
        $or: [{ owner }, { expiresAt: { $lte: now } }],
      },
      { $set: { owner, expiresAt } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return Boolean(lock && lock.owner === owner);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return false;
    }
    throw error;
  }
};

/**
 * Release the lease if (and only if) it is still owned by `owner`.
 */
export const releaseSimulatorLease = async ({
  matchId = "demo",
  owner,
  LockModel = SimulatorLock,
}) => {
  if (!owner) return false;

  const result = await LockModel.deleteOne({
    _id: getSimulatorLockId(matchId),
    owner,
  });

  return Boolean(result?.deletedCount);
};
