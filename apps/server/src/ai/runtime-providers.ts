import {
  type Api,
  type AuthContext,
  type CredentialStore,
  type Model,
  type MutableModels,
  type Provider,
  getSupportedThinkingLevels,
} from "@earendil-works/pi-ai";
import { builtinProviders } from "@earendil-works/pi-ai/providers/all";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ValidationError } from "../http-utils.js";
import {
  buildStandaloneCustomProvider,
  wrapBuiltinProviderWithConfig,
} from "./custom-providers.js";
import {
  type CustomProviderUpsertInput,
  loadModelsJsonFile,
  modifyModelsJsonFile,
  validateCustomProviderUpsert,
  validateProviderId,
} from "./models-config.js";
import type { CustomProviderConfig, ModelSummaryDto, ProviderSummaryDto } from "./types.js";

const PROVIDER_ALIASES: Readonly<Record<string, string>> = {
  "openai-chatgpt": "openai",
};

export function resolveProviderAlias(rawId: string): string {
  const trimmed = rawId.trim();
  return PROVIDER_ALIASES[trimmed] ?? trimmed;
}

export function createServerAuthContext(env?: Record<string, string | undefined>): AuthContext {
  const sourceEnv = env ?? process.env;
  const envHome = sourceEnv["HOME"]?.trim();
  const baseHome = envHome !== undefined && envHome.length > 0 ? envHome : homedir();
  return {
    env: (name: string) => Promise.resolve(sourceEnv[name]),
    fileExists: (rawPath: string) => {
      const expanded = rawPath.startsWith("~/") ? join(baseHome, rawPath.slice(2)) : rawPath;
      return Promise.resolve(existsSync(expanded));
    },
  };
}

export interface ProviderRegistryState {
  readonly customProviderIds: Set<string>;
  readonly overrideProviderIds: Set<string>;
  readonly customConfigs: Map<string, CustomProviderConfig>;
}

export interface RuntimeCore {
  readonly dataDir: string;
  readonly credentialStore: CredentialStore;
  readonly models: MutableModels;
  readonly state: ProviderRegistryState;
  readonly reload: () => void;
}

export function reloadProvidersIntoModels(
  models: MutableModels,
  dataDir: string,
  state: ProviderRegistryState,
): void {
  models.clearProviders();
  state.customProviderIds.clear();
  state.overrideProviderIds.clear();
  state.customConfigs.clear();

  const builtinMap = new Map<string, Provider>();
  for (const builtin of builtinProviders()) {
    builtinMap.set(builtin.id, builtin);
    models.setProvider(builtin);
  }

  const customFile = loadModelsJsonFile(dataDir);
  for (const [providerId, cfg] of Object.entries(customFile.providers)) {
    state.customConfigs.set(providerId, cfg);
    const existingBuiltin = builtinMap.get(providerId);
    if (existingBuiltin === undefined) {
      state.customProviderIds.add(providerId);
      models.setProvider(buildStandaloneCustomProvider(providerId, cfg));
    } else {
      state.overrideProviderIds.add(providerId);
      models.setProvider(wrapBuiltinProviderWithConfig(existingBuiltin, cfg));
    }
  }
}

export async function buildProviderSummary(
  provider: Provider,
  models: MutableModels,
  credentialStore: CredentialStore,
  state: ProviderRegistryState,
): Promise<ProviderSummaryDto> {
  const stored = await credentialStore.read(provider.id);
  const check = await models.checkAuth(provider.id).catch(() => {});
  const isCustom = state.customProviderIds.has(provider.id);
  const isOverride = state.overrideProviderIds.has(provider.id);

  let authKind: ProviderSummaryDto["authKind"] = null;
  if (stored?.type === "oauth") {
    authKind = "oauth";
  } else if (stored?.type === "api_key") {
    authKind = "api_key";
  } else if (check !== undefined) {
    authKind = isCustom ? "custom" : "env";
  }

  const customConfig = state.customConfigs.get(provider.id);
  const customMetadata =
    customConfig === undefined
      ? {}
      : {
          hasCustomApiKey:
            customConfig.apiKey !== undefined && customConfig.apiKey.trim().length > 0,
          customHeaderNames:
            customConfig.headers === undefined ? [] : Object.keys(customConfig.headers),
        };

  return {
    id: provider.id,
    name: provider.name,
    source: isCustom ? "custom" : isOverride ? "builtin_override" : "builtin",
    baseUrl: provider.baseUrl ?? null,
    supportsOAuth: provider.auth.oauth !== undefined,
    supportsApiKey: provider.auth.apiKey !== undefined,
    oauthLabel: provider.auth.oauth?.loginLabel ?? provider.auth.oauth?.name ?? null,
    isSubscription: provider.auth.oauth?.isSubscription === true,
    connected: check !== undefined,
    authKind,
    authSource: check?.source ?? null,
    expiresAt: stored?.type === "oauth" ? stored.expires : null,
    modelCount: provider.getModels().length,
    isCustom,
    ...customMetadata,
  };
}

