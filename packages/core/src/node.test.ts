import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { APP_NAME, APP_VERSION, DEFAULT_DATA_DIR_NAME, DEFAULT_DB_FILENAME } from "./index.js";
import { resolveDatabasePath, resolveDataDir } from "./node.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-core-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("@x-guru/core constants and paths", () => {
  it("exposes expected app identity and default SQLite constants", () => {
    expect(APP_NAME).toBe("X-Guru");
    expect(APP_VERSION).toBe("0.0.1");
    expect(DEFAULT_DATA_DIR_NAME).toBe(".x-guru");
    expect(DEFAULT_DB_FILENAME).toBe("xguru.db");
  });

  it("defaults data directory to ~/.x-guru when XGURU_DATA_DIR is unset or blank", () => {
    const expected = join(homedir(), ".x-guru");
    expect(resolveDataDir({})).toBe(expected);
    expect(resolveDataDir({ XGURU_DATA_DIR: "   " })).toBe(expected);
  });

  it("resolves XGURU_DATA_DIR and database path with whitespace trimmed", () => {
    const tempDir = createTempDir();
    expect(resolveDataDir({ XGURU_DATA_DIR: `  ${tempDir}  ` })).toBe(tempDir);
    expect(resolveDatabasePath({ XGURU_DATA_DIR: tempDir })).toBe(join(tempDir, "xguru.db"));
  });

  it("opens SQLite in WAL mode inside a temporary XGURU_DATA_DIR", () => {
    const tempDir = createTempDir();
    const dbPath = resolveDatabasePath({ XGURU_DATA_DIR: tempDir });
    const db = new Database(dbPath);
    try {
      const mode = db.pragma("journal_mode = WAL", { simple: true });
      expect(mode).toBe("wal");
    } finally {
      db.close();
    }
  });
});
