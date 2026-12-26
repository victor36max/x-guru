import { resolve } from "node:path";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { type XguruDatabaseHandle, openDatabase } from "@x-guru/core/db";
import { resolveDataDir } from "@x-guru/core/node";
import { type XApiClient, createXApiClient } from "@x-guru/core/xapi";

export interface McpRuntimeOptions {
  readonly dataDir?: string;
  readonly env?: Record<string, string | undefined>;
  readonly now?: () => Date;
  readonly fetchFn?: typeof fetch;
}

export interface McpContext {
  readonly getNow: () => Date;
  readonly getDataDir: () => string;
  readonly withDb: <T>(fn: (db: XguruDatabaseHandle) => T) => T;
  readonly withDbAsync: <T>(
    fn: (db: XguruDatabaseHandle, xapi: XApiClient) => Promise<T>,
  ) => Promise<T>;
}

function resolveEnv(runtime: McpRuntimeOptions): Record<string, string | undefined> {
  const baseEnv = runtime.env ?? process.env;
  if (runtime.dataDir === undefined || runtime.dataDir.trim().length === 0) {
    return baseEnv;
  }
  return { ...baseEnv, XGURU_DATA_DIR: runtime.dataDir.trim() };
}

export function createMcpContext(runtime: McpRuntimeOptions = {}): McpContext {
  const getNow = runtime.now ?? (() => new Date());
  const getDataDir = (): string => resolve(resolveDataDir(resolveEnv(runtime)));

  const withDb = <T>(fn: (db: XguruDatabaseHandle) => T): T => {
    const db = openDatabase({ env: resolveEnv(runtime) });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };

  const withDbAsync = async <T>(
    fn: (db: XguruDatabaseHandle, xapi: XApiClient) => Promise<T>,
  ): Promise<T> => {
    const env = resolveEnv(runtime);
    const db = openDatabase({ env });
    try {
      const xapi = createXApiClient({
        handle: db,
        env,
        fetchFn: runtime.fetchFn,
        now: getNow,
      });
      return await fn(db, xapi);
    } finally {
      db.close();
    }
  };

  return { getNow, getDataDir, withDb, withDbAsync };
}

export function jsonToolResult(data: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function errorToolResult(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify({ error: message }, null, 2),
      },
    ],
  };
}

export function runSafeTool(fn: () => unknown): CallToolResult {
  try {
    return jsonToolResult(fn());
  } catch (error) {
    return errorToolResult(error);
  }
}

export async function runSafeToolAsync(fn: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return jsonToolResult(await fn());
  } catch (error) {
    return errorToolResult(error);
  }
}