export async function listProvidersSorted(
  core: RuntimeCore,
): Promise<readonly ProviderSummaryDto[]> {
  const providers = core.models.getProviders();
  const summaries = await Promise.all(
    providers.map((p) => buildProviderSummary(p, core.models, core.credentialStore, core.state)),
  );
  return summaries.toSorted((left, right) => {
    if (left.connected !== right.connected) {
      return left.connected ? -1 : 1;
    }
    if (left.supportsOAuth !== right.supportsOAuth) {
      return left.supportsOAuth ? -1 : 1;
    }
    return left.id.localeCompare(right.id);
  });
}

export async function setProviderKey(
  core: RuntimeCore,
  rawProviderId: string,
  apiKey: string,
  env?: Record<string, string>,
): Promise<ProviderSummaryDto> {
  const providerId = resolveProviderAlias(rawProviderId);
  const provider = core.models.getProvider(providerId);
  if (provider === undefined) {
    throw new ValidationError(`Unknown AI provider: ${rawProviderId}`);
  }
  const trimmedKey = apiKey.trim();
  if (trimmedKey.length === 0) {
    throw new ValidationError("apiKey must be a non-empty string.");
  }
  await core.credentialStore.modify(provider.id, () =>
    Promise.resolve({ type: "api_key", key: trimmedKey, env }),
  );
  return buildProviderSummary(provider, core.models, core.credentialStore, core.state);
}

function resolveUpsertApiKey(
  prev: CustomProviderConfig | undefined,
  input: CustomProviderUpsertInput,
): string | undefined {
  if (input.clearApiKey) {
    return undefined;
  }
  if (input.config.apiKey !== undefined) {
    return input.config.apiKey.length > 0 ? input.config.apiKey : undefined;
  }
  return prev?.apiKey;
}

function resolveUpsertHeaders(
  prev: CustomProviderConfig | undefined,
  input: CustomProviderUpsertInput,
): CustomProviderConfig["headers"] {
  if (input.clearHeaders) {
    return undefined;
  }
  if (input.config.headers !== undefined) {
    return Object.keys(input.config.headers).length > 0 ? input.config.headers : undefined;
  }
  return prev?.headers;
}

function mergeCustomProviderConfig(
  prev: CustomProviderConfig | undefined,
  input: CustomProviderUpsertInput,
): CustomProviderConfig {
  const next = input.config;
  return {
    name: next.name ?? prev?.name,
    baseUrl: next.baseUrl ?? prev?.baseUrl,
    api: next.api ?? prev?.api,
    apiKey: resolveUpsertApiKey(prev, input),
    authHeader: next.authHeader ?? prev?.authHeader,
    headers: resolveUpsertHeaders(prev, input),
    models: next.models ?? prev?.models,
    modelOverrides: next.modelOverrides ?? prev?.modelOverrides,
  };
}

export async function upsertCustomProviderEntry(
  core: RuntimeCore,
  rawProviderId: string,
  rawConfig: unknown,
): Promise<ProviderSummaryDto> {
  const providerId = validateProviderId(rawProviderId);
  const input = validateCustomProviderUpsert(rawConfig, {
    allowCommandApiKey: false,
  });
  await modifyModelsJsonFile(core.dataDir, (existing) => {
    const merged = mergeCustomProviderConfig(existing.providers[providerId], input);
    return {
      next: { providers: { ...existing.providers, [providerId]: merged } },
      result: undefined,
    };
  });
  core.reload();
  const provider = core.models.getProvider(providerId);
  if (provider === undefined) {
    throw new ValidationError(`Failed to load custom provider: ${providerId}`);
  }
  return buildProviderSummary(provider, core.models, core.credentialStore, core.state);
}

export async function deleteCustomProviderEntry(
  core: RuntimeCore,
  rawProviderId: string,
): Promise<void> {
  const providerId = validateProviderId(rawProviderId);
  await modifyModelsJsonFile(core.dataDir, (existing) => {
    if (!(providerId in existing.providers)) {
      throw new ValidationError(`Custom provider not found: ${providerId}`);
    }
    const next: Record<string, CustomProviderConfig> = { ...existing.providers };
    delete next[providerId];
    return { next: { providers: next }, result: undefined };
  });
  core.reload();
}

export function mapModelSummary(model: Model<Api>, isCustom: boolean): ModelSummaryDto {
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    api: model.api,
    reasoning: model.reasoning,
    input: [...model.input],
    contextWindow: model.contextWindow,
    maxTokens: model.maxTokens,
    supportedThinkingLevels: getSupportedThinkingLevels(model),
    isCustom,
  };
}
