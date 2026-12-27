import type { ModelInputModality, ProviderHeaders } from "@earendil-works/pi-ai";
import type { ProviderCompat } from "@earendil-works/pi-ai/providers/compat-schema";
import { ValidationError } from "../http-utils.js";
import {
  COMPATIBLE_APIS,
  type CompatibleApi,
  type CustomModelConfig,
  type CustomModelCostConfig,
  type CustomModelOverrideConfig,
} from "./types.js";

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isCompatibleApi(value: string): value is CompatibleApi {
  return (COMPATIBLE_APIS as readonly string[]).includes(value);
}

export function readOptTrimmedString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new ValidationError(`${key} must be a string.`);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readOptFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new ValidationError(`${key} must be a non-negative finite number.`);
  }
  return value;
}

export function parseOptionalApi(raw: unknown, fieldLabel: string): CompatibleApi | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== "string") {
    throw new ValidationError(`${fieldLabel} must be one of: ${COMPATIBLE_APIS.join(", ")}.`);
  }
  const matched = COMPATIBLE_APIS.find((candidate) => candidate === raw.trim());
  if (matched === undefined) {
    throw new ValidationError(`${fieldLabel} must be one of: ${COMPATIBLE_APIS.join(", ")}.`);
  }
  return matched;
}

export function parseOptionalBaseUrl(raw: unknown): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (typeof raw !== "string") {
    throw new ValidationError("baseUrl must be a string.");
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ValidationError(`baseUrl is not a valid URL: ${trimmed}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError("baseUrl must use http:// or https://.");
  }
  return trimmed.replace(/\/+$/u, "");
}

export function parseHeaders(raw: unknown): ProviderHeaders | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("headers must be an object mapping header names to strings or null.");
  }
  const headers: Record<string, string | null> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key.trim().length === 0) {
      continue;
    }
    if (val === null || typeof val === "string") {
      headers[key] = val;
    } else {
      throw new ValidationError(`Header "${key}" value must be a string or null.`);
    }
  }
  return headers;
}

function parseStringHeaders(raw: unknown): Readonly<Record<string, string>> | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("model headers must be an object mapping header names to strings.");
  }
  const headers: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val !== "string") {
      throw new ValidationError(`Model header "${key}" must be a string.`);
    }
    headers[key] = val;
  }
  return headers;
}

function parseInputModalities(raw: unknown): readonly ModelInputModality[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    throw new ValidationError("input must be an array of modalities ('text' | 'image').");
  }
  const result: ModelInputModality[] = [];
  for (const item of raw as readonly unknown[]) {
    if (item !== "text" && item !== "image") {
      throw new ValidationError(`Unsupported input modality: ${String(item)}`);
    }
    if (!result.includes(item)) {
      result.push(item);
    }
  }
  return result.length > 0 ? result : ["text"];
}

function parseCost(raw: unknown): CustomModelCostConfig | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("cost must be an object.");
  }
  return {
    input: readOptFiniteNumber(raw, "input") ?? 0,
    output: readOptFiniteNumber(raw, "output") ?? 0,
    cacheRead: readOptFiniteNumber(raw, "cacheRead") ?? 0,
    cacheWrite: readOptFiniteNumber(raw, "cacheWrite") ?? 0,
  };
}

function parseCompat(raw: unknown): ProviderCompat | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("compat must be an object.");
  }
  return raw;
}

export function parseCustomModel(raw: unknown): CustomModelConfig {
  if (!isPlainRecord(raw)) {
    throw new ValidationError("Each model entry must be an object.");
  }
  const id = readOptTrimmedString(raw, "id");
  if (id === undefined) {
    throw new ValidationError("Each custom model requires a non-empty id.");
  }
  const reasoning = raw["reasoning"];
  if (reasoning !== undefined && typeof reasoning !== "boolean") {
    throw new ValidationError("model.reasoning must be a boolean.");
  }
  return {
    id,
    name: readOptTrimmedString(raw, "name"),
    api: parseOptionalApi(raw["api"], "model.api"),
    reasoning,
    input: parseInputModalities(raw["input"]),
    contextWindow: readOptFiniteNumber(raw, "contextWindow"),
    maxTokens: readOptFiniteNumber(raw, "maxTokens"),
    cost: parseCost(raw["cost"]),
    headers: parseStringHeaders(raw["headers"]),
    compat: parseCompat(raw["compat"]),
  };
}

export function parseModelOverride(raw: unknown): CustomModelOverrideConfig {
  if (!isPlainRecord(raw)) {
    throw new ValidationError("Each modelOverride entry must be an object.");
  }
  const reasoning = raw["reasoning"];
  if (reasoning !== undefined && typeof reasoning !== "boolean") {
    throw new ValidationError("modelOverride.reasoning must be a boolean.");
  }
  return {
    name: readOptTrimmedString(raw, "name"),
    api: parseOptionalApi(raw["api"], "modelOverride.api"),
    reasoning,
    input: parseInputModalities(raw["input"]),
    contextWindow: readOptFiniteNumber(raw, "contextWindow"),
    maxTokens: readOptFiniteNumber(raw, "maxTokens"),
    cost: parseCost(raw["cost"]),
    headers: parseStringHeaders(raw["headers"]),
    compat: parseCompat(raw["compat"]),
  };
}
