import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ValidationError } from "../http-utils.js";
import { parseJsonc } from "./jsonc.js";
import {
  isCompatibleApi,
  isPlainRecord,
  parseCustomModel,
  parseHeaders,
  parseModelOverride,
  parseOptionalApi,
  parseOptionalBaseUrl,
  readOptTrimmedString,
} from "./models-config-parse.js";
import type {
  CustomModelConfig,
  CustomModelOverrideConfig,
  CustomProviderConfig,
  ModelsJsonFile,
} from "./types.js";

export { isCompatibleApi };
export const DEFAULT_MODELS_FILENAME = "models.json";

function parseModelOverridesMap(
  rawOverrides: unknown,
): Readonly<Record<string, CustomModelOverrideConfig>> | undefined {
  if (rawOverrides === undefined) {
    return undefined;
  }
  if (!isPlainRecord(rawOverrides)) {
    throw new ValidationError("modelOverrides must be an object.");
  }
  const overrides: Record<string, CustomModelOverrideConfig> = {};
  for (const [modelId, overrideVal] of Object.entries(rawOverrides)) {
    if (modelId.trim().length > 0) {
      overrides[modelId.trim()] = parseModelOverride(overrideVal);
    }
  }
  return overrides;
}

export function validateCustomProviderConfig(raw: unknown): CustomProviderConfig {
  if (!isPlainRecord(raw)) {
    throw new ValidationError("Custom provider configuration must be an object.");
  }
  const authHeader = raw["authHeader"];
  if (authHeader !== undefined && typeof authHeader !== "boolean") {
    throw new ValidationError("authHeader must be a boolean.");
  }
  const rawModels = raw["models"];
  let models: readonly CustomModelConfig[] | undefined;
  if (rawModels !== undefined) {
    if (!Array.isArray(rawModels)) {
      throw new ValidationError("models must be an array.");
    }
    models = (rawModels as readonly unknown[]).map((entry) => parseCustomModel(entry));
  }
  const apiKeyRaw = raw["apiKey"];
  if (apiKeyRaw !== undefined && typeof apiKeyRaw !== "string") {
    throw new ValidationError("apiKey must be a string.");
  }
  return {
    name: readOptTrimmedString(raw, "name"),
    baseUrl: parseOptionalBaseUrl(raw["baseUrl"]),
    api: parseOptionalApi(raw["api"], "api"),
    apiKey: apiKeyRaw === undefined ? undefined : apiKeyRaw.trim(),
    authHeader,
    headers: parseHeaders(raw["headers"]),
    models,
    modelOverrides: parseModelOverridesMap(raw["modelOverrides"]),
  };
}

export function validateProviderId(providerId: string): string {
  const trimmed = providerId.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/u.test(trimmed)) {
    throw new ValidationError(
      "Provider ID must be 1..64 characters of letters, numbers, '.', '_', or '-'.",
    );
  }
  return trimmed;
}

export function parseModelsJsoncText(rawText: string): ModelsJsonFile {
  const parsed = parseJsonc(rawText);
  if (!isPlainRecord(parsed)) {
    return { providers: {} };
  }
  const rawProviders = parsed["providers"];
  if (!isPlainRecord(rawProviders)) {
    return { providers: {} };
  }
  const providers: Record<string, CustomProviderConfig> = {};
  for (const [id, cfg] of Object.entries(rawProviders)) {
    try {
      const validId = validateProviderId(id);
      providers[validId] = validateCustomProviderConfig(cfg);
    } catch {
      // Skip malformed entries when loading user-edited JSONC so valid providers still work.
    }
  }
  return { providers };
}

export function resolveModelsJsonPath(dataDir: string): string {
  return join(dataDir, DEFAULT_MODELS_FILENAME);
}

export function loadModelsJsonFile(dataDir: string): ModelsJsonFile {
  const filePath = resolveModelsJsonPath(dataDir);
  if (!existsSync(filePath)) {
    return { providers: {} };
  }
  try {
    return parseModelsJsoncText(readFileSync(filePath, "utf8"));
  } catch {
    return { providers: {} };
  }
}

export function saveModelsJsonFile(dataDir: string, file: ModelsJsonFile): string {
  const filePath = resolveModelsJsonPath(dataDir);
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(file, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  chmodSync(tempPath, 0o600);
  renameSync(tempPath, filePath);
  chmodSync(filePath, 0o600);
  return filePath;
}
