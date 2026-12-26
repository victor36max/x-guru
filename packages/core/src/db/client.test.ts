import { type ChildProcessByStdio, spawn } from "node:child_process";
import { join, resolve } from "node:path";
import type { Readable } from "node:stream";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_BUSY_TIMEOUT_MS,
  openDatabase,
  resolveMigrationsFolder,
  runMigrations,
  topicPillars,
} from "./index.js";
import { createTestDbHarness } from "./test-harness.js";

const harness = createTestDbHarness("xguru-db-client-");

afterEach(() => {
  harness.cleanup();
});

const CHILD_LOCK_HOLDER_SCRIPT = `
import Database from "better-sqlite3";

const [dbPath, postId, sequenceNumberRaw, holdMsRaw] = process.argv.slice(1);
const sequenceNumber = Number(sequenceNumberRaw);
const holdMs = Number(holdMsRaw);
const db = new Database(dbPath, { timeout: 5000 });
db.pragma("busy_timeout = 5000");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec("BEGIN IMMEDIATE");
db.prepare(
  "UPDATE posts SET status = 'published', sequence_number = ?, batch_number = 1, published_at = '2026-12-26T10:00:00.000Z' WHERE id = ?",
).run(sequenceNumber, postId);
process.stdout.write("LOCKED\\n");
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, holdMs);
db.exec("COMMIT");
db.close();
`;

type LockChild = ChildProcessByStdio<null, Readable, Readable>;

function waitForLockedSignal(child: LockChild, readStderr: () => string): Promise<void> {
  return new Promise<void>((resolveReady, rejectReady) => {
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
      if (stdout.includes("LOCKED")) {
        resolveReady();
      }
    });
    child.once("error", rejectReady);
    child.once("exit", (code) => {
      if (!stdout.includes("LOCKED")) {
        rejectReady(
          new Error(`Lock holder exited early (code=${String(code)}): ${readStderr().trim()}`),
        );
      }
    });
  });
}

function waitForCleanExit(child: LockChild, readStderr: () => string): Promise<number | null> {
  return new Promise<number | null>((resolveExit, rejectExit) => {
    if (child.exitCode !== null) {
      resolveExit(child.exitCode);
      return;
    }
    child.once("error", rejectExit);
    child.once("exit", (code) => {
      if (code !== 0) {
        rejectExit(new Error(`Lock holder failed (code=${String(code)}): ${readStderr().trim()}`));
        return;
      }
      resolveExit(code);
    });
  });
}

function terminateChild(child: LockChild): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise<void>((resolveStop) => {
    child.once("exit", () => {
      resolveStop();
    });
    child.kill("SIGKILL");
  });
}

async function spawnWalLockHolder(
  dbPath: string,
  postId: string,
  sequenceNumber: number,
  holdMs: number,
): Promise<{ waitForExit: () => Promise<number | null>; terminate: () => Promise<void> }> {
  const packageRoot = resolve(import.meta.dirname, "..", "..");
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      CHILD_LOCK_HOLDER_SCRIPT,
      dbPath,
      postId,
      String(sequenceNumber),
      String(holdMs),
    ],
    { cwd: packageRoot, stdio: ["ignore", "pipe", "pipe"] },
  );

  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => {
    stderr += chunk.toString("utf8");
  });

  try {
    await waitForLockedSignal(child, () => stderr);
  } catch (error) {
    await terminateChild(child);
    throw error;
  }

  return {
    waitForExit: () => waitForCleanExit(child, () => stderr),
    terminate: () => terminateChild(child),
  };
}

describe("SQLite WAL client setup", () => {
  it("opens DB via XGURU_DATA_DIR in WAL mode with busy_timeout=5000ms", () => {
    const dataDir = harness.createTempDataDir();
    const handle = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });

    try {
      expect(handle.dbPath).toBe(join(dataDir, "xguru.db"));
      expect(handle.getJournalMode()).toBe("wal");
      expect(handle.getBusyTimeout()).toBe(DEFAULT_BUSY_TIMEOUT_MS);
      expect(handle.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      handle.checkpointWal();
    } finally {
      handle.close();
      handle.close();
    }
  });

  it("supports autoMigrate=false, explicit idempotent migrations, and custom folder", () => {
    const migrationsFolder = resolveMigrationsFolder();
    const handle = harness.createTestDb({ autoMigrate: false });

    expect(handle.migrate({ migrationsFolder })).toBe(migrationsFolder);
    expect(runMigrations(handle.db, { migrationsFolder })).toBe(migrationsFolder);
    expect(resolveMigrationsFolder(`  ${migrationsFolder}  `)).toBe(migrationsFolder);
    expect(handle.repos.profile.getOrCreateProfile().xApiEnabled).toBe(false);
  });
});

