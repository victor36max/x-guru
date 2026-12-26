import type { ImportedXPostRecord } from "./types.js";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIntField(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  if (typeof raw !== "string") {
    return 0;
  }
  const cleaned = raw.replaceAll(",", "").trim();
  if (cleaned.length === 0) {
    return 0;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

function normalizeIsoTimestamp(raw: unknown, fallbackIso: string): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return fallbackIso;
  }
  const parsedMs = Date.parse(raw.trim());
  return Number.isNaN(parsedMs) ? fallbackIso : new Date(parsedMs).toISOString();
}

interface CsvScanState {
  readonly rows: string[][];
  row: string[];
  field: string;
  inQuotes: boolean;
}

function flushCsvRow(state: CsvScanState): void {
  state.row.push(state.field);
  state.rows.push(state.row);
  state.row = [];
  state.field = "";
}

function advanceCsvChar(input: string, index: number, state: CsvScanState): number {
  const char = input[index] ?? "";
  if (state.inQuotes) {
    if (char === '"' && input[index + 1] === '"') {
      state.field += '"';
      return index + 1;
    }
    if (char === '"') {
      state.inQuotes = false;
    } else {
      state.field += char;
    }
    return index;
  }
  if (char === '"') {
    state.inQuotes = true;
  } else if (char === ",") {
    state.row.push(state.field);
    state.field = "";
  } else if (char === "\r") {
    flushCsvRow(state);
    return input[index + 1] === "\n" ? index + 1 : index;
  } else if (char === "\n") {
    flushCsvRow(state);
  } else {
    state.field += char;
  }
  return index;
}

/**
 * RFC 4180 compliant CSV parser handling quoted multiline post text and escaped quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const input = csvText.startsWith("\uFEFF") ? csvText.slice(1) : csvText;
  const state: CsvScanState = { rows: [], row: [], field: "", inQuotes: false };
  for (let i = 0; i < input.length; i += 1) {
    i = advanceCsvChar(input, i, state);
  }
  if (state.field.length > 0 || state.row.length > 0) {
    flushCsvRow(state);
  }
  return state.rows.filter((candidate) => candidate.some((cell) => cell.trim().length > 0));
}

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "_");
}

function pickCell(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const idx = headerIndex.get(key);
    const value = idx === undefined ? undefined : row[idx];
    if (value !== undefined && value.trim().length > 0) {
      return value.trim();
    }
  }
  return "";
}

function extractPostIdFromLink(link: string): string {
  const match = /\/status\/(\d+)/u.exec(link);
  return match?.[1] ?? "";
}

function mapCsvRowToRecord(
  row: readonly string[],
  headerIndex: ReadonlyMap<string, number>,
  rowIndex: number,
  fallbackIso: string,
): ImportedXPostRecord | null {
  const body = pickCell(row, headerIndex, ["post_text", "tweet_text", "text", "full_text"]);
  if (body.length === 0) {
    return null;
  }
  const rawLink = pickCell(row, headerIndex, ["post_link", "tweet_permalink", "url"]);
  const rawId = pickCell(row, headerIndex, ["post_id", "tweet_id", "id"]);
  const linkId = rawId.length > 0 ? rawId : extractPostIdFromLink(rawLink);
  const xPostId = linkId.length > 0 ? linkId : `csv-${String(rowIndex)}`;

  return {
    xPostId,
    body,
    publishedAt: normalizeIsoTimestamp(
      pickCell(row, headerIndex, ["date", "time", "created_at", "published_at"]),
      fallbackIso,
    ),
    views: parseIntField(pickCell(row, headerIndex, ["impressions", "views"])),
    likes: parseIntField(pickCell(row, headerIndex, ["likes", "favorite_count"])),
    replies: parseIntField(pickCell(row, headerIndex, ["replies", "reply_count"])),
    reposts: parseIntField(
      pickCell(row, headerIndex, ["reposts", "retweets", "retweet_count", "repost_count"]),
    ),
    quotes: parseIntField(pickCell(row, headerIndex, ["quotes", "quote_count"])),
    bookmarks: parseIntField(pickCell(row, headerIndex, ["bookmarks", "bookmark_count"])),
    profileVisits: parseIntField(
      pickCell(row, headerIndex, ["profile_visits", "user_profile_clicks"]),
    ),
    followsAttributed: parseIntField(pickCell(row, headerIndex, ["new_follows", "follows"])),
    copyLinks: parseIntField(pickCell(row, headerIndex, ["shares", "copy_links"])),
    isReply: body.startsWith("@"),
  };
}

/**
 * Parses X Analytics CSV exports (both modern X "Post" columns and legacy Twitter "Tweet" columns).
 */
