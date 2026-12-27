import {
  type Api,
  type ApiKeyAuth,
  type Model,
  type Provider,
  type ProviderStreams,
  createProvider,
  mergeHeaders,
} from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { googleGenerativeAIApi } from "@earendil-works/pi-ai/api/google-generative-ai.lazy";
import { mistralConversationsApi } from "@earendil-works/pi-ai/api/mistral-conversations.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import {
  createCustomApiKeyAuth,
  resolveConfigSecretValue,
  resolveHeaderMap,
} from "./custom-provider-auth.js";
import type {
  CompatibleApi,
  CustomModelConfig,
  CustomModelOverrideConfig,
  CustomProviderConfig,
} from "./types.js";

export { resolveConfigSecretValue };

const DEFAULT_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } as const;
const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 8192;

const API_STREAM_FACTORIES: Readonly<Record<CompatibleApi, () => ProviderStreams>> = {
  "openai-completions": openAICompletionsApi,
  "openai-responses": openAIResponsesApi,
  "anthropic-messages": anthropicMessagesApi,
  "google-generative-ai": googleGenerativeAIApi,
  "mistral-conversations": mistralConversationsApi,
};

export function getApiStreamsForCompatibleApi(api: CompatibleApi): ProviderStreams {
  return API_STREAM_FACTORIES[api]();
}

function buildCustomModel(
  providerId: string,
  defaultApi: CompatibleApi,
  baseUrl: string,
  spec: CustomModelConfig,
): Model<CompatibleApi> {
  const api = spec.api ?? defaultApi;
  return {
    id: spec.id,
    name: spec.name ?? spec.id,
    api,
    provider: providerId,
    baseUrl,
    reasoning: spec.reasoning ?? false,
    input: spec.input ? [...spec.input] : ["text"],
    cost: spec.cost ?? { ...DEFAULT_COST },
    contextWindow: spec.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
    maxTokens: spec.maxTokens ?? DEFAULT_MAX_TOKENS,
    headers: spec.headers === undefined ? undefined : { ...spec.headers },
    compat: spec.compat,
  };
}

function applyModelOverride(
  model: Model<Api>,
  override: CustomModelOverrideConfig,
  providerBaseUrl?: string,
): Model<Api> {
  return {
    ...model,
    name: override.name ?? model.name,
    api: override.api ?? model.api,
    baseUrl: providerBaseUrl ?? model.baseUrl,
    reasoning: override.reasoning ?? model.reasoning,
    input: override.input ? [...override.input] : model.input,
    contextWindow: override.contextWindow ?? model.contextWindow,
    maxTokens: override.maxTokens ?? model.maxTokens,
    cost: override.cost ?? model.cost,
    headers:
      override.headers === undefined ? model.headers : { ...model.headers, ...override.headers },
    compat: override.compat ?? model.compat,
  };
}

export function buildStandaloneCustomProvider(
  providerId: string,
  config: CustomProviderConfig,
): Provider {
  const defaultApi: CompatibleApi = config.api ?? "openai-completions";
  const baseUrl = config.baseUrl ?? "";
  const models = (config.models ?? []).map((spec) =>
    buildCustomModel(providerId, defaultApi, baseUrl, spec),
  );
  const apiMap: Partial<Record<CompatibleApi, ProviderStreams>> = {
    [defaultApi]: getApiStreamsForCompatibleApi(defaultApi),
  };
  for (const model of models) {
    apiMap[model.api] ??= getApiStreamsForCompatibleApi(model.api);
  }
  return createProvider<CompatibleApi>({
    id: providerId,
    name: config.name ?? providerId,
    baseUrl: baseUrl.length > 0 ? baseUrl : undefined,
    headers: config.headers,
    auth: { apiKey: createCustomApiKeyAuth(providerId, config) },
    models,
    api: apiMap,
  });
}

function wrapBuiltinApiKey(
  builtin: Provider,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
): ApiKeyAuth | undefined {
  const builtinAuth = builtin.auth.apiKey;
  if (config.apiKey === undefined && config.headers === undefined && config.baseUrl === undefined) {
    return builtinAuth;
  }
  const customAuth = createCustomApiKeyAuth(builtin.id, config);
  const login =
    builtinAuth?.login === undefined
      ? undefined
      : (interaction: Parameters<NonNullable<ApiKeyAuth["login"]>>[0]) =>
          builtinAuth.login!(interaction);

  return {
    name: builtinAuth?.name ?? `${builtin.name} API key`,
    login,
    check: async (input) => {
      if (builtinAuth?.check !== undefined) {
        const found = await builtinAuth.check(input);
        if (found !== undefined) {
          return found;
        }
      }
      return customAuth.check?.(input);
    },
    resolve: async (input) => {
      const baseResolved = builtinAuth === undefined ? undefined : await builtinAuth.resolve(input);
      if (baseResolved !== undefined) {
        const extraHeaders = await resolveHeaderMap(config.headers, input.ctx);
        return {
          ...baseResolved,
          auth: {
            ...baseResolved.auth,
            baseUrl: baseUrl ?? baseResolved.auth.baseUrl,
            headers: mergeHeaders(baseResolved.auth.headers, extraHeaders),
          },
        };
      }
      return customAuth.resolve(input);
    },
  };
}

export function wrapBuiltinProviderWithConfig(
  builtin: Provider,
  config: CustomProviderConfig,
): Provider {
  const baseUrl = config.baseUrl ?? builtin.baseUrl;
  const mergedHeaders = mergeHeaders(builtin.headers, config.headers);
  const defaultApi: CompatibleApi = config.api ?? "openai-completions";
  const overrides = config.modelOverrides ?? {};

  const getModels = (): readonly Model<Api>[] => {
    const byId = new Map<string, Model<Api>>();
    for (const model of builtin.getModels()) {
      const override = overrides[model.id];
      const nextModel =
        override === undefined
          ? baseUrl !== undefined && baseUrl !== model.baseUrl
            ? { ...model, baseUrl }
            : model
          : applyModelOverride(model, override, baseUrl);
      byId.set(nextModel.id, nextModel);
    }
    for (const extra of config.models ?? []) {
      const built = buildCustomModel(builtin.id, defaultApi, baseUrl ?? "", extra);
      byId.set(built.id, built);
    }
    return [...byId.values()];
  };

  return {
    ...builtin,
    name: config.name ?? builtin.name,
    baseUrl,
    headers: mergedHeaders,
    auth: {
      ...builtin.auth,
      apiKey: wrapBuiltinApiKey(builtin, config, baseUrl),
    },
    getModels,
  };
}
