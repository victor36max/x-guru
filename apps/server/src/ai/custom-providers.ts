import {
  type Api,
  type ApiKeyAuth,
  type Model,
  type Provider,
  type ProviderHeaders,
  type ProviderStreams,
  createProvider,
  isModelType,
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
import { isCompatibleApi } from "./models-config-parse.js";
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
  providerApi?: CompatibleApi,
): Model<Api> {
  return {
    ...model,
    name: override.name ?? model.name,
    api: override.api ?? providerApi ?? model.api,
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

function applyAuthHeaderIfRequested(
  headers: ProviderHeaders | undefined,
  apiKey: string | undefined,
  authHeader: boolean | undefined,
): ProviderHeaders | undefined {
  return authHeader === true && apiKey !== undefined && apiKey.length > 0
    ? mergeHeaders(headers, { Authorization: `Bearer ${apiKey}` })
    : headers;
}

async function resolveBuiltinWithOverride(
  builtinAuth: ApiKeyAuth | undefined,
  customAuth: ApiKeyAuth,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
  input: Parameters<ApiKeyAuth["resolve"]>[0],
) {
  const baseResolved = builtinAuth === undefined ? undefined : await builtinAuth.resolve(input);
  if (baseResolved === undefined) {
    return customAuth.resolve(input);
  }
  const extraHeaders = await resolveHeaderMap(config.headers, input.ctx);
  const mergedHeaders = mergeHeaders(baseResolved.auth.headers, extraHeaders);
  return {
    ...baseResolved,
    auth: {
      ...baseResolved.auth,
      baseUrl: baseUrl ?? baseResolved.auth.baseUrl,
      headers: applyAuthHeaderIfRequested(
        mergedHeaders,
        baseResolved.auth.apiKey,
        config.authHeader,
      ),
    },
  };
}

function wrapBuiltinApiKey(
  builtin: Provider,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
): ApiKeyAuth | undefined {
  const builtinAuth = builtin.auth.apiKey;
  if (
    config.apiKey === undefined &&
    config.headers === undefined &&
    config.baseUrl === undefined &&
    config.authHeader !== true
  ) {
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
      const found = builtinAuth?.check === undefined ? undefined : await builtinAuth.check(input);
      return found ?? customAuth.check?.(input);
    },
    resolve: (input) => resolveBuiltinWithOverride(builtinAuth, customAuth, config, baseUrl, input),
  };
}

function buildOverriddenModels(
  builtin: Provider,
  config: CustomProviderConfig,
  baseUrl: string | undefined,
  defaultApi: CompatibleApi,
): readonly Model<Api>[] {
  const overrides = config.modelOverrides ?? {};
  const byId = new Map<string, Model<Api>>();
  for (const model of builtin.getModels()) {
    const override = overrides[model.id];
    let nextModel: Model<Api>;
    if (override === undefined) {
      const nextBaseUrl = baseUrl ?? model.baseUrl;
      const nextApi = config.api ?? model.api;
      nextModel =
        nextBaseUrl !== model.baseUrl || nextApi !== model.api
          ? { ...model, baseUrl: nextBaseUrl, api: nextApi }
          : model;
    } else {
      nextModel = applyModelOverride(model, override, baseUrl, config.api);
    }
    byId.set(nextModel.id, nextModel);
  }
  for (const extra of config.models ?? []) {
    const built = buildCustomModel(builtin.id, defaultApi, baseUrl ?? "", extra);
    byId.set(built.id, built);
  }
  return [...byId.values()];
}

function collectOverrideApiStreams(
  builtin: Provider,
  config: CustomProviderConfig,
  defaultApi: CompatibleApi,
): {
  readonly builtinApis: ReadonlySet<Api>;
  readonly overrideStreams: ReadonlyMap<CompatibleApi, ProviderStreams>;
} {
  const builtinApis = new Set<Api>(builtin.chatApis ?? builtin.getModels().map((m) => m.api));
  const candidateApis = new Set<CompatibleApi>();
  if (config.api !== undefined) {
    candidateApis.add(config.api);
  }
  for (const override of Object.values(config.modelOverrides ?? {})) {
    if (override.api !== undefined) {
      candidateApis.add(override.api);
    }
  }
  for (const extra of config.models ?? []) {
    candidateApis.add(extra.api ?? defaultApi);
  }
  const overrideStreams = new Map<CompatibleApi, ProviderStreams>();
  for (const api of candidateApis) {
    if (!builtinApis.has(api)) {
      overrideStreams.set(api, getApiStreamsForCompatibleApi(api));
    }
  }
  return { builtinApis, overrideStreams };
}

export function wrapBuiltinProviderWithConfig(
  builtin: Provider,
  config: CustomProviderConfig,
): Provider {
  const baseUrl = config.baseUrl ?? builtin.baseUrl;
  const mergedHeaders = mergeHeaders(builtin.headers, config.headers);
  const defaultApi: CompatibleApi = config.api ?? "openai-completions";
  const { builtinApis, overrideStreams } = collectOverrideApiStreams(builtin, config, defaultApi);
  const getModels = () => buildOverriddenModels(builtin, config, baseUrl, defaultApi);
  const getAllModels =
    builtin.getAllModels === undefined
      ? undefined
      : () => [
          ...getModels(),
          ...builtin.getAllModels!().filter((model) => !isModelType(model, "chat")),
        ];
  const getOverrideStream = (api: Api): ProviderStreams | undefined =>
    isCompatibleApi(api) ? overrideStreams.get(api) : undefined;
  const mergedChatApis = [...new Set<Api>([...builtinApis, ...overrideStreams.keys()])];

  return {
    ...builtin,
    name: config.name ?? builtin.name,
    baseUrl,
    headers: mergedHeaders,
    auth: { ...builtin.auth, apiKey: wrapBuiltinApiKey(builtin, config, baseUrl) },
    ...(mergedChatApis.length > 0 ? { chatApis: mergedChatApis } : {}),
    getModels,
    ...(getAllModels === undefined ? {} : { getAllModels }),
    stream: (model, context, options) => {
      const customStreams = getOverrideStream(model.api);
      return customStreams === undefined
        ? builtin.stream(model, context, options)
        : customStreams.stream(model, context, options);
    },
    streamSimple: (model, context, options) => {
      const customStreams = getOverrideStream(model.api);
      return customStreams === undefined
        ? builtin.streamSimple(model, context, options)
        : customStreams.streamSimple(model, context, options);
    },
  };
}