export function parseXAnalyticsCsv(
  csvText: string,
  fallbackIso: string = new Date().toISOString(),
): ImportedXPostRecord[] {
  const rows = parseCsvRows(csvText);
  const headerRow = rows[0];
  if (headerRow === undefined) {
    return [];
  }
  const headerIndex = new Map<string, number>();
  for (const [index, header] of headerRow.entries()) {
    headerIndex.set(normalizeHeader(header), index);
  }
  const records: ImportedXPostRecord[] = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const mapped =
      row === undefined ? null : mapCsvRowToRecord(row, headerIndex, rowIndex, fallbackIso);
    if (mapped !== null) {
      records.push(mapped);
    }
  }
  return records;
}

function unwrapArchiveItem(item: unknown): Record<string, unknown> | null {
  if (!isPlainRecord(item)) {
    return null;
  }
  const nested = item["tweet"] ?? item["post"];
  return isPlainRecord(nested) ? nested : item;
}

function readFirstString(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return "";
}

function mapArchiveItemToRecord(
  rawItem: unknown,
  index: number,
  fallbackIso: string,
): ImportedXPostRecord | null {
  const item = unwrapArchiveItem(rawItem);
  if (item === null) {
    return null;
  }
  const body = readFirstString(item, ["full_text", "text", "body"]);
  if (body.length === 0) {
    return null;
  }
  const idFound = readFirstString(item, ["id_str", "id"]);
  const xPostId = idFound.length > 0 ? idFound : `archive-${String(index + 1)}`;
  const metrics = isPlainRecord(item["public_metrics"]) ? item["public_metrics"] : item;
  const inReplyTo = readFirstString(item, ["in_reply_to_status_id_str", "in_reply_to_status_id"]);

  return {
    xPostId,
    body,
    publishedAt: normalizeIsoTimestamp(
      readFirstString(item, ["created_at", "publishedAt", "date"]),
      fallbackIso,
    ),
    views: parseIntField(metrics["impression_count"] ?? metrics["impressions"] ?? metrics["views"]),
    likes: parseIntField(metrics["like_count"] ?? metrics["favorite_count"] ?? metrics["likes"]),
    replies: parseIntField(metrics["reply_count"] ?? metrics["replies"]),
    reposts: parseIntField(
      metrics["retweet_count"] ?? metrics["repost_count"] ?? metrics["reposts"],
    ),
    quotes: parseIntField(metrics["quote_count"] ?? metrics["quotes"]),
    bookmarks: parseIntField(metrics["bookmark_count"] ?? metrics["bookmarks"]),
    profileVisits: parseIntField(metrics["user_profile_clicks"] ?? metrics["profile_visits"]),
    followsAttributed: parseIntField(metrics["new_follows"] ?? metrics["follows"]),
    copyLinks: parseIntField(metrics["copy_links"] ?? metrics["shares"]),
    isReply: inReplyTo.length > 0 || body.startsWith("@"),
  };
}

/**
 * Parses X Archive `tweets.js` (with `window.YTD.tweets.part0 = ...` prefix) or plain JSON array.
 */
export function parseXArchiveJson(
  rawText: string,
  fallbackIso: string = new Date().toISOString(),
): ImportedXPostRecord[] {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return [];
  }
  const withoutPrefix = trimmed.replace(/^window\.YTD\.[a-zA-Z0-9_.]+\s*=\s*/u, "");
  const cleanedJson = withoutPrefix.endsWith(";") ? withoutPrefix.slice(0, -1) : withoutPrefix;
  const parsed: unknown = JSON.parse(cleanedJson);
  const items: readonly unknown[] = Array.isArray(parsed)
    ? parsed
    : isPlainRecord(parsed) && Array.isArray(parsed["data"])
      ? parsed["data"]
      : [];

  const records: ImportedXPostRecord[] = [];
  for (const [index, rawItem] of items.entries()) {
    const mapped = mapArchiveItemToRecord(rawItem, index, fallbackIso);
    if (mapped !== null) {
      records.push(mapped);
    }
  }
  return records;
}
