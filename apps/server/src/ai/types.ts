import type {
  AuthEvent,
  AuthPrompt,
  CredentialStore,
  ModelInputModality,
  ModelThinkingLevel,
  ProviderHeaders,
} from "@earendil-works/pi-ai";
import type { ProviderCompat } from "@earendil-works/pi-ai/providers/compat-schema";

export const COMPATIBLE_APIS = [
  "openai-completions",
  "openai-responses",
  "anthropic-messages",
  "google-generative-ai",
  "mistral-conversations",
] as const;

export type CompatibleApi = (typeof COMPATIBLE_APIS)[number];

export const THINKING_LEVEL_OPTIONS: readonly ModelThinkingLevel[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

export interface CustomModelCostConfig {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}

export interface CustomModelConfig {
  readonly id: string;
  readonly name?: string;
  readonly api?: CompatibleApi;
  readonly reasoning?: boolean;
  readonly input?: readonly ModelInputModality[];
  readonly contextWindow?: number;
  readonly maxTokens?: number;
  readonly cost?: CustomModelCostConfig;
  readonly headers?: Readonly<Record<string, string>>;
  readonly compat?: ProviderCompat;
}

export interface CustomModelOverrideConfig {
  readonly name?: string;
  readonly api?: CompatibleApi;
  readonly reasoning?: boolean;
  readonly input?: readonly ModelInputModality[];
  readonly contextWindow?: number;
  readonly maxTokens?: number;
  readonly cost?: CustomModelCostConfig;
  readonly headers?: Readonly<Record<string, string>>;
  readonly compat?: ProviderCompat;
}

export interface CustomProviderConfig {
  readonly name?: string;
  readonly baseUrl?: string;
  readonly api?: CompatibleApi;
  readonly apiKey?: string;
  readonly authHeader?: boolean;
  readonly headers?: ProviderHeaders;
  readonly models?: readonly CustomModelConfig[];
  readonly modelOverrides?: Readonly<Record<string, CustomModelOverrideConfig>>;
}

export interface ModelsJsonFile {
  readonly providers: Readonly<Record<string, CustomProviderConfig>>;
}

export interface AiDefaultsConfig {
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ModelThinkingLevel;
}

export interface AiSettingsFile {
  readonly defaults: AiDefaultsConfig;
  readonly deviceId?: string;
  readonly updatedAt?: string;
}

export interface ProviderSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly source: "builtin" | "custom" | "builtin_override";
  readonly baseUrl: string | null;
  readonly supportsOAuth: boolean;
  readonly supportsApiKey: boolean;
  readonly oauthLabel: string | null;
  readonly isSubscription: boolean;
  readonly connected: boolean;
  readonly authKind: "oauth" | "api_key" | "env" | "custom" | null;
  readonly authSource: string | null;
  readonly expiresAt: number | null;
  readonly modelCount: number;
  readonly isCustom: boolean;
  readonly hasCustomApiKey?: boolean;
  readonly customHeaderNames?: readonly string[];
}

export interface ModelSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly provider: string;
  readonly api: string;
  readonly reasoning: boolean;
  readonly input: readonly ModelInputModality[];
  readonly contextWindow: number;
  readonly maxTokens: number;
  readonly supportedThinkingLevels: readonly ModelThinkingLevel[];
  readonly isCustom: boolean;
}

export interface PiImportCredentialPreview {
  readonly providerId: string;
  readonly type: "oauth" | "api_key";
  readonly expiresAt: number | null;
  readonly alreadyExists: boolean;
}

export interface PiImportCustomProviderPreview {
  readonly providerId: string;
  readonly name: string;
  readonly api: CompatibleApi | null;
  readonly baseUrl: string | null;
  readonly modelCount: number;
  readonly alreadyExists: boolean;
}

export interface PiImportPreviewDto {
  readonly available: boolean;
  readonly disabledReason: string | null;
  readonly piAgentDir: string | null;
  readonly hasAuthFile: boolean;
  readonly hasModelsFile: boolean;
  readonly credentials: readonly PiImportCredentialPreview[];
  readonly customProviders: readonly PiImportCustomProviderPreview[];
}

export interface PiImportResultDto {
  readonly importedCredentials: readonly string[];
  readonly skippedCredentials: readonly string[];
  readonly importedCustomProviders: readonly string[];
  readonly skippedCustomProviders: readonly string[];
}

export type PublicAuthPrompt =
  | {
      readonly promptId: string;
      readonly type: "text" | "secret" | "manual_code";
      readonly message: string;
      readonly placeholder?: string;
    }
  | {
      readonly promptId: string;
      readonly type: "select";
      readonly message: string;
      readonly options: readonly {
        readonly id: string;
        readonly label: string;
        readonly description?: string;
      }[];
      readonly default?: string;
    };

export type OAuthAttemptEvent =
  | { readonly type: "auth_url"; readonly url: string; readonly instructions?: string }
  | {
      readonly type: "device_code";
      readonly userCode: string;
      readonly verificationUri: string;
      readonly verificationUriComplete?: string;
      readonly intervalSeconds?: number;
      readonly expiresInSeconds?: number;
    }
  | {
      readonly type: "info";
      readonly message: string;
      readonly links?: readonly { readonly url: string; readonly label?: string }[];
    }
  | { readonly type: "progress"; readonly message: string }
  | { readonly type: "prompt"; readonly prompt: PublicAuthPrompt }
  | { readonly type: "done"; readonly providerId: string; readonly authKind: "oauth" | "api_key" }
  | { readonly type: "error"; readonly message: string; readonly cancelled?: boolean };

export type OAuthAttemptStatus = "working" | "waiting_prompt" | "done" | "error" | "cancelled";

export interface OAuthAttemptSnapshot {
  readonly attemptId: string;
  readonly providerId: string;
  readonly authType: "oauth" | "api_key";
  readonly status: OAuthAttemptStatus;
  readonly pendingPrompt: PublicAuthPrompt | null;
  readonly notices: readonly OAuthAttemptEvent[];
  readonly error: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
}

export interface AiRuntimeOptions {
  readonly dataDir?: string;
  readonly env?: Record<string, string | undefined>;
  readonly credentialStore?: CredentialStore;
  readonly piAgentDir?: string;
  readonly now?: () => Date;
  readonly attemptTimeoutMs?: number;
  readonly publicCallbackOrigin?: string;
}

export type { AuthEvent, AuthPrompt };
