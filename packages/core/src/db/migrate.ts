import { existsSync } from "node:fs";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import type { Schema } from "./schema.js";

export type XguruDb = BetterSQLite3Database<Schema>;
export type XguruTransaction = Parameters<Parameters<XguruDb["transaction"]>[0]>[0];

export interface MigrateOptions {
  migrationsFolder?: string;
}

/**
 * Resolves the bundled Drizzle SQL migrations directory from either source (`src/db`)
 * or built output (`dist/db` or `dist`).
 */
export function resolveMigrationsFolder(customFolder?: string): string {
  if (customFolder !== undefined && customFolder.trim().length > 0) {
    return customFolder.trim();
  }

  const currentDir = import.meta.dirname;
  const candidates = [
    join(currentDir, "migrations"),
    join(currentDir, "db", "migrations"),
    join(currentDir, "..", "src", "db", "migrations"),
    join(currentDir, "..", "db", "migrations"),
  ];

  for (const candidate of candidates) {
    if (existsSync(join(candidate, "meta", "_journal.json"))) {
      return candidate;
    }
  }

  throw new Error(
    `Could not locate Drizzle SQLite migrations folder. Checked: ${candidates.join(", ")}`,
  );
}

/**
 * Runs a synchronous SQLite write transaction using `BEGIN IMMEDIATE` so concurrent
 * multi-process WAL writers honor `busy_timeout` instead of failing immediately with `SQLITE_BUSY`
 * when upgrading a deferred read snapshot to a write lock.
 */
export function writeTransaction<T>(db: XguruDb, fn: (tx: XguruTransaction) => T): T {
  return db.transaction(fn, { behavior: "immediate" });
}

/**
 * Applies all pending Drizzle SQL migrations cleanly and idempotently.
 */
export function runMigrations(db: XguruDb, options: MigrateOptions = {}): string {
  const migrationsFolder = resolveMigrationsFolder(options.migrationsFolder);
  migrate(db, { migrationsFolder });
  return migrationsFolder;
}