describe("SQLite WAL in-memory and error handling", () => {
  it("supports in-memory SQLite and rejects nonexistent migrations folder", () => {
    const handle = openDatabase({ dbPath: ":memory:" });
    try {
      expect(handle.getJournalMode()).toBe("memory");
      expect(handle.repos.profile.getOrCreateProfile().id).toBe("default");
    } finally {
      handle.close();
    }

    expect(() =>
      openDatabase({
        dbPath: ":memory:",
        migrationsFolder: "/nonexistent/xguru-migrations-path",
      }),
    ).toThrow("Can't find meta/_journal.json");
  });

  it("rolls back atomic transactions completely when an error occurs", () => {
    const handle = harness.createTestDb();

    expect(() =>
      handle.transaction((tx) => {
        tx.insert(topicPillars)
          .values({ id: "p-rollback", slot: 1, label: "Temp Pillar", category: "money" })
          .run();
        throw new Error("Simulated failure");
      }),
    ).toThrow("Simulated failure");

    expect(handle.repos.profile.listTopicPillars({ activeOnly: false })).toHaveLength(0);
  });
});

describe("SQLite WAL multi-process write-lock contention (publishPost)", () => {
  it("waits cleanly via busy_timeout while another OS process holds a WAL write lock", async () => {
    const dataDir = harness.createTempDataDir();
    const writer = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
    const reader = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });

    try {
      const postA = writer.repos.posts.createScratchPost({ body: "Child process post" });
      const postB = writer.repos.posts.createScratchPost({ body: "Parent process post" });
      const lockHolder = await spawnWalLockHolder(writer.dbPath, postA.id, 1, 250);

      try {
        expect(reader.repos.posts.listPosts()).toHaveLength(2);

        const startedAt = Date.now();
        const publishedB = writer.repos.posts.publishPost(postB.id);
        const elapsedMs = Date.now() - startedAt;

        expect(await lockHolder.waitForExit()).toBe(0);
        expect(elapsedMs).toBeGreaterThanOrEqual(150);
        expect(publishedB.sequenceNumber).toBe(2);
        expect(reader.repos.posts.listBatchPosts(1).map((row) => row.sequenceNumber)).toEqual([
          1, 2,
        ]);
      } finally {
        await lockHolder.terminate();
      }
    } finally {
      writer.close();
      reader.close();
    }
  });
});

describe("SQLite WAL multi-process write-lock contention (handle.transaction)", () => {
  it("serializes handle.transaction via BEGIN IMMEDIATE under cross-process write contention", async () => {
    const dataDir = harness.createTempDataDir();
    const writer = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
    const reader = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });

    try {
      const post = writer.repos.posts.createScratchPost({ body: "Child lock post" });
      const lockHolder = await spawnWalLockHolder(writer.dbPath, post.id, 1, 150);

      try {
        const startedAt = Date.now();
        const priorCount = writer.transaction((tx) => {
          const existing = tx.select().from(topicPillars).all();
          tx.insert(topicPillars)
            .values({ id: "p-wal-lock", slot: 1, label: "WAL Safe", category: "arguing" })
            .run();
          return existing.length;
        });
        const elapsedMs = Date.now() - startedAt;

        expect(await lockHolder.waitForExit()).toBe(0);
        expect(elapsedMs).toBeGreaterThanOrEqual(100);
        expect(priorCount).toBe(0);
        expect(reader.repos.profile.listTopicPillars()).toHaveLength(1);
      } finally {
        await lockHolder.terminate();
      }
    } finally {
      writer.close();
      reader.close();
    }
  });
});
