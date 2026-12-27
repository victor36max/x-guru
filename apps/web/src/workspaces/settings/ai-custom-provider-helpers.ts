import type {
  CompatibleApi,
  CustomModelPayload,
  CustomProviderUpsertPayload,
  ModelSummaryDto,
  ProviderSummaryDto,
} from "../../lib";
import { COMPATIBLE_API_OPTIONS } from "./ai-provider-helpers";

export interface HeaderDraftRow {
  readonly key: string;
  readonly headerName: string;
  readonly headerValue: string;
}

export interface CustomModelDraftRow {
  readonly key: string;
  readonly id: string;
  readonly name: string;
  readonly reasoning: boolean;
  readonly contextWindow: string;
  readonly maxTokens: string;
}

export interface CustomProviderFormDraft {
  readonly providerId: string;
  readonly name: string;
  readonly api: CompatibleApi;
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly hasExistingApiKey: boolean;
  readonly clearApiKey: boolean;
  readonly headers: readonly HeaderDraftRow[];
  readonly existingHeaderNames: readonly string[];
  readonly clearHeaders: boolean;
  readonly models: readonly CustomModelDraftRow[];
}

export function isCompatibleApiValue(raw: string): raw is CompatibleApi {
  return COMPATIBLE_API_OPTIONS.some((opt) => opt.value === raw);
}

export function createEmptyModelRow(seed: number): CustomModelDraftRow {
  return {
    key: `model-${String(seed)}`,
    id: "",
    name: "",
    reasoning: false,
    contextWindow: "128000",
    maxTokens: "8192",
  };
}

export function createEmptyCustomDraft(): CustomProviderFormDraft {
  return {
    providerId: "",
    name: "",
    api: "openai-completions",
    baseUrl: "",
    apiKey: "",
    hasExistingApiKey: false,
    clearApiKey: false,
    headers: [],
    existingHeaderNames: [],
    clearHeaders: false,
    models: [createEmptyModelRow(1)],
  };
}

export function createOllamaPresetDraft(): CustomProviderFormDraft {
  return {
    providerId: "ollama",
    name: "Local Ollama",
    api: "openai-completions",
    baseUrl: "http://127.0.0.1:11434/v1",
    apiKey: "",
    hasExistingApiKey: false,
    clearApiKey: false,
    headers: [],
    existingHeaderNames: [],
    clearHeaders: false,
    models: [
      {
        key: "ollama-1",
        id: "llama3.2",
        name: "Llama 3.2",
        reasoning: false,
        contextWindow: "128000",
        maxTokens: "8192",
      },
    ],
  };
}

export function createLmStudioPresetDraft(): CustomProviderFormDraft {
  return {
    providerId: "lm-studio",
    name: "LM Studio",
    api: "openai-completions",
    baseUrl: "http://127.0.0.1:1234/v1",
    apiKey: "",
    hasExistingApiKey: false,
    clearApiKey: false,
    headers: [],
    existingHeaderNames: [],
    clearHeaders: false,
    models: [
      {
        key: "lmstudio-1",
        id: "qwen2.5-7b-instruct",
        name: "Qwen 2.5 7B Instruct",
        reasoning: false,
        contextWindow: "32768",
        maxTokens: "4096",
      },
    ],
  };
}

export function buildDraftFromExistingCustom(
  provider: ProviderSummaryDto,
  models: readonly ModelSummaryDto[],
): CustomProviderFormDraft {
  const firstApi = models[0]?.api ?? "openai-completions";
  const resolvedApi: CompatibleApi = isCompatibleApiValue(firstApi)
    ? firstApi
    : "openai-completions";
  const rows: CustomModelDraftRow[] =
    models.length > 0
      ? models.map((m, idx) => ({
          key: `existing-${String(idx)}-${m.id}`,
          id: m.id,
          name: m.name,
          reasoning: m.reasoning,
          contextWindow: String(m.contextWindow),
          maxTokens: String(m.maxTokens),
        }))
      : [createEmptyModelRow(1)];

  return {
    providerId: provider.id,
    name: provider.name,
    api: resolvedApi,
    baseUrl: provider.baseUrl ?? "",
    apiKey: "",
    hasExistingApiKey: provider.hasCustomApiKey === true,
    clearApiKey: false,
    headers: [],
    existingHeaderNames: provider.customHeaderNames ?? [],
    clearHeaders: false,
    models: rows,
  };
}

function parseOptionalPositiveInt(raw: string, fieldName: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${fieldName} must be a positive whole number.`);
  }
  return parsed;
}

function parseCustomModelsList(rows: readonly CustomModelDraftRow[]): CustomModelPayload[] {
  const models: CustomModelPayload[] = [];
  for (const row of rows) {
    const id = row.id.trim();
    if (id.length === 0) {
      continue;
    }
    models.push({
      id,
      name: row.name.trim().length > 0 ? row.name.trim() : undefined,
      reasoning: row.reasoning,
      contextWindow: parseOptionalPositiveInt(row.contextWindow, `Context window for ${id}`),
      maxTokens: parseOptionalPositiveInt(row.maxTokens, `Max tokens for ${id}`),
    });
  }
  if (models.length === 0) {
    throw new Error("Add at least one model ID before saving.");
  }
  return models;
}

function parseHeadersMap(rows: readonly HeaderDraftRow[]): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  for (const row of rows) {
    const key = row.headerName.trim();
    if (key.length > 0) {
      headers[key] = row.headerValue;
    }
  }
  return Object.keys(headers).length > 0 ? headers : undefined;
}

export function buildCustomProviderPayload(
  draft: CustomProviderFormDraft,
  isEditing = false,
): {
  readonly providerId: string;
  readonly payload: CustomProviderUpsertPayload;
} {
  const providerId = draft.providerId.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/u.test(providerId)) {
    throw new Error(
      "Provider ID must be 1–64 characters using letters, numbers, '.', '_', or '-'.",
    );
  }
  const baseUrl = draft.baseUrl.trim();
  if (baseUrl.length === 0) {
    throw new Error("Base URL is required (for example http://127.0.0.1:11434/v1).");
  }
  const apiKey = draft.apiKey.trim();
  if (apiKey.startsWith("!")) {
    throw new Error(
      'Shell command API keys ("!cmd") cannot be saved over HTTP; edit models.json directly on disk.',
    );
  }
  const parsedHeaders = parseHeadersMap(draft.headers);
  const resolvedApiKey =
    apiKey.length > 0 ? apiKey : isEditing && draft.clearApiKey ? null : undefined;
  const resolvedHeaders = parsedHeaders ?? (isEditing && draft.clearHeaders ? null : undefined);
  return {
    providerId,
    payload: {
      name: draft.name.trim().length > 0 ? draft.name.trim() : providerId,
      baseUrl,
      api: draft.api,
      apiKey: resolvedApiKey,
      headers: resolvedHeaders,
      models: parseCustomModelsList(draft.models),
    },
  };
}
