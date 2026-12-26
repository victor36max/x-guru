import { homedir } from "node:os";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { DEFAULT_DATA_DIR_NAME, DEFAULT_DB_FILENAME } from "./index.js";

export type SqliteDatabase = Database.Database;

export function resolveDataDir(env: Record<string, string | undefined> = process.env): string {
  const configured = env["XGURU_DATA_DIR"]?.trim();
  if (configured !== undefined && configured.length > 0) {
    return configured;
  }
  return join(homedir(), DEFAULT_DATA_DIR_NAME);
}

export function resolveDatabasePath(env: Record<string, string | undefined> = process.env): string {
  return join(resolveDataDir(env), DEFAULT_DB_FILENAME);
}
