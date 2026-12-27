import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { afterEach, describe, expect, it } from "vitest";
import { ensurePrivateFileExists, withPrivateFileLockSync } from "./atomic-file.js";
import { loadModelsJsonFile, modifyModelsJsonFile, saveModelsJsonFile } from "./index.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-atomic-file-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("atomic-file concurrency & TOCTOU safety", () => {
  it("preserves existing file content in ensurePrivateFileExists via flag wx", () => {
    const dir = makeTempDir();
    const targetPath = join(dir, "existing.json");
    writeFileSync(targetPath, '{"preserved":true}\n', { encoding: "utf8", mode: 0o600 });
    ensurePrivateFileExists(targetPath, "{}\n");
    expect(readFileSync(targetPath, "utf8")).toBe('{"preserved":true}\n');
  });

  it("serializes concurrent saveModelsJsonFile and modifyModelsJsonFile without ELOCKED", async () => {
    const dir = makeTempDir();
    await Promise.all([
      saveModelsJsonFile(dir, {
        providers: { a: { baseUrl: "http://localhost:11434/v1", api: "openai-completions" } },
      }),
      modifyModelsJsonFile(dir, (current) => ({
        next: {
          providers: {
            ...current.providers,
            b: { baseUrl: "http://localhost:11435/v1", api: "openai-completions" },
          },
        },
        result: true,
      })),
    ]);
    expect(loadModelsJsonFile(dir).providers["b"]?.baseUrl).toBe("http://localhost:11435/v1");
  });

  it("retries contended withPrivateFileLockSync on ELOCKED until released", async () => {
    const dir = makeTempDir();
    const contendedPath = join(dir, "ai-settings.json");
    ensurePrivateFileExists(contendedPath, "{}\n");
    const lockDir = `${contendedPath}.lock`;
    mkdirSync(lockDir);
    const worker = new Worker(
      `const { rmSync } = require("node:fs");
const { workerData } = require("node:worker_threads");
setTimeout(() => rmSync(workerData, { recursive: true, force: true }), 40);`,
      { eval: true, workerData: lockDir },
    );
    try {
      expect(withPrivateFileLockSync(contendedPath, () => "lock-acquired")).toBe("lock-acquired");
    } finally {
      await worker.terminate();
    }
  });
});
