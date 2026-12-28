import test from "node:test";
import assert from "node:assert/strict";
import {
  SIMULATOR_LEASE_TTL_MS,
  acquireSimulatorLease,
  getSimulatorLockId,
  isDuplicateKeyError,
  releaseSimulatorLease,
} from "../simulator/simulatorLock.js";
import {
  computeNextSequence,
  getLatestPersistedSeq,
  insertBallSafely,
} from "../simulator/matchSimulator.js";

const at = (ms) => new Date(1_800_000_000_000 + ms);

// In-memory stand-in for the SimulatorLock model with the same atomic
// semantics as the real findOneAndUpdate + upsert against MongoDB.
function createFakeLockModel() {
  const docs = new Map();

  return {
    docs,
    async findOneAndUpdate(filter, update) {
      const id = filter._id;
      const ownerClause = filter.$or.find((clause) => "owner" in clause);
      const expiryClause = filter.$or.find((clause) => "expiresAt" in clause);
      const now = expiryClause.expiresAt.$lte;
      const existing = docs.get(id);

      if (!existing) {
        const created = { _id: id, ...update.$set };
        docs.set(id, created);
        return { ...created };
      }

      const sameOwner = existing.owner === ownerClause.owner;
      const expired = existing.expiresAt.getTime() <= now.getTime();

      if (!sameOwner && !expired) {
        // Live lease held by someone else: the upsert collides on _id.
        const error = new Error(
          "E11000 duplicate key error collection: test.simulatorlocks index: _id_ dup key"
        );
        error.code = 11000;
        throw error;
      }

      const updated = { ...existing, ...update.$set };
      docs.set(id, updated);
      return { ...updated };
    },

    async deleteOne(filter) {
      const existing = docs.get(filter._id);
      if (existing && existing.owner === filter.owner) {
        docs.delete(filter._id);
        return { deletedCount: 1 };
      }
      return { deletedCount: 0 };
    },
  };
}

test("isDuplicateKeyError recognises Mongo/Mongoose duplicate key errors only", () => {
  assert.equal(isDuplicateKeyError({ code: 11000 }), true);
  assert.equal(isDuplicateKeyError({ cause: { code: 11000 } }), true);
  assert.equal(isDuplicateKeyError({ code: 11001 }), true);
  assert.equal(isDuplicateKeyError({ code: 121 }), false);
  assert.equal(isDuplicateKeyError(new Error("network timeout")), false);
  assert.equal(isDuplicateKeyError(null), false);
});

test("computeNextSequence is always above both the counter and persisted max", () => {
  assert.equal(computeNextSequence(0, 0), 1);
  assert.equal(computeNextSequence(10518, 10519), 10520);
  assert.equal(computeNextSequence(10520, 10519), 10521);
  assert.equal(computeNextSequence(undefined, 7), 8);
  assert.equal(computeNextSequence(7, null), 8);
});

test("lease: one owner holds the match, renews it, and another owner can only take over after expiry", async () => {
  const LockModel = createFakeLockModel();
  const lockId = getSimulatorLockId("demo");

  const first = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-a",
    now: at(0),
    LockModel,
  });
  assert.equal(first, true);
  assert.equal(LockModel.docs.size, 1);
  assert.equal(LockModel.docs.get(lockId).owner, "instance-a");
  assert.equal(
    LockModel.docs.get(lockId).expiresAt.getTime(),
    at(0).getTime() + SIMULATOR_LEASE_TTL_MS
  );

  // A second process cannot acquire while the lease is live.
  const second = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-b",
    now: at(1000),
    LockModel,
  });
  assert.equal(second, false);
  assert.equal(LockModel.docs.get(lockId).owner, "instance-a");
  assert.equal(LockModel.docs.size, 1);

  // The owner renews on its next tick.
  const renewed = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-a",
    now: at(5000),
    LockModel,
  });
  assert.equal(renewed, true);
  assert.equal(
    LockModel.docs.get(lockId).expiresAt.getTime(),
    at(5000).getTime() + SIMULATOR_LEASE_TTL_MS
  );

  // Still blocked just before the renewed expiry.
  const tooEarly = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-b",
    now: at(5000 + SIMULATOR_LEASE_TTL_MS - 1),
    LockModel,
  });
  assert.equal(tooEarly, false);

  // Once the owner stops renewing (crash/redeploy), the lease expires and the
  // standby process takes over on the expiry tick.
  const takeover = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-b",
    now: at(5000 + SIMULATOR_LEASE_TTL_MS),
    LockModel,
  });
  assert.equal(takeover, true);
  assert.equal(LockModel.docs.get(lockId).owner, "instance-b");
  assert.equal(LockModel.docs.size, 1);
});

test("lease: release only removes the caller's own lease and allows an immediate re-acquire", async () => {
  const LockModel = createFakeLockModel();

  await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-a",
    now: at(0),
    LockModel,
  });

  // A different owner cannot release someone else's lease.
  const foreignRelease = await releaseSimulatorLease({
    matchId: "demo",
    owner: "instance-b",
    LockModel,
  });
  assert.equal(foreignRelease, false);
  assert.equal(LockModel.docs.size, 1);

  const ownRelease = await releaseSimulatorLease({
    matchId: "demo",
    owner: "instance-a",
    LockModel,
  });
  assert.equal(ownRelease, true);
  assert.equal(LockModel.docs.size, 0);

  // Freed lease can be acquired immediately without waiting for the TTL.
  const reacquired = await acquireSimulatorLease({
    matchId: "demo",
    owner: "instance-b",
    now: at(10),
    LockModel,
  });
  assert.equal(reacquired, true);
  assert.equal(LockModel.docs.values().next().value.owner, "instance-b");
});

