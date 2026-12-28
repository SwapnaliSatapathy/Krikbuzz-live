import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import "dotenv/config";

/**
 * End-to-end simulator recovery tests against real backend processes.
 *
 * These tests write to (and then drop) a dedicated disposable database. They
 * only run when SIMULATOR_TEST_MONGO_URI points at a database whose name
 * starts with "krikbuzz_sim_test_" and which differs from the application
 * database configured in MONGO_URI. Without that variable they are skipped.
 */

const TEST_MONGO_URI = process.env.SIMULATOR_TEST_MONGO_URI;
const skip = TEST_MONGO_URI
  ? false
  : "Set SIMULATOR_TEST_MONGO_URI to a disposable krikbuzz_sim_test_* database to run.";

const backendDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

let conn = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseDbName(uri) {
  const url = new URL(uri);
  return {
    host: url.host,
    dbName: url.pathname.replace(/^\//, ""),
  };
}

function assertDisposableTestDatabase(uri) {
  const target = parseDbName(uri);
  assert.match(
    target.dbName,
    /^krikbuzz_sim_test_[a-z0-9_]+$/i,
    "SIMULATOR_TEST_MONGO_URI must point at a disposable krikbuzz_sim_test_* database"
  );

  if (process.env.MONGO_URI) {
    const app = parseDbName(process.env.MONGO_URI);
    if (app.host === target.host && app.dbName === target.dbName) {
      throw new Error(
        "Refusing to run simulator integration tests against the configured application database."
      );
    }
  }
}

test.before(async () => {
  if (!TEST_MONGO_URI) return;
  assertDisposableTestDatabase(TEST_MONGO_URI);
  conn = await mongoose.createConnection(TEST_MONGO_URI).asPromise();
});

test.after(async () => {
  if (!conn) return;
  const target = parseDbName(TEST_MONGO_URI);
  assert.match(target.dbName, /^krikbuzz_sim_test_[a-z0-9_]+$/i);
  await conn.dropDatabase();
  await conn.close();
  conn = null;
});

async function resetScratchDb() {
  const db = conn.db;
  const existing = (await db.listCollections().toArray()).map((c) => c.name);
  for (const name of ["balls", "matches", "predictions", "simulatorlocks"]) {
    if (existing.includes(name)) {
      await db.collection(name).deleteMany({});
    }
  }
  // Mirror the production indexes that matter for this bug.
  await db
    .collection("balls")
    .createIndex({ matchId: 1, seq: 1 }, { unique: true });
  await db.collection("matches").createIndex({ matchId: 1 }, { unique: true });
}

function buildMatch(overrides = {}) {
  const now = new Date();
  return {
    matchId: "demo",
    teamA: { name: "India", shortName: "IND", score: 0, wickets: 0, overs: 0 },
    teamB: {
      name: "Australia",
      shortName: "AUS",
      score: 0,
      wickets: 0,
      overs: 0,
    },
    status: "live",
    currentInnings: 1,
    currentOver: 0,
    currentBall: 0,
    lastBallSeq: 0,
    currentCycle: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function buildBall(seq, overrides = {}) {
  const now = new Date();
  return {
    matchId: "demo",
    cycle: 1,
    seq,
    innings: 1,
    over: 0,
    ball: 1,
    runs: 1,
    batsmanRuns: 1,
    extras: 0,
    extraType: "none",
    isWicket: false,
    wicketType: null,
    commentary: `Seeded delivery ${seq}`,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function startBackend({ port, uri }) {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(port),
      MONGO_URI: uri,
      JWT_SECRET: "simulator-integration-test-secret",
      GEMINI_API_KEY: "simulator-integration-test-invalid-key",
      GROQ_API_KEY: "simulator-integration-test-invalid-key",
      FRONTEND_URL: "http://localhost:5173",
      CORS_ORIGINS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const proc = {
    port,
    child,
    lines: [],
    exited: false,
    exitInfo: null,
  };

  const makeLineReader = () => {
    let buffer = "";
    return (chunk) => {
      buffer += chunk.toString("utf8");
      let newlineIndex;
      while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newlineIndex).replace(/\r$/, "").trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (line) proc.lines.push(line);
      }
    };
  };

  child.stdout.on("data", makeLineReader());
  child.stderr.on("data", makeLineReader());
  child.on("exit", (code, signal) => {
    proc.exited = true;
    proc.exitInfo = { code, signal };
  });

  proc.ready = () =>
    proc.lines.some((line) =>
      line.includes(`Krikbuzz Live backend running on port ${port}`)
    );
  proc.ballSeqs = () =>
    proc.lines
      .map((line) => /^Ball (\d+):/.exec(line))
      .filter(Boolean)
      .map((match) => Number(match[1]));
  proc.errors = () =>
    proc.lines.filter((line) =>
      /E11000|duplicate key error|Simulator error/i.test(line)
    );

  return proc;
}

async function waitFor(predicate, timeoutMs, label, ...procs) {
  const startedAt = Date.now();
  while (Date.now() - startedAt <= timeoutMs) {
    if (predicate()) return;
    await sleep(50);
  }

  const logs = procs
    .filter(Boolean)
    .map(
      (proc, index) =>
        `\n--- proc ${index} (port ${proc.port}) last lines ---\n${proc.lines
          .slice(-15)
          .join("\n")}`
    )
    .join("");

  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for: ${label}${logs}`
  );
}

async function stopProcess(proc) {
  if (!proc || proc.exited) return;
  proc.child.kill("SIGKILL");
  const startedAt = Date.now();
  while (!proc.exited && Date.now() - startedAt < 5000) {
    await sleep(25);
  }
}

test(
  "startup with existing deliveries resumes after the persisted max, and a restarted backend recovers without duplicates",
  { skip },
  async () => {
    await resetScratchDb();
    const db = conn.db;

    // Reproduces the production state behind the E11000 loop: the counter is
    // stale (10518) while delivery 10519 is already stored for the match.
    await db.collection("matches").insertOne(
      buildMatch({
        lastBallSeq: 10518,
        currentCycle: 4,
        currentOver: 2,
        currentBall: 0,
        teamA: { name: "India", shortName: "IND", score: 24, wickets: 0, overs: 2 },
      })
    );
    await db.collection("balls").insertMany(
      [10515, 10516, 10517, 10518, 10519].map((seq, index) =>
        buildBall(seq, { cycle: 4, over: 1, ball: index + 1 })
      )
    );

    let first = null;
    let second = null;

    try {
      const port1 = await getFreePort();
      first = startBackend({ port: port1, uri: TEST_MONGO_URI });

      await waitFor(() => first.ready(), 20000, "first backend listening", first);
      await waitFor(
        () => first.ballSeqs().length >= 2,
        20000,
        "first backend deliveries",
        first
      );

      assert.deepEqual(
        first.ballSeqs().slice(0, 2),
        [10520, 10521],
        "deliveries continue after the persisted maximum, not the stale lastBallSeq"
      );
      assert.ok(
        first.lines.some((line) =>
          line.includes(
            "Simulator sequence resynced from persisted deliveries: lastBallSeq=10519"
          )
        ),
        "startup reconciliation is logged"
      );
      assert.deepEqual(first.errors(), [], "no duplicate-key or simulator errors");

      // Hard stop (like a Render restart/redeploy without graceful shutdown).
      await stopProcess(first);

      const afterStop = await db
        .collection("balls")
        .find({ matchId: "demo" })
        .toArray();
      const seqsAfterStop = afterStop
        .map((ball) => ball.seq)
        .sort((a, b) => a - b);
      assert.equal(
        new Set(seqsAfterStop).size,
        seqsAfterStop.length,
        "no duplicate sequence numbers were stored"
      );
      const maxAfterStop = Math.max(...seqsAfterStop);
      assert.ok(maxAfterStop >= 10521);

      const port2 = await getFreePort();
      second = startBackend({ port: port2, uri: TEST_MONGO_URI });
      await waitFor(
        () => second.ready(),
        20000,
        "second backend listening",
        second
      );

      const restartRequestedAt = Date.now();
      await waitFor(
        () => second.ballSeqs().length >= 2,
        30000,
        "deliveries after restart",
        second
      );
      const restartDelayMs = Date.now() - restartRequestedAt;
      const recoveredSeqs = second.ballSeqs().slice(0, 2);

      assert.deepEqual(
        recoveredSeqs,
        [maxAfterStop + 1, maxAfterStop + 2],
        "restarted backend continues from the persisted maximum without reusing a sequence"
      );
      assert.deepEqual(second.errors(), [], "no duplicate-key or simulator errors after restart");

      await stopProcess(second);

      const finalBalls = await db
        .collection("balls")
        .find({ matchId: "demo" })
        .toArray();
      const finalSeqs = finalBalls
        .map((ball) => ball.seq)
        .sort((a, b) => a - b);
      assert.equal(
        new Set(finalSeqs).size,
        finalSeqs.length,
        "every stored delivery has a unique sequence"
      );
      assert.equal(finalSeqs[finalSeqs.length - 1], recoveredSeqs[1]);

      const match = await db
        .collection("matches")
        .findOne({ matchId: "demo" });
      assert.equal(
        match.lastBallSeq,
        finalSeqs[finalSeqs.length - 1],
        "lastBallSeq matches the latest stored delivery after recovery"
      );
      assert.equal(match.currentCycle, 4, "cycle is preserved across restart");
      for (const seq of finalSeqs.filter((value) => value >= 10520)) {
        const ball = finalBalls.find((item) => item.seq === seq);
        assert.equal(ball.cycle, 4, `seq ${seq} keeps the current cycle`);
      }

      console.log(
        `# startup/restart: stopped at seq ${maxAfterStop}; restarted backend delivered seq ${recoveredSeqs[0]} after ${restartDelayMs} ms`
      );
    } finally {
      await stopProcess(first);
      await stopProcess(second);
    }
  }
);

