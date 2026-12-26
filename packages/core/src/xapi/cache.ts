import type { SqliteDatabase } from "../node.js";

export interface CachedXApiEntry<T> {
  readonly cacheKey: string;
  readonly endpoint: string;
  readonly payload: T;
  readonly statusCode: number;
  readonly fetchedAt: string;
  readonly expiresAt: string;
}

export interface XApiCacheStats {
  readonly totalEntries: number;
  readonly freshEntries: number;
  readonly expiredEntries: number;
}

export interface XApiResponseCache {
  get<T>(cacheKey: string, nowIso?: string): CachedXApiEntry<T> | null;
  hasFresh(cacheKey: string, nowIso?: string): boolean;
  set(
    cacheKey: string,
    endpoint: string,
    payload: unknown,
    statusCode: number,
    ttlSeconds: number,
    nowIso?: string,
  ): void;
  purgeExpired(nowIso?: string): number;
  clear(): number;
  stats(nowIso?: string): XApiCacheStats;
}

interface CacheRow {
  readonly cache_key: string;
  readonly endpoint: string;
  readonly payload_json: string;
  readonly status_code: number;
  readonly fetched_at: string;
  readonly expires_at: string;
}

interface CountRow {
  readonly total: number;
}

const CREATE_CACHE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS x_api_response_cache (
  cache_key TEXT PRIMARY KEY NOT NULL,
  endpoint TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS x_api_response_cache_expires_idx
  ON x_api_response_cache (expires_at);
`;

function computeExpiresAtIso(nowIso: string, ttlSeconds: number): string {
  const baseMs = Date.parse(nowIso);
  const safeBaseMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(safeBaseMs + Math.max(1, ttlSeconds) * 1000).toISOString();
}

function prepareStatements(sqlite: SqliteDatabase) {
  return {
    selectFresh: sqlite.prepare<[string, string], CacheRow>(
      `SELECT cache_key, endpoint, payload_json, status_code, fetched_at, expires_at
       FROM x_api_response_cache
       WHERE cache_key = ? AND expires_at > ?`,
    ),
    upsert: sqlite.prepare<[string, string, string, number, string, string]>(
      `INSERT INTO x_api_response_cache (cache_key, endpoint, payload_json, status_code, fetched_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(cache_key) DO UPDATE SET
         endpoint = excluded.endpoint,
         payload_json = excluded.payload_json,
         status_code = excluded.status_code,
         fetched_at = excluded.fetched_at,
         expires_at = excluded.expires_at`,
    ),
    purgeExpired: sqlite.prepare<[string]>(
      "DELETE FROM x_api_response_cache WHERE expires_at <= ?",
    ),
    clearAll: sqlite.prepare("DELETE FROM x_api_response_cache"),
    totalCount: sqlite.prepare<[], CountRow>("SELECT count(*) AS total FROM x_api_response_cache"),
    freshCount: sqlite.prepare<[string], CountRow>(
      "SELECT count(*) AS total FROM x_api_response_cache WHERE expires_at > ?",
    ),
  };
}

export function createXApiCache(sqlite: SqliteDatabase): XApiResponseCache {
  sqlite.exec(CREATE_CACHE_TABLE_SQL);
  const stmts = prepareStatements(sqlite);

  return {
    get<T>(cacheKey: string, nowIso: string = new Date().toISOString()): CachedXApiEntry<T> | null {
      const row = stmts.selectFresh.get(cacheKey, nowIso);
      if (row === undefined) {
        return null;
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON payload serialized by set() for this cacheKey
      const payload = JSON.parse(row.payload_json) as T;
      return {
        cacheKey: row.cache_key,
        endpoint: row.endpoint,
        payload,
        statusCode: row.status_code,
        fetchedAt: row.fetched_at,
        expiresAt: row.expires_at,
      };
    },
    hasFresh: (cacheKey, nowIso = new Date().toISOString()) =>
      stmts.selectFresh.get(cacheKey, nowIso) !== undefined,
    set: (
      cacheKey,
      endpoint,
      payload,
      statusCode,
      ttlSeconds,
      nowIso = new Date().toISOString(),
    ) => {
      const expiresAt = computeExpiresAtIso(nowIso, ttlSeconds);
      stmts.upsert.run(cacheKey, endpoint, JSON.stringify(payload), statusCode, nowIso, expiresAt);
    },
    purgeExpired: (nowIso = new Date().toISOString()) => stmts.purgeExpired.run(nowIso).changes,
    clear: () => stmts.clearAll.run().changes,
    stats: (nowIso = new Date().toISOString()) => {
      const totalEntries = stmts.totalCount.get()?.total ?? 0;
      const freshEntries = stmts.freshCount.get(nowIso)?.total ?? 0;
      return {
        totalEntries,
        freshEntries,
        expiredEntries: Math.max(0, totalEntries - freshEntries),
      };
    },
  };
}
