import { type CredentialsStoreOptions, loadLocalCredentials } from "../xapi/credentials.js";
import {
  BYOK_PROVIDER_IDS,
  type ByokChatMessage,
  type ByokCompletionRequest,
  type ByokProviderId,
  type ByokProviderSpec,
  type ByokResponse,
} from "./types.js";

export const BYOK_PROVIDERS: Readonly<Record<ByokProviderId, ByokProviderSpec>> = {
  grok: {
    id: "grok",
    displayName: "xAI Grok",
    defaultBaseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-3-mini",
  },
  claude: {
    id: "claude",
    displayName: "Anthropic Claude",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-haiku-latest",
  },
  openai: {
    id: "openai",
    displayName: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
  },
  gemini: {
    id: "gemini",
    displayName: "Google Gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-2.5-flash",
  },
};

export interface CreateByokAdapterOptions extends CredentialsStoreOptions {
  readonly fetchFn?: typeof fetch;
}

interface ParsedCompletion {
  readonly content: string | null;
  readonly usage?: { readonly inputTokens: number; readonly outputTokens: number };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNum(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function isByokProviderId(value: string): value is ByokProviderId {
  return (BYOK_PROVIDER_IDS as readonly string[]).includes(value);
}

function resolveProviderApiKey(
  provider: ByokProviderId,
  explicitKey: string | undefined,
  credOpts: CredentialsStoreOptions,
): string | undefined {
  if (explicitKey !== undefined && explicitKey.trim().length > 0) {
    return explicitKey.trim();
  }
  const creds = loadLocalCredentials(credOpts).byok;
  return {
    grok: creds?.grokApiKey,
    claude: creds?.claudeApiKey,
    openai: creds?.openaiApiKey,
    gemini: creds?.geminiApiKey,
  }[provider];
}

function extractOpenAiContent(raw: unknown): ParsedCompletion {
  if (!isPlainRecord(raw) || !Array.isArray(raw["choices"])) {
    return { content: null };
  }
  const first: unknown = raw["choices"][0];
  if (!isPlainRecord(first) || !isPlainRecord(first["message"])) {
    return { content: null };
  }
  const content = first["message"]["content"];
  if (typeof content !== "string") {
    return { content: null };
  }
  const usageRec = isPlainRecord(raw["usage"]) ? raw["usage"] : null;
  return {
    content,
    usage:
      usageRec === null
        ? undefined
        : {
            inputTokens: readNum(usageRec, "prompt_tokens"),
            outputTokens: readNum(usageRec, "completion_tokens"),
          },
  };
}

function extractClaudeContent(raw: unknown): ParsedCompletion {
  if (!isPlainRecord(raw) || !Array.isArray(raw["content"])) {
    return { content: null };
  }
  const parts: string[] = [];
  for (const block of raw["content"] as readonly unknown[]) {
    if (isPlainRecord(block) && block["type"] === "text" && typeof block["text"] === "string") {
      parts.push(block["text"]);
    }
  }
  if (parts.length === 0) {
    return { content: null };
  }
  const usageRec = isPlainRecord(raw["usage"]) ? raw["usage"] : null;
  return {
    content: parts.join("\n"),
    usage:
      usageRec === null
        ? undefined
        : {
            inputTokens: readNum(usageRec, "input_tokens"),
            outputTokens: readNum(usageRec, "output_tokens"),
          },
  };
}

function extractGeminiContent(raw: unknown): ParsedCompletion {
  if (!isPlainRecord(raw) || !Array.isArray(raw["candidates"])) {
    return { content: null };
  }
  const first: unknown = raw["candidates"][0];
  if (!isPlainRecord(first) || !isPlainRecord(first["content"])) {
    return { content: null };
  }
  const partsRaw = first["content"]["parts"];
  if (!Array.isArray(partsRaw)) {
    return { content: null };
  }
  const texts: string[] = [];
  for (const part of partsRaw as readonly unknown[]) {
    if (isPlainRecord(part) && typeof part["text"] === "string") {
      texts.push(part["text"]);
    }
  }
  if (texts.length === 0) {
    return { content: null };
  }
  const usageRec = isPlainRecord(raw["usageMetadata"]) ? raw["usageMetadata"] : null;
  return {
    content: texts.join("\n"),
    usage:
      usageRec === null
        ? undefined
        : {
            inputTokens: readNum(usageRec, "promptTokenCount"),
            outputTokens: readNum(usageRec, "candidatesTokenCount"),
          },
  };
}

function splitSystemAndConversation(messages: readonly ByokChatMessage[]): {
  readonly systemText: string;
  readonly turns: readonly ByokChatMessage[];
} {
  const systemParts: string[] = [];
  const turns: ByokChatMessage[] = [];
  for (const message of messages) {
    if (message.role === "system") {
      systemParts.push(message.content);
    } else {
      turns.push(message);
    }
  }
  return { systemText: systemParts.join("\n\n"), turns };
}

function buildProviderRequest(
  spec: ByokProviderSpec,
  baseUrl: string,
  model: string,
  apiKey: string,
  request: ByokCompletionRequest,
): { readonly url: string; readonly headers: Record<string, string>; readonly body: unknown } {
  const temperature = request.temperature ?? 0.4;
  const maxTokens = request.maxTokens ?? 1024;

  if (spec.id === "grok" || spec.id === "openai") {
    return {
      url: `${baseUrl}/chat/completions`,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: { model, messages: request.messages, temperature, max_tokens: maxTokens },
    };
  }
  const { systemText, turns } = splitSystemAndConversation(request.messages);
  if (spec.id === "claude") {
    return {
      url: `${baseUrl}/messages`,
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: {
        model,
        max_tokens: maxTokens,
        temperature,
        system: systemText.length > 0 ? systemText : undefined,
        messages: turns.map((turn) => ({ role: turn.role, content: turn.content })),
      },
    };
  }
  return {
    url: `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: {
      systemInstruction: systemText.length > 0 ? { parts: [{ text: systemText }] } : undefined,
      contents: turns.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      })),
      generationConfig: { temperature, maxOutputTokens: maxTokens },
    },
  };
}

function parseProviderBody(provider: ByokProviderId, raw: unknown): ParsedCompletion {
  return provider === "claude"
    ? extractClaudeContent(raw)
    : provider === "gemini"
      ? extractGeminiContent(raw)
      : extractOpenAiContent(raw);
}

function buildUnconfiguredError(spec: ByokProviderSpec): ByokResponse {
  return {
    ok: false,
    mode: "unconfigured",
    provider: spec.id,
    error: `No BYOK API key configured for ${spec.displayName}.`,
  };
}

async function executeCompletion(
  fetchFn: typeof fetch,
  credOpts: CredentialsStoreOptions,
  request: ByokCompletionRequest,
): Promise<ByokResponse> {
  const spec = BYOK_PROVIDERS[request.provider];
  const apiKey = resolveProviderApiKey(request.provider, request.apiKey, credOpts);
  if (apiKey === undefined || apiKey.length === 0) {
    return buildUnconfiguredError(spec);
  }
  const baseUrl = (request.baseUrl ?? spec.defaultBaseUrl).replace(/\/+$/u, "");
  const trimmedModel = request.model?.trim();
  const model =
    trimmedModel !== undefined && trimmedModel.length > 0 ? trimmedModel : spec.defaultModel;
  const reqSpec = buildProviderRequest(spec, baseUrl, model, apiKey, request);
  const response = await fetchFn(reqSpec.url, {
    method: "POST",
    headers: reqSpec.headers,
    body: JSON.stringify(reqSpec.body),
  });
  if (!response.ok) {
    return {
      ok: false,
      mode: "http_error",
      provider: request.provider,
      statusCode: response.status,
      error: `${spec.displayName} API returned HTTP ${String(response.status)}.`,
    };
  }
  const parsed = parseProviderBody(request.provider, await response.json());
  if (parsed.content === null) {
    return {
      ok: false,
      mode: "invalid_response",
      provider: request.provider,
      error: `${spec.displayName} returned an unexpected response shape.`,
    };
  }
  return {
    ok: true,
    provider: request.provider,
    model,
    content: parsed.content.trim(),
    usage: parsed.usage,
  };
}

export function createByokAdapter(options: CreateByokAdapterOptions = {}) {
  const fetchFn = options.fetchFn ?? fetch;
  const credOpts: CredentialsStoreOptions = { dataDir: options.dataDir, env: options.env };
  return {
    providers: BYOK_PROVIDERS,
    complete: (request: ByokCompletionRequest) => executeCompletion(fetchFn, credOpts, request),
  };
}

export type ByokAdapter = ReturnType<typeof createByokAdapter>;