test(
  "two backend processes: only one generates deliveries, the standby takes over after the leader dies, and an extra process stays in standby",
  { skip },
  async () => {
    await resetScratchDb();
    const db = conn.db;

    const [portA, portB] = await Promise.all([getFreePort(), getFreePort()]);
    const a = startBackend({ port: portA, uri: TEST_MONGO_URI });
    const b = startBackend({ port: portB, uri: TEST_MONGO_URI });
    let c = null;

    try {
      // Empty database: both instances also race to create the demo match.
      await waitFor(
        () => a.ready() && b.ready(),
        25000,
        "both backends listening",
        a,
        b
      );

      await waitFor(
        () => a.ballSeqs().length + b.ballSeqs().length >= 4,
        30000,
        "four deliveries across both processes",
        a,
        b
      );

      const leaders = [a, b].filter((proc) => proc.ballSeqs().length > 0);
      assert.equal(
        leaders.length,
        1,
        `exactly one process may simulate the match (A=${a.ballSeqs().length}, B=${b.ballSeqs().length})`
      );

      const leader = leaders[0];
      const standby = leader === a ? b : a;
      assert.equal(standby.ballSeqs().length, 0);

      const leaderCount = leader.ballSeqs().length;
      await waitFor(
        () => leader.ballSeqs().length >= leaderCount + 2,
        15000,
        "leader keeps delivering",
        leader,
        standby
      );
      assert.equal(
        standby.ballSeqs().length,
        0,
        "the standby process never generates deliveries while the leader is alive"
      );
      assert.ok(
        standby.lines.some((line) => line.includes("Simulator standby")),
        "standby process logs that it is waiting for the lease"
      );
      assert.equal(
        await db.collection("matches").countDocuments({ matchId: "demo" }),
        1,
        "both processes booting against an empty database share a single demo match"
      );

      // Simulate the leader being killed (crash, Render restart/redeploy).
      await stopProcess(leader);
      const killedAt = Date.now();

      const ballsAtKill = await db
        .collection("balls")
        .find({ matchId: "demo" })
        .toArray();
      const seqsAtKill = ballsAtKill
        .map((ball) => ball.seq)
        .sort((a1, b1) => a1 - b1);
      assert.equal(
        new Set(seqsAtKill).size,
        seqsAtKill.length,
        "no duplicates were stored while both processes were alive"
      );
      const maxAtKill = Math.max(...seqsAtKill);

      await waitFor(
        () => standby.ballSeqs().length >= 2,
        30000,
        "standby takeover deliveries",
        standby
      );
      const takeoverDelayMs = Date.now() - killedAt;
      const standbySeqs = standby.ballSeqs().slice(0, 2);

      assert.deepEqual(
        standbySeqs,
        [maxAtKill + 1, maxAtKill + 2],
        "the standby takes over exactly where the persisted state ended"
      );
      assert.ok(
        standby.lines.some((line) =>
          line.includes("acquired the match lease for demo; resuming deliveries")
        ),
        "takeover is logged"
      );
      assert.deepEqual(a.errors(), [], "process A has no duplicate-key or simulator errors");
      assert.deepEqual(b.errors(), [], "process B has no duplicate-key or simulator errors");

      // A third instance starts while the new leader is delivering: it must
      // stay in standby and never generate a competing delivery.
      const portC = await getFreePort();
      c = startBackend({ port: portC, uri: TEST_MONGO_URI });
      await waitFor(() => c.ready(), 20000, "third backend listening", c);

      const newLeaderCount = standby.ballSeqs().length;
      await waitFor(
        () => standby.ballSeqs().length >= newLeaderCount + 2,
        15000,
        "new leader keeps delivering",
        standby
      );
      await sleep(3000);
      assert.equal(
        c.ballSeqs().length,
        0,
        "the additionally started process must not generate deliveries"
      );
      assert.ok(
        c.lines.some((line) => line.includes("Simulator standby")),
        "the additionally started process logged standby"
      );
      assert.deepEqual(c.errors(), [], "process C has no duplicate-key or simulator errors");

      await stopProcess(standby);
      await stopProcess(c);

      const finalBalls = await db
        .collection("balls")
        .find({ matchId: "demo" })
        .toArray();
      const finalSeqs = finalBalls
        .map((ball) => ball.seq)
        .sort((a1, b1) => a1 - b1);
      assert.deepEqual(
        finalSeqs,
        Array.from({ length: finalSeqs.length }, (_, index) => index + 1),
        "stored sequences are contiguous, unique and monotonically increasing"
      );

      const allLoggedSeqs = [
        ...a.ballSeqs(),
        ...b.ballSeqs(),
        ...c.ballSeqs(),
      ];
      assert.equal(
        new Set(allLoggedSeqs).size,
        allLoggedSeqs.length,
        "no sequence was delivered twice across processes"
      );
      assert.equal(
        finalSeqs.length,
        allLoggedSeqs.length,
        "every stored delivery was generated exactly once"
      );

      const match = await db
        .collection("matches")
        .findOne({ matchId: "demo" });
      assert.equal(match.lastBallSeq, finalSeqs.length);

      const lock = await db
        .collection("simulatorlocks")
        .findOne({ _id: "simulator:demo" });
      if (lock) {
        assert.equal(
          typeof lock.owner,
          "string",
          "at most one lease document exists for the match"
        );
      }

      console.log(
        `# single leader verified; takeover after ${takeoverDelayMs} ms; unique contiguous seqs 1..${finalSeqs.length}`
      );
    } finally {
      await stopProcess(a);
      await stopProcess(b);
      await stopProcess(c);
    }
  }
);

