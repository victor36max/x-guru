import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import lockfile from "proper-lockfile";

const ASYNC_LOCK_OPTIONS = {
  retries: {
    retries: 15,
    factor: 1.5,
    minTimeout: 20,
    maxTimeout: 250,
  },
  realpath: false,
} as const;

const SYNC_LOCK_OPTIONS = {
  realpath: false,
} as const;

const inProcessQueues = new Map<string, Promise<unknown>>();

function runSerializedForPath<T>(filePath: string, fn: () => Promise<T>): Promise<T> {
  const prev = inProcessQueues.get(filePath) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const settled = next.then(
    () => null,
    () => null,
  );
  inProcessQueues.set(filePath, settled);
  void settled.then(() => {
    if (inProcessQueues.get(filePath) === settled) {
      inProcessQueues.delete(filePath);
    }
    return null;
  });
  return next;
}

export function ensurePrivateFileExists(filePath: string, initialContent = "{}\n"): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  if (!existsSync(filePath)) {
    writeFileSync(filePath, initialContent, { encoding: "utf8", mode: 0o600 });
    chmodSync(filePath, 0o600);
  }
}

export function writePrivateFileAtomicSync(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  writeFileSync(tempPath, content, { encoding: "utf8", mode: 0o600 });
  chmodSync(tempPath, 0o600);
  renameSync(tempPath, filePath);
  chmodSync(filePath, 0o600);
}

export function withPrivateFileLock<T>(
  filePath: string,
  fn: () => Promise<T>,
  initialContent = "{}\n",
): Promise<T> {
  return runSerializedForPath(filePath, async () => {
    ensurePrivateFileExists(filePath, initialContent);
    const release = await lockfile.lock(filePath, ASYNC_LOCK_OPTIONS);
    try {
      return await fn();
    } finally {
      await release();
    }
  });
}

export function withPrivateFileLockSync<T>(
  filePath: string,
  fn: () => T,
  initialContent = "{}\n",
): T {
  ensurePrivateFileExists(filePath, initialContent);
  const release = lockfile.lockSync(filePath, SYNC_LOCK_OPTIONS);
  try {
    return fn();
  } finally {
    release();
  }
}
