import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { resolveDatabasePath, type SqliteDatabase } from "../node.js";
import {
  type MigrateOptions,
  type XguruDb,
  type XguruTransaction,
  runMigrations,
  writeTransaction,
} from "./migrate.js";
import { type XguruRepositories, createRepositories } from "./repositories/index.js";
import { schema } from "./schema.js";

export const DEFAULT_BUSY_TIMEOUT_MS = 5000;

export interface OpenDatabaseOptions {
  /**
   * Explicit SQLite path (or `":memory:"`). When omitted, resolves via `XGURU_DATA_DIR`
   * defaulting to `~/.x-guru/xguru.db`.
   */
  dbPath?: string;
  /**
   * Optional environment map used when `dbPath` is omitted.
   */
  env?: Record<string, string | undefined>;
  /**
   * SQLite busy timeout in milliseconds for concurrent multi-process access (default: 5000ms).
   */
  busyTimeoutMs?: number;
  /**
   * Automatically apply pending Drizzle SQLite migrations on open (default: true).
   */
  autoMigrate?: boolean;
  /**
   * Optional custom path to the Drizzle SQL migrations folder.
   */
  migrationsFolder?: string;
}

export interface XguruDatabaseHandle {
  readonly dbPath: string;
  readonly sqlite: SqliteDatabase;
  readonly db: XguruDb;
  readonly repos: XguruRepositories;
  migrate: (options?: MigrateOptions) => string;
  transaction: <T>(fn: (tx: XguruTransaction) => T) => T;
  getJournalMode: () => string;
  getBusyTimeout: () => number;
  checkpointWal: () => void;
  close: () => void;
}

function readStringPragma(sqlite: SqliteDatabase, pragmaStatement: string): string {
  const result: unknown = sqlite.pragma(pragmaStatement, { simple: true });
  return typeof result === "string" ? result : String(result);
}

function readNumberPragma(sqlite: SqliteDatabase, pragmaStatement: string): number {
  const result: unknown = sqlite.pragma(pragmaStatement, { simple: true });
  if (typeof result === "number") {
    return result;
  }
  return Number(result);
}

/**
 * Opens the local-first X-Guru SQLite database in WAL mode with `busy_timeout = 5000ms`,
 * foreign key enforcement, Drizzle ORM schema binding, automatic migrations, and typed repositories.
 */
export function openDatabase(options: OpenDatabaseOptions = {}): XguruDatabaseHandle {
  const dbPath = options.dbPath ?? resolveDatabasePath(options.env);
  const busyTimeoutMs = options.busyTimeoutMs ?? DEFAULT_BUSY_TIMEOUT_MS;

  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const sqlite = new Database(dbPath, { timeout: busyTimeoutMs });

  try {
    sqlite.pragma(`busy_timeout = ${String(busyTimeoutMs)}`);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("synchronous = NORMAL");

    const db = drizzle(sqlite, { schema });
    const repos = createRepositories(db);

    if (options.autoMigrate !== false) {
      runMigrations(db, { migrationsFolder: options.migrationsFolder });
    }

    return {
      dbPath,
      sqlite,
      db,
      repos,
      migrate: (migrateOptions?: MigrateOptions) =>
        runMigrations(db, migrateOptions ?? { migrationsFolder: options.migrationsFolder }),
      transaction: <T>(fn: (tx: XguruTransaction) => T): T => writeTransaction(db, fn),
      getJournalMode: () => readStringPragma(sqlite, "journal_mode"),
      getBusyTimeout: () => readNumberPragma(sqlite, "busy_timeout"),
      checkpointWal: () => {
        sqlite.pragma("wal_checkpoint(PASSIVE)");
      },
      close: () => {
        if (sqlite.open) {
          sqlite.close();
        }
      },
    };
  } catch (error) {
    if (sqlite.open) {
      sqlite.close();
    }
    throw error;
  }
}