test(
  "match cycle reset still works and continues the sequence from persisted deliveries",
  { skip },
  async () => {
    await resetScratchDb();
    const db = conn.db;

    // Completed match with a stale counter: the stored maximum delivery is 120
    // (cycle 2) while lastBallSeq only says 100.
    await db.collection("matches").insertOne(
      buildMatch({
        status: "completed",
        currentCycle: 2,
        lastBallSeq: 100,
        currentInnings: 2,
        currentOver: 20,
        currentBall: 0,
        teamA: { name: "India", shortName: "IND", score: 180, wickets: 5, overs: 20 },
        teamB: { name: "Australia", shortName: "AUS", score: 170, wickets: 8, overs: 20 },
      })
    );
    await db.collection("balls").insertOne(
      buildBall(120, {
        cycle: 2,
        innings: 2,
        over: 19,
        ball: 6,
        runs: 1,
        batsmanRuns: 1,
      })
    );

    let proc = null;
    try {
      const port = await getFreePort();
      proc = startBackend({ port, uri: TEST_MONGO_URI });
      await waitFor(() => proc.ready(), 20000, "backend listening", proc);
      await waitFor(
        () => proc.ballSeqs().length >= 1,
        20000,
        "first delivery after cycle reset",
        proc
      );
      await stopProcess(proc);

      assert.equal(
        proc.ballSeqs()[0],
        121,
        "the new cycle starts after persisted seq 120 instead of reusing a stale sequence"
      );
      assert.deepEqual(proc.errors(), [], "no duplicate-key or simulator errors");

      const balls = await db
        .collection("balls")
        .find({ matchId: "demo" })
        .toArray();
      const seqs = balls.map((ball) => ball.seq).sort((a1, b1) => a1 - b1);
      assert.deepEqual(seqs, [120, 121], "no gaps/duplicates were created by the stale counter");

      const newBall = balls.find((ball) => ball.seq === 121);
      assert.equal(newBall.cycle, 3, "delivery is part of the new cycle");
      assert.equal(newBall.innings, 1, "new cycle starts from innings 1");
      assert.equal(newBall.over, 0, "new cycle starts from over 0");
      assert.equal(newBall.ball, 1, "new cycle starts from ball 1");

      const match = await db
        .collection("matches")
        .findOne({ matchId: "demo" });
      assert.equal(match.currentCycle, 3, "match cycle advanced");
      assert.equal(match.status, "live", "match is live again after the cycle reset");
      assert.equal(match.currentInnings, 1);
      assert.equal(match.lastBallSeq, 121);

      console.log(`# cycle reset preserved: new cycle ${match.currentCycle}, seq ${newBall.seq}`);
    } finally {
      await stopProcess(proc);
    }
  }
);
