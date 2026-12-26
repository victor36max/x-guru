import { isPlainRecord, readNum } from "../xapi/client-helpers.js";
import type { ByokSecretCredentials } from "../xapi/types.js";
import type {
  ByokChatMessage,
  ByokCompletionRequest,
  ByokProviderId,
  ByokProviderSpec,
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

export interface ParsedCompletion {
  readonly content: string | null;
  readonly usage?: { readonly inputTokens: number; readonly outputTokens: number };
}

export interface ProviderRequestPayload {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: unknown;
}

export interface ByokProviderDriver {
  readonly spec: ByokProviderSpec;
  readonly allowedHost: string;
  readonly credentialKey: keyof ByokSecretCredentials;
  readonly buildRequest: (
    baseUrl: string,
    model: string,
    apiKey: string,
    request: ByokCompletionRequest,
  ) => ProviderRequestPayload;
  readonly parseBody: (raw: unknown) => ParsedCompletion;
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

function buildOpenAiRequest(
  baseUrl: string,
  model: string,
  apiKey: string,
  request: ByokCompletionRequest,
): ProviderRequestPayload {
  return {
    url: `${baseUrl}/chat/completions`,
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: {
      model,
      messages: request.messages,
      temperature: request.temperature ?? 0.4,
      max_tokens: request.maxTokens ?? 1024,
    },
  };
}

function buildClaudeRequest(
  baseUrl: string,
  model: string,
  apiKey: string,
  request: ByokCompletionRequest,
): ProviderRequestPayload {
  const { systemText, turns } = splitSystemAndConversation(request.messages);
  return {
    url: `${baseUrl}/messages`,
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: {
      model,
      max_tokens: request.maxTokens ?? 1024,
      temperature: request.temperature ?? 0.4,
      system: systemText.length > 0 ? systemText : undefined,
      messages: turns.map((turn) => ({ role: turn.role, content: turn.content })),
    },
  };
}

function buildGeminiRequest(
  baseUrl: string,
  model: string,
  apiKey: string,
  request: ByokCompletionRequest,
): ProviderRequestPayload {
  const { systemText, turns } = splitSystemAndConversation(request.messages);
  return {
    url: `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: {
      systemInstruction: systemText.length > 0 ? { parts: [{ text: systemText }] } : undefined,
      contents: turns.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      })),
      generationConfig: {
        temperature: request.temperature ?? 0.4,
        maxOutputTokens: request.maxTokens ?? 1024,
      },
    },
  };
}

export const PROVIDER_DRIVERS: Readonly<Record<ByokProviderId, ByokProviderDriver>> = {
  grok: {
    spec: BYOK_PROVIDERS.grok,
    allowedHost: "api.x.ai",
    credentialKey: "grokApiKey",
    buildRequest: buildOpenAiRequest,
    parseBody: extractOpenAiContent,
  },
  claude: {
    spec: BYOK_PROVIDERS.claude,
    allowedHost: "api.anthropic.com",
    credentialKey: "claudeApiKey",
    buildRequest: buildClaudeRequest,
    parseBody: extractClaudeContent,
  },
  openai: {
    spec: BYOK_PROVIDERS.openai,
    allowedHost: "api.openai.com",
    credentialKey: "openaiApiKey",
    buildRequest: buildOpenAiRequest,
    parseBody: extractOpenAiContent,
  },
  gemini: {
    spec: BYOK_PROVIDERS.gemini,
    allowedHost: "generativelanguage.googleapis.com",
    credentialKey: "geminiApiKey",
    buildRequest: buildGeminiRequest,
    parseBody: extractGeminiContent,
  },
};
