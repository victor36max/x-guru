export const COMPATIBLE_APIS = [
  "openai-completions",
  "openai-responses",
  "anthropic-messages",
  "google-generative-ai",
  "mistral-conversations",
] as const;

export type CompatibleApi = (typeof COMPATIBLE_APIS)[number];

export const THINKING_LEVEL_OPTIONS = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;

export type ThinkingLevel = (typeof THINKING_LEVEL_OPTIONS)[number];

export type ModelInputModality = "text" | "image";

export interface AiDefaultsDto {
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ThinkingLevel;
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
  readonly supportedThinkingLevels: readonly ThinkingLevel[];
  readonly isCustom: boolean;
}

export interface ProvidersListResponseDto {
  readonly providers: readonly ProviderSummaryDto[];
  readonly defaults: AiDefaultsDto;
}

export interface ModelsListResponseDto {
  readonly models: readonly ModelSummaryDto[];
  readonly defaults: AiDefaultsDto;
}

export interface UpdateAiDefaultsPayload {
  readonly providerId?: string | null;
  readonly modelId?: string | null;
  readonly thinkingLevel?: ThinkingLevel;
}

export interface CustomModelPayload {
  readonly id: string;
  readonly name?: string;
  readonly api?: CompatibleApi;
  readonly reasoning?: boolean;
  readonly input?: readonly ModelInputModality[];
  readonly contextWindow?: number;
  readonly maxTokens?: number;
}

export interface CustomProviderUpsertPayload {
  readonly name?: string;
  readonly baseUrl?: string;
  readonly api?: CompatibleApi;
  readonly apiKey?: string | null;
  readonly headers?: Readonly<Record<string, string | null>> | null;
  readonly models?: readonly CustomModelPayload[];
}

export interface PiImportCredentialPreviewDto {
  readonly providerId: string;
  readonly type: "oauth" | "api_key";
  readonly expiresAt: number | null;
  readonly alreadyExists: boolean;
}

export interface PiImportCustomProviderPreviewDto {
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
  readonly credentials: readonly PiImportCredentialPreviewDto[];
  readonly customProviders: readonly PiImportCustomProviderPreviewDto[];
}

export interface PiImportResultDto {
  readonly importedCredentials: readonly string[];
  readonly skippedCredentials: readonly string[];
  readonly importedCustomProviders: readonly string[];
  readonly skippedCustomProviders: readonly string[];
}

export type PublicAuthPromptDto =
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

export type OAuthAttemptEventDto =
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
  | { readonly type: "prompt"; readonly prompt: PublicAuthPromptDto }
  | { readonly type: "done"; readonly providerId: string; readonly authKind: "oauth" | "api_key" }
  | { readonly type: "error"; readonly message: string; readonly cancelled?: boolean };

export type OAuthAttemptStatus = "working" | "waiting_prompt" | "done" | "error" | "cancelled";

export interface OAuthAttemptSnapshotDto {
  readonly attemptId: string;
  readonly providerId: string;
  readonly authType: "oauth" | "api_key";
  readonly status: OAuthAttemptStatus;
  readonly pendingPrompt: PublicAuthPromptDto | null;
  readonly notices: readonly OAuthAttemptEventDto[];
  readonly error: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
}
