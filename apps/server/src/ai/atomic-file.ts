import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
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

const SYNC_LOCK_MAX_RETRIES = 15;
const SYNC_LOCK_MIN_DELAY_MS = 20;
const SYNC_LOCK_MAX_DELAY_MS = 250;
const SYNC_SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

const inProcessQueues = new Map<string, Promise<unknown>>();

function isErrorWithCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function sleepSyncMs(delayMs: number): void {
  if (delayMs > 0) {
    Atomics.wait(SYNC_SLEEP_BUFFER, 0, 0, delayMs);
  }
}

function acquireSyncLockWithRetry(filePath: string): () => void {
  let delayMs = SYNC_LOCK_MIN_DELAY_MS;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return lockfile.lockSync(filePath, SYNC_LOCK_OPTIONS);
    } catch (error: unknown) {
      if (!isErrorWithCode(error, "ELOCKED") || attempt >= SYNC_LOCK_MAX_RETRIES) {
        throw error;
      }
      sleepSyncMs(delayMs);
      delayMs = Math.min(SYNC_LOCK_MAX_DELAY_MS, Math.round(delayMs * 1.5));
    }
  }
}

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
  try {
    writeFileSync(filePath, initialContent, { encoding: "utf8", mode: 0o600, flag: "wx" });
    chmodSync(filePath, 0o600);
  } catch (error: unknown) {
    if (!isErrorWithCode(error, "EEXIST")) {
      throw error;
    }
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
  const release = acquireSyncLockWithRetry(filePath);
  try {
    return fn();
  } finally {
    release();
  }
}
