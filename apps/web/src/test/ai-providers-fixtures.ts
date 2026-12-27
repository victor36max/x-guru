import type {
  AiDefaultsDto,
  ModelSummaryDto,
  PiImportPreviewDto,
  ProviderSummaryDto,
} from "../lib";

function makeProvider(
  id: string,
  name: string,
  overrides: Partial<ProviderSummaryDto> = {},
): ProviderSummaryDto {
  return {
    id,
    name,
    source: "builtin",
    baseUrl: null,
    supportsOAuth: false,
    supportsApiKey: true,
    oauthLabel: null,
    isSubscription: false,
    connected: false,
    authKind: null,
    authSource: null,
    expiresAt: null,
    modelCount: 2,
    isCustom: false,
    ...overrides,
  };
}

export function makeTestProviders(): ProviderSummaryDto[] {
  return [
    makeProvider("xai", "xAI", {
      baseUrl: "https://api.x.ai/v1",
      supportsOAuth: true,
      oauthLabel: "Sign in with SuperGrok or X Premium",
      isSubscription: true,
      modelCount: 4,
    }),
    makeProvider("anthropic", "Anthropic", {
      baseUrl: "https://api.anthropic.com",
      supportsOAuth: true,
      oauthLabel: "Anthropic (Claude Pro/Max)",
      isSubscription: true,
      connected: true,
      authKind: "oauth",
      authSource: "oauth",
      expiresAt: 1_800_000_000_000,
    }),
    makeProvider("openai-codex", "OpenAI Codex", {
      baseUrl: "https://api.openai.com/v1",
      supportsOAuth: true,
      supportsApiKey: false,
      oauthLabel: "OpenAI (ChatGPT Plus/Pro)",
      isSubscription: true,
      modelCount: 3,
    }),
    makeProvider("openai", "OpenAI", {
      baseUrl: "https://api.openai.com/v1",
      supportsOAuth: true,
      oauthLabel: "Sign in with ChatGPT",
      isSubscription: true,
      connected: true,
      authKind: "api_key",
      authSource: "api_key",
    }),
    makeProvider("groq", "Groq", { baseUrl: "https://api.groq.com/openai/v1", modelCount: 5 }),
    makeProvider("ollama", "Local Ollama", {
      source: "custom",
      baseUrl: "http://127.0.0.1:11434/v1",
      connected: true,
      authKind: "custom",
      authSource: "custom",
      modelCount: 1,
      isCustom: true,
    }),
  ];
}

export function makeTestModels(): ModelSummaryDto[] {
  return [
    {
      id: "claude-sonnet-4-5",
      name: "Claude Sonnet 4.5",
      provider: "anthropic",
      api: "anthropic-messages",
      reasoning: true,
      input: ["text", "image"],
      contextWindow: 200_000,
      maxTokens: 16_384,
      supportedThinkingLevels: ["off", "low", "medium", "high"],
      isCustom: false,
    },
    {
      id: "gpt-4.1-mini",
      name: "GPT-4.1 Mini",
      provider: "openai",
      api: "openai-responses",
      reasoning: false,
      input: ["text", "image"],
      contextWindow: 1_047_576,
      maxTokens: 32_768,
      supportedThinkingLevels: ["off"],
      isCustom: false,
    },
    {
      id: "llama3.2",
      name: "Llama 3.2",
      provider: "ollama",
      api: "openai-completions",
      reasoning: false,
      input: ["text"],
      contextWindow: 128_000,
      maxTokens: 8192,
      supportedThinkingLevels: ["off"],
      isCustom: true,
    },
  ];
}

export function makeTestDefaults(overrides: Partial<AiDefaultsDto> = {}): AiDefaultsDto {
  return {
    providerId: "anthropic",
    modelId: "claude-sonnet-4-5",
    thinkingLevel: "medium",
    ...overrides,
  };
}

export function makeTestPiPreview(overrides: Partial<PiImportPreviewDto> = {}): PiImportPreviewDto {
  return {
    available: true,
    disabledReason: null,
    piAgentDir: "/Users/demo/.pi/agent",
    hasAuthFile: true,
    hasModelsFile: true,
    credentials: [
      { providerId: "xai", type: "oauth", expiresAt: null, alreadyExists: false },
      { providerId: "anthropic", type: "api_key", expiresAt: null, alreadyExists: true },
    ],
    customProviders: [
      {
        providerId: "local-vllm",
        name: "Local vLLM",
        api: "openai-completions",
        baseUrl: "http://127.0.0.1:8000/v1",
        modelCount: 2,
        alreadyExists: false,
      },
    ],
    ...overrides,
  };
}
