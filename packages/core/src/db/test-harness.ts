import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type OpenDatabaseOptions, type XguruDatabaseHandle, openDatabase } from "./index.js";

export function createTestDbHarness(prefix: string) {
  const handles: XguruDatabaseHandle[] = [];
  const tempDirs: string[] = [];

  const createTempDataDir = (): string => {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  };

  const createTestDb = (options: OpenDatabaseOptions = {}): XguruDatabaseHandle => {
    const dir = createTempDataDir();
    const handle = openDatabase({ env: { XGURU_DATA_DIR: dir }, ...options });
    handles.push(handle);
    return handle;
  };

  const cleanup = (): void => {
    for (const handle of handles.splice(0)) {
      handle.close();
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  return { createTempDataDir, createTestDb, cleanup };
}