test("lease: unexpected database errors are rethrown, not treated as 'not acquired'", async () => {
  const LockModel = {
    async findOneAndUpdate() {
      throw new Error("MongoNetworkError: connection reset");
    },
  };

  await assert.rejects(
    acquireSimulatorLease({
      matchId: "demo",
      owner: "instance-a",
      now: at(0),
      LockModel,
    }),
    /MongoNetworkError/
  );
});

test("getLatestPersistedSeq reads the highest stored seq for the match via the seq index", async () => {
  const calls = {};
  const BallModel = {
    findOne(filter) {
      calls.filter = filter;
      return {
        sort(spec) {
          calls.sort = spec;
          return this;
        },
        select(projection) {
          calls.select = projection;
          return this;
        },
        async lean() {
          calls.lean = true;
          return { seq: 10519 };
        },
      };
    },
  };

  const seq = await getLatestPersistedSeq("demo", BallModel);
  assert.equal(seq, 10519);
  assert.deepEqual(calls.filter, { matchId: "demo" });
  assert.deepEqual(calls.sort, { seq: -1 });
  assert.equal(calls.select, "seq");
  assert.equal(calls.lean, true);

  const emptyModel = {
    findOne: () => ({
      sort() {
        return this;
      },
      select() {
        return this;
      },
      async lean() {
        return null;
      },
    }),
  };
  assert.equal(await getLatestPersistedSeq("demo", emptyModel), 0);
});

function createInsertFakes({ persistedSeqs = [], createError = null } = {}) {
  const state = {
    created: [],
    createAttempts: 0,
    matchUpdates: [],
    findSorts: [],
  };
  const sorted = [...persistedSeqs].sort((a, b) => a - b);

  const BallModel = {
    async create(doc) {
      state.createAttempts += 1;
      state.created.push(doc);
      if (createError) throw createError;
      sorted.push(doc.seq);
      return doc;
    },
    findOne(filter) {
      state.findFilter = filter;
      return {
        sort(spec) {
          state.findSorts.push(spec);
          return this;
        },
        select() {
          return this;
        },
        async lean() {
          const max = sorted.length ? sorted[sorted.length - 1] : null;
          return max === null ? null : { seq: max };
        },
      };
    },
  };

  const MatchModel = {
    async updateOne(filter, update) {
      state.matchUpdates.push({ filter, update });
      return { acknowledged: true };
    },
  };

  return { BallModel, MatchModel, state };
}

test("insertBallSafely inserts a fresh delivery once", async () => {
  const { BallModel, MatchModel, state } = createInsertFakes({
    persistedSeqs: [10518, 10519],
  });

  const result = await insertBallSafely({
    ball: { matchId: "demo", seq: 10520, runs: 1 },
    BallModel,
    MatchModel,
  });

  assert.deepEqual(result, { inserted: true, seq: 10520 });
  assert.equal(state.createAttempts, 1);
  assert.equal(state.matchUpdates.length, 0);
});

test("insertBallSafely on duplicate key never retries the same sequence and raises lastBallSeq with $max", async () => {
  const duplicate = Object.assign(
    new Error(
      'E11000 duplicate key error collection: test.balls index: matchId_1_seq_1 dup key: { matchId: "demo", seq: 10519 }'
    ),
    { code: 11000 }
  );
  const { BallModel, MatchModel, state } = createInsertFakes({
    persistedSeqs: [10518, 10519],
    createError: duplicate,
  });

  const result = await insertBallSafely({
    ball: { matchId: "demo", seq: 10519, runs: 4 },
    BallModel,
    MatchModel,
  });

  assert.deepEqual(result, { inserted: false, seq: 10519, resyncedSeq: 10519 });
  // A single attempt: the same sequence is not retried.
  assert.equal(state.createAttempts, 1);
  // lastBallSeq is raised (never lowered) to at least what is already stored.
  assert.deepEqual(state.matchUpdates, [
    { filter: { matchId: "demo" }, update: { $max: { lastBallSeq: 10519 } } },
  ]);

  // The next tick derives 10520 from the resynced state.
  assert.equal(computeNextSequence(10519, 10519), 10520);
});

test("insertBallSafely recognises wrapped duplicate-key errors and resyncs to the attempted seq if needed", async () => {
  const wrapped = Object.assign(new Error("write failed"), {
    cause: { code: 11000 },
  });
  const { BallModel, MatchModel, state } = createInsertFakes({
    persistedSeqs: [200],
    createError: wrapped,
  });

  const result = await insertBallSafely({
    ball: { matchId: "demo", seq: 201, runs: 0 },
    BallModel,
    MatchModel,
  });

  assert.deepEqual(result, { inserted: false, seq: 201, resyncedSeq: 201 });
  assert.equal(state.createAttempts, 1);
  assert.deepEqual(state.matchUpdates[0].update, { $max: { lastBallSeq: 201 } });
});

test("insertBallSafely rethrows non-duplicate errors instead of hiding them", async () => {
  const networkError = new Error("MongoNetworkError: connection reset");
  const { BallModel, MatchModel, state } = createInsertFakes({
    persistedSeqs: [1],
    createError: networkError,
  });

  await assert.rejects(
    insertBallSafely({
      ball: { matchId: "demo", seq: 2, runs: 1 },
      BallModel,
      MatchModel,
    }),
    /MongoNetworkError/
  );
  assert.equal(state.createAttempts, 1);
  assert.equal(state.matchUpdates.length, 0);
});
