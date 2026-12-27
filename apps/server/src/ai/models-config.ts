import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ValidationError, isPlainRecord } from "../http-utils.js";
import { withPrivateFileLock, writePrivateFileAtomicSync } from "./atomic-file.js";
import { parseJsonc } from "./jsonc.js";
import {
  isCompatibleApi,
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

export interface ValidateCustomProviderOptions {
  readonly allowCommandApiKey?: boolean;
}

export interface CustomProviderUpsertInput {
  readonly config: CustomProviderConfig;
  readonly clearApiKey: boolean;
  readonly clearHeaders: boolean;
}

export function validateCustomProviderUpsert(
  raw: unknown,
  options?: ValidateCustomProviderOptions,
): CustomProviderUpsertInput {
  if (!isPlainRecord(raw)) {
    throw new ValidationError("Custom provider configuration must be an object.");
  }
  const clearApiKey = raw["apiKey"] === null;
  const clearHeaders = raw["headers"] === null;
  const normalized: Record<string, unknown> = { ...raw };
  if (clearApiKey) {
    delete normalized["apiKey"];
  }
  if (clearHeaders) {
    delete normalized["headers"];
  }
  return {
    config: validateCustomProviderConfig(normalized, options),
    clearApiKey,
    clearHeaders,
  };
}

export function validateCustomProviderConfig(
  raw: unknown,
  options?: ValidateCustomProviderOptions,
): CustomProviderConfig {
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
  const apiKey = apiKeyRaw === undefined ? undefined : apiKeyRaw.trim();
  if (options?.allowCommandApiKey === false && apiKey !== undefined && apiKey.startsWith("!")) {
    throw new ValidationError(
      'Shell command apiKey ("!cmd") cannot be set via HTTP; configure it directly in models.json on disk.',
    );
  }
  return {
    name: readOptTrimmedString(raw, "name"),
    baseUrl: parseOptionalBaseUrl(raw["baseUrl"]),
    api: parseOptionalApi(raw["api"], "api"),
    apiKey,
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

export async function saveModelsJsonFile(dataDir: string, file: ModelsJsonFile): Promise<string> {
  const filePath = resolveModelsJsonPath(dataDir);
  await withPrivateFileLock(
    filePath,
    () => {
      writePrivateFileAtomicSync(filePath, `${JSON.stringify(file, null, 2)}\n`);
      return Promise.resolve();
    },
    '{\n  "providers": {}\n}\n',
  );
  return filePath;
}

export function modifyModelsJsonFile<T>(
  dataDir: string,
  fn: (current: ModelsJsonFile) => { readonly next?: ModelsJsonFile; readonly result: T },
): Promise<T> {
  const filePath = resolveModelsJsonPath(dataDir);
  return withPrivateFileLock(
    filePath,
    () => {
      const current = loadModelsJsonFile(dataDir);
      const { next, result } = fn(current);
      if (next !== undefined) {
        writePrivateFileAtomicSync(filePath, `${JSON.stringify(next, null, 2)}\n`);
      }
      return Promise.resolve(result);
    },
    '{\n  "providers": {}\n}\n',
  );
}
