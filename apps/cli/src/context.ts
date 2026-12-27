import { existsSync, readFileSync } from "node:fs";
import { type XguruDatabaseHandle, openDatabase } from "@x-guru/core/db";
import { type XApiClient, createXApiClient } from "@x-guru/core/xapi";
import type { Command } from "commander";

export interface CliRuntimeOptions {
  readonly dataDir?: string;
  readonly env?: Record<string, string | undefined>;
  readonly now?: () => Date;
  readonly stdout?: (chunk: string) => void;
  readonly stderr?: (chunk: string) => void;
  readonly fetchFn?: typeof fetch;
}

export interface CliContext {
  readonly getNow: () => Date;
  readonly getEnv: (cmd: Command) => Record<string, string | undefined>;
  readonly isJson: (cmd: Command) => boolean;
  readonly withDb: <T>(cmd: Command, fn: (db: XguruDatabaseHandle) => T) => T;
  readonly withDbAsync: <T>(
    cmd: Command,
    fn: (db: XguruDatabaseHandle, xapi: XApiClient) => Promise<T>,
  ) => Promise<T>;
  readonly emit: (cmd: Command, data: unknown, humanText: string) => void;
}

function defaultNow(): Date {
  return new Date();
}

function writeStdout(chunk: string): void {
  process.stdout.write(chunk);
}

export function resolveRootOption(cmd: Command, key: string): unknown {
  let current: Command | null = cmd;
  while (current !== null) {
    const opts = current.opts<Record<string, unknown>>();
    if (opts[key] !== undefined) {
      return opts[key];
    }
    current = current.parent;
  }
  return undefined;
}

export function resolveDataDirOverride(
  cmd: Command,
  runtime: CliRuntimeOptions,
): Record<string, string | undefined> {
  const fromFlag = resolveRootOption(cmd, "dataDir");
  const dataDir =
    typeof fromFlag === "string" && fromFlag.trim().length > 0 ? fromFlag.trim() : runtime.dataDir;
  const baseEnv = runtime.env ?? process.env;
  if (dataDir === undefined) {
    return baseEnv;
  }
  return { ...baseEnv, XGURU_DATA_DIR: dataDir };
}

export function readFileOrInlineText(input: string | undefined, filePath?: string): string {
  if (filePath !== undefined && filePath.trim().length > 0) {
    return readFileSync(filePath, "utf8");
  }
  const text = input ?? "";
  const trimmed = text.trim();
  if (trimmed.length > 0 && !trimmed.includes("\n") && existsSync(trimmed)) {
    return readFileSync(trimmed, "utf8");
  }
  return text;
}

export function parseOptionalNumber(raw: string | undefined, label: string): number | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${label} must be a finite number (received "${raw}").`);
  }
  return parsed;
}

export function parseCsvValues(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim().length === 0) {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function parseEnumValue<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  label: string,
): T | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  for (const item of allowed) {
    if (item === raw) {
      return item;
    }
  }
  throw new Error(`Invalid ${label} "${raw}". Allowed: ${allowed.join(", ")}`);
}

export function collectOptionValues(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function isJsonCommand(cmd: Command): boolean {
  return resolveRootOption(cmd, "json") === true;
}

export function createCliContext(runtime: CliRuntimeOptions = {}): CliContext {
  const getNow = runtime.now ?? defaultNow;
  const writeOut = runtime.stdout ?? writeStdout;

  const withDb = <T>(cmd: Command, fn: (db: XguruDatabaseHandle) => T): T => {
    const db = openDatabase({ env: resolveDataDirOverride(cmd, runtime) });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };

  const withDbAsync = async <T>(
    cmd: Command,
    fn: (db: XguruDatabaseHandle, xapi: XApiClient) => Promise<T>,
  ): Promise<T> => {
    const env = resolveDataDirOverride(cmd, runtime);
    const db = openDatabase({ env });
    try {
      const xapi = createXApiClient({ handle: db, env, fetchFn: runtime.fetchFn, now: getNow });
      return await fn(db, xapi);
    } finally {
      db.close();
    }
  };

  const emit = (cmd: Command, data: unknown, humanText: string): void => {
    if (isJsonCommand(cmd)) {
      writeOut(`${JSON.stringify(data, null, 2)}\n`);
      return;
    }
    writeOut(humanText.endsWith("\n") ? humanText : `${humanText}\n`);
  };

  return {
    getNow,
    getEnv: (cmd) => resolveDataDirOverride(cmd, runtime),
    isJson: isJsonCommand,
    withDb,
    withDbAsync,
    emit,
  };
}
