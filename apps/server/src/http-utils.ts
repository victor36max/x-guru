import { DbConstraintError, EntityNotFoundError } from "@x-guru/core/db";
import type { Context } from "hono";
import { validator } from "hono/validator";

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class ValidationError extends Error {
  readonly code: string;

  constructor(message: string, code = "VALIDATION_ERROR") {
    super(message);
    this.name = "ValidationError";
    this.code = code;
  }
}

export function asRequiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`Field "${key}" is required and must be a non-empty string.`);
  }
  return value.trim();
}

export function asOptString(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

export function asNullableString(
  record: Record<string, unknown>,
  key: string,
): string | null | undefined {
  const value = record[key];
  if (value === null) {
    return null;
  }
  return typeof value === "string" ? value : undefined;
}

export function asOptNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function asOptBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
  const value = record[key];
  return typeof value === "boolean" ? value : undefined;
}

export function asStringArray(record: Record<string, unknown>, key: string): string[] {
  const value = record[key];
  if (!Array.isArray(value)) {
    return [];
  }
  return (value as readonly unknown[]).filter((item): item is string => typeof item === "string");
}

export function asQueryString(
  query: Record<string, string | string[]>,
  key: string,
): string | undefined {
  const value = query[key];
  if (typeof value === "string") {
    return value.length > 0 ? value : undefined;
  }
  if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
    return value[0].length > 0 ? value[0] : undefined;
  }
  return undefined;
}

export function parsePositiveIntQuery(
  raw: string | undefined,
  label: string,
  min = 1,
): number | undefined {
  if (raw === undefined || raw.trim().length === 0) {
    return undefined;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min) {
    throw new ValidationError(`Invalid ${label}: must be an integer >= ${String(min)}.`);
  }
  return parsed;
}

export function parseEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  label: string,
): T | undefined {
  if (raw === undefined || raw.length === 0) {
    return undefined;
  }
  if (!(allowed as readonly string[]).includes(raw)) {
    throw new ValidationError(`Invalid ${label}: ${raw}`);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated against allowed tuple
  return raw as T;
}

export function parseRequiredEnum<T extends string>(
  raw: string,
  allowed: readonly T[],
  label: string,
): T {
  const parsed = parseEnum(raw, allowed, label);
  if (parsed === undefined) {
    throw new ValidationError(`Invalid ${label}: ${raw}`);
  }
  return parsed;
}

export function parseNullableEnum<T extends string>(
  raw: string | null | undefined,
  allowed: readonly T[],
  label: string,
): T | null | undefined {
  if (raw === undefined || raw === null) {
    return raw;
  }
  return parseRequiredEnum(raw, allowed, label);
}

export function handleRouteError(c: Context, error: unknown) {
  if (error instanceof EntityNotFoundError) {
    return c.json({ error: error.message, code: "NOT_FOUND" }, 404);
  }
  if (error instanceof DbConstraintError) {
    return c.json({ error: error.message, code: error.code }, 400);
  }
  if (error instanceof ValidationError || error instanceof SyntaxError) {
    return c.json({ error: error.message, code: "VALIDATION_ERROR" }, 400);
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  return c.json({ error: message, code: "INTERNAL_ERROR" }, 500);
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- TIn sets Hono validator("json") inferred hc<AppType> client input type
export function jsonValidator<TIn extends object, TOut = TIn>(
  parse: (record: Record<string, unknown>) => TOut,
) {
  return validator("json", (value: TIn, c) => {
    try {
      if (!isPlainRecord(value)) {
        throw new ValidationError("Request body must be a JSON object.");
      }
      return parse(value);
    } catch (error) {
      return handleRouteError(c, error);
    }
  });
}

export function queryValidator<TOut>(parse: (query: Record<string, string | string[]>) => TOut) {
  return validator("query", (value, c) => {
    try {
      return parse(value);
    } catch (error) {
      return handleRouteError(c, error);
    }
  });
}
