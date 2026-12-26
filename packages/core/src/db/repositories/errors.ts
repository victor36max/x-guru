import { randomUUID } from "node:crypto";

export class DbConstraintError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DbConstraintError";
    this.code = code;
  }
}

export function requireRow<T>(row: T | undefined, code: string, message: string): T {
  if (row === undefined) {
    throw new DbConstraintError(code, message);
  }
  return row;
}

export function newId(): string {
  return randomUUID();
}

export function nowIso(date: Date = new Date()): string {
  return date.toISOString();
}

export function todayUtcDate(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function extractUtcDate(isoTimestamp: string): string {
  return isoTimestamp.slice(0, 10);
}

export function addHoursIso(baseIso: string, hours: number): string {
  const ms = Date.parse(baseIso);
  if (Number.isNaN(ms)) {
    throw new DbConstraintError("INVALID_TIMESTAMP", `Invalid ISO timestamp: ${baseIso}`);
  }
  return new Date(ms + hours * 3_600_000).toISOString();
}

export function normalizeHandle(rawHandle: string): string {
  const trimmed = rawHandle.trim().replace(/^@+/u, "").toLowerCase();
  if (trimmed.length === 0) {
    throw new DbConstraintError("INVALID_HANDLE", "X handle cannot be empty.");
  }
  return trimmed;
}
