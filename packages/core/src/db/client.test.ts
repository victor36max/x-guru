import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_BUSY_TIMEOUT_MS,
  openDatabase,
  resolveMigrationsFolder,
  runMigrations,
  topicPillars,
} from "./index.js";

const tempDirs: string[] = [];

function createTempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-db-client-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("SQLite WAL client setup", () => {
  it("opens DB via XGURU_DATA_DIR in WAL mode with busy_timeout=5000ms", () => {
    const dataDir = createTempDataDir();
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
    const dataDir = createTempDataDir();
    const migrationsFolder = resolveMigrationsFolder();
    const handle = openDatabase({ env: { XGURU_DATA_DIR: dataDir }, autoMigrate: false });

    try {
      expect(handle.migrate({ migrationsFolder })).toBe(migrationsFolder);
      expect(runMigrations(handle.db, { migrationsFolder })).toBe(migrationsFolder);
      expect(resolveMigrationsFolder(`  ${migrationsFolder}  `)).toBe(migrationsFolder);
      expect(handle.repos.profile.getOrCreateProfile().xApiEnabled).toBe(false);
    } finally {
      handle.close();
    }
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
    const dataDir = createTempDataDir();
    const handle = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });

    try {
      expect(() =>
        handle.transaction((tx) => {
          tx.insert(topicPillars)
            .values({ id: "p-rollback", slot: 1, label: "Temp Pillar", category: "money" })
            .run();
          throw new Error("Simulated failure");
        }),
      ).toThrow("Simulated failure");

      expect(handle.repos.profile.listTopicPillars({ activeOnly: false })).toHaveLength(0);
    } finally {
      handle.close();
    }
  });
});

describe("SQLite WAL multi-handle concurrency", () => {
  it("supports concurrent multi-handle reads and writes across separate connections", async () => {
    const dataDir = createTempDataDir();
    const writerA = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
    const writerB = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
    const reader = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });

    try {
      const targets = [writerA, writerB, writerA, writerB, writerA, writerB];
      const published = await Promise.all(
        targets.map((target, index) =>
          Promise.resolve().then(() => {
            const post = target.repos.posts.createScratchPost({
              body: `Concurrent post #${String(index)}`,
            });
            return target.repos.posts.publishPost(post.id);
          }),
        ),
      );

      const sequences = published
        .map((row) => Number(row.sequenceNumber))
        .toSorted((a, b) => a - b);
      expect(sequences).toEqual([1, 2, 3, 4, 5, 6]);
      expect(reader.repos.posts.listBatchPosts(1)).toHaveLength(6);
    } finally {
      writerA.close();
      writerB.close();
      reader.close();
    }
  });
});
