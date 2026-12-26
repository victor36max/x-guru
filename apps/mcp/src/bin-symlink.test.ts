import { type ChildProcess, spawn } from "node:child_process";
import { symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { isDirectEntrypoint } from "./bin.js";
import { cleanupTempDir, createTempDir } from "./test-helpers.js";

const cleanups: (() => void)[] = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

function waitForListeningUrl(child: ChildProcess): Promise<string> {
  return new Promise<string>((resolveUrl, rejectUrl) => {
    const timeout = setTimeout(() => {
      rejectUrl(new Error("Timed out waiting for symlinked xguru-mcp --http"));
    }, 8000);
    let stderr = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
      const match = /xguru-mcp listening on (http:\/\/[^\s]+)/u.exec(stderr);
      if (match?.[1] !== undefined) {
        clearTimeout(timeout);
        resolveUrl(match[1]);
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      rejectUrl(new Error(`xguru-mcp exited early (${String(code)}): ${stderr}`));
    });
  });
}

function stopChildCleanly(child: ChildProcess): Promise<number | null> {
  return new Promise<number | null>((resolveExit) => {
    child.once("exit", (code) => {
      resolveExit(code);
    });
    child.kill("SIGTERM");
  });
}

function ensureChildKilled(child: ChildProcess): void {
  if (child.exitCode === null) {
    child.kill("SIGKILL");
  }
}

describe("@x-guru/mcp bin symlink resolution & live HTTP shutdown", () => {
  it("resolves symlinks via realpathSync and boots xguru-mcp --http via symlink", async () => {
    const dir = createTempDir("xguru-mcp-sym-");
    cleanups.push(() => {
      cleanupTempDir(dir);
    });
    const binSource = resolve(import.meta.dirname, "bin.ts");
    const binUrl = pathToFileURL(binSource).href;
    const linkPath = join(dir, "xguru-mcp-link.ts");
    symlinkSync(binSource, linkPath);

    expect(isDirectEntrypoint(undefined, binUrl)).toBe(false);
    expect(isDirectEntrypoint("", binUrl)).toBe(false);
    expect(isDirectEntrypoint(binSource, binUrl)).toBe(true);
    expect(isDirectEntrypoint(linkPath, binUrl)).toBe(true);
    expect(isDirectEntrypoint(join(dir, "missing.ts"), binUrl)).toBe(false);

    const child = spawn("bun", [linkPath, "--http", "--port", "0", "--data-dir", dir], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const listeningUrl = await waitForListeningUrl(child);
      expect((await fetch(listeningUrl.replace(/\/mcp$/u, "/health"))).status).toBe(200);
      expect(await stopChildCleanly(child)).toBe(0);
    } finally {
      ensureChildKilled(child);
    }
  });
});
